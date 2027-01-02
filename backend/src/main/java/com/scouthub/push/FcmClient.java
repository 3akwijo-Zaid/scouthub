package com.scouthub.push;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.spec.PKCS8EncodedKeySpec;
import java.time.Duration;
import java.util.Base64;
import java.util.Map;

/**
 * Sends notifications with Firebase Cloud Messaging HTTP v1, using a Google service account
 * (no Firebase SDK). Configured by {@code FIREBASE_SERVICE_ACCOUNT_JSON} (the JSON key downloaded
 * from the Firebase console). When it is empty, every send reports {@link Result#FAILED} and the
 * worker leaves alerts untouched.
 */
@Component
public class FcmClient {

    private static final Logger log = LoggerFactory.getLogger(FcmClient.class);
    private static final String TOKEN_URL = "https://oauth2.googleapis.com/token";
    private static final String FCM_BASE = "https://fcm.googleapis.com";
    private static final String SCOPE = "https://www.googleapis.com/auth/firebase.messaging";

    public enum Result { SENT, INVALID_TOKEN, FAILED }

    private final ObjectMapper json;
    private final HttpClient http;
    private final String serviceAccountJson;
    private final String tokenUrl;
    private final String fcmBase;
    private volatile Credentials credentials;
    private volatile boolean loaded;
    private volatile String accessToken;
    private volatile long accessTokenExpiresAt;

    @Autowired
    public FcmClient(ObjectMapper json,
                     @Value("${scouthub.push.service-account:}") String serviceAccountJson) {
        this(json, serviceAccountJson, HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build(),
                TOKEN_URL, FCM_BASE);
    }

    FcmClient(ObjectMapper json, String serviceAccountJson, HttpClient http) {
        this(json, serviceAccountJson, http, TOKEN_URL, FCM_BASE);
    }

    FcmClient(ObjectMapper json, String serviceAccountJson, HttpClient http, String tokenUrl, String fcmBase) {
        this.json = json;
        this.serviceAccountJson = serviceAccountJson;
        this.http = http;
        this.tokenUrl = tokenUrl;
        this.fcmBase = fcmBase;
    }

    /** True when a parseable Firebase service account is configured. */
    public boolean configured() {
        return credentials() != null;
    }

    public Result send(String token, String title, String body, Map<String, String> data) {
        Credentials credentials = credentials();
        if (credentials == null) return Result.FAILED;
        try {
            String access = accessToken(credentials, false);
            HttpResponse<String> response = post(credentials, access, token, title, body, data);
            if (response.statusCode() == 401) {
                access = accessToken(credentials, true);
                response = post(credentials, access, token, title, body, data);
            }
            return interpret(response);
        } catch (Exception e) {
            log.warn("Envoi FCM impossible : {}", e.getMessage());
            return Result.FAILED;
        }
    }

    private Result interpret(HttpResponse<String> response) {
        int status = response.statusCode();
        if (status >= 200 && status < 300) return Result.SENT;
        if (status == 404) return Result.INVALID_TOKEN;
        if (status == 400) {
            try {
                JsonNode error = json.readTree(response.body()).path("error");
                String message = error.path("message").asText("").toLowerCase();
                for (JsonNode detail : error.path("details")) {
                    if ("UNREGISTERED".equals(detail.path("errorCode").asText(""))) return Result.INVALID_TOKEN;
                    if ("INVALID_ARGUMENT".equals(detail.path("errorCode").asText(""))) return Result.INVALID_TOKEN;
                }
                if (message.contains("registration token") || message.contains("unregistered")) return Result.INVALID_TOKEN;
            } catch (Exception ignored) {
                // not JSON: treat as a retryable server error
            }
        }
        log.warn("FCM a répondu {} : {}", status, abbreviate(response.body()));
        return Result.FAILED;
    }

    private HttpResponse<String> post(Credentials credentials, String access, String token,
                                      String title, String body, Map<String, String> data) throws Exception {
        ObjectNode root = json.createObjectNode();
        ObjectNode message = root.putObject("message");
        message.put("token", token);
        ObjectNode notification = message.putObject("notification");
        notification.put("title", title);
        notification.put("body", body);
        if (data != null && !data.isEmpty()) {
            ObjectNode payload = message.putObject("data");
            data.forEach((key, value) -> {
                if (key != null && value != null) payload.put(key, value);
            });
        }
        ObjectNode android = message.putObject("android");
        android.put("priority", "HIGH");
        ObjectNode androidNotification = android.putObject("notification");
        androidNotification.put("channel_id", "scouthub_alerts");
        androidNotification.put("sound", "default");
        ObjectNode apns = message.putObject("apns");
        apns.putObject("headers").put("apns-priority", "10");
        apns.putObject("payload").putObject("aps").put("sound", "default");

        HttpRequest request = HttpRequest.newBuilder(URI.create(
                        fcmBase + "/v1/projects/" + credentials.projectId() + "/messages:send"))
                .timeout(Duration.ofSeconds(15))
                .header("Authorization", "Bearer " + access)
                .header("Content-Type", "application/json; charset=utf-8")
                .POST(HttpRequest.BodyPublishers.ofString(root.toString(), StandardCharsets.UTF_8))
                .build();
        return http.send(request, HttpResponse.BodyHandlers.ofString());
    }

    private synchronized String accessToken(Credentials credentials, boolean force) throws Exception {
        long now = System.currentTimeMillis();
        if (!force && accessToken != null && now < accessTokenExpiresAt - 60_000) {
            return accessToken;
        }
        String assertion = jwt(credentials, now);
        String form = "grant_type=" + enc("urn:ietf:params:oauth:grant-type:jwt-bearer") + "&assertion=" + enc(assertion);
        HttpRequest request = HttpRequest.newBuilder(URI.create(tokenUrl))
                .timeout(Duration.ofSeconds(15))
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString(form, StandardCharsets.UTF_8))
                .build();
        HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() != 200) {
            throw new IllegalStateException("jeton Google refusé (" + response.statusCode() + ")");
        }
        JsonNode parsed = json.readTree(response.body());
        String token = parsed.path("access_token").asText("");
        if (token.isBlank()) throw new IllegalStateException("jeton Google absent de la réponse");
        accessToken = token;
        accessTokenExpiresAt = now + parsed.path("expires_in").asLong(3600) * 1000L;
        return token;
    }

    private String jwt(Credentials credentials, long nowMillis) throws Exception {
        long iat = nowMillis / 1000L;
        String header = base64url(json.writeValueAsBytes(Map.of("alg", "RS256", "typ", "JWT")));
        ObjectNode claims = json.createObjectNode();
        claims.put("iss", credentials.clientEmail());
        claims.put("scope", SCOPE);
        claims.put("aud", tokenUrl);
        claims.put("iat", iat);
        claims.put("exp", iat + 3600);
        String payload = base64url(json.writeValueAsBytes(claims));
        String unsigned = header + "." + payload;
        Signature signature = Signature.getInstance("SHA256withRSA");
        signature.initSign(credentials.privateKey());
        signature.update(unsigned.getBytes(StandardCharsets.US_ASCII));
        return unsigned + "." + base64url(signature.sign());
    }

    private Credentials credentials() {
        if (loaded) return credentials;
        synchronized (this) {
            if (loaded) return credentials;
            loaded = true;
            if (serviceAccountJson == null || serviceAccountJson.isBlank()) return null;
            try {
                JsonNode node = json.readTree(serviceAccountJson);
                String projectId = node.path("project_id").asText("");
                String clientEmail = node.path("client_email").asText("");
                String pem = node.path("private_key").asText("").replace("\\n", "\n");
                String base64 = pem
                        .replace("-----BEGIN PRIVATE KEY-----", "")
                        .replace("-----END PRIVATE KEY-----", "")
                        .replaceAll("\\s", "");
                if (projectId.isBlank() || clientEmail.isBlank() || base64.isBlank()) {
                    log.warn("Compte de service Firebase incomplet : push désactivé.");
                    return null;
                }
                byte[] der = Base64.getDecoder().decode(base64);
                PrivateKey key = KeyFactory.getInstance("RSA").generatePrivate(new PKCS8EncodedKeySpec(der));
                credentials = new Credentials(projectId, clientEmail, key);
                log.info("Push FCM actif pour le projet Firebase {}.", projectId);
            } catch (Exception e) {
                log.warn("Compte de service Firebase illisible : push désactivé ({})", e.getMessage());
            }
            return credentials;
        }
    }

    private static String base64url(byte[] bytes) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static String enc(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }

    private static String abbreviate(String text) {
        if (text == null) return "";
        return text.length() <= 300 ? text : text.substring(0, 300) + "…";
    }

    private record Credentials(String projectId, String clientEmail, PrivateKey privateKey) {
    }
}
