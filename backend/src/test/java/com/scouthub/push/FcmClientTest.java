package com.scouthub.push;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.security.KeyPairGenerator;
import java.util.Base64;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class FcmClientTest {

    private final ObjectMapper json = new ObjectMapper();
    private final AtomicReference<String> sentBody = new AtomicReference<>();
    private final AtomicReference<String> sentAuth = new AtomicReference<>();
    private HttpServer server;
    private FcmClient client;

    @BeforeEach
    void startServer() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/token", exchange -> respond(exchange, 200, "{\"access_token\":\"test-access\",\"expires_in\":3600}"));
        server.createContext("/v1/projects/demo/messages:send", exchange -> {
            String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            sentBody.set(body);
            sentAuth.set(exchange.getRequestHeaders().getFirst("Authorization"));
            JsonNode node = json.readTree(body);
            String token = node.path("message").path("token").asText();
            if ("gone".equals(token)) {
                respond(exchange, 404, "{\"error\":{\"status\":\"NOT_FOUND\",\"details\":[{\"errorCode\":\"UNREGISTERED\"}]}}");
            } else if ("bad".equals(token)) {
                respond(exchange, 400, "{\"error\":{\"code\":400,\"message\":\"The registration token is not a valid FCM registration token\"}}");
            } else {
                respond(exchange, 200, "{\"name\":\"projects/demo/messages/1\"}");
            }
        });
        server.start();
        String base = "http://127.0.0.1:" + server.getAddress().getPort();
        client = new FcmClient(json, serviceAccount(), HttpClient.newHttpClient(), base + "/token", base);
    }

    @AfterEach
    void stopServer() {
        server.stop(0);
    }

    @Test
    void sendsANotificationWithTheServiceAccountAccessToken() {
        assertTrue(client.configured());
        assertEquals(FcmClient.Result.SENT, client.send("good", "But", "Il a marqué à la 67e minute",
                Map.of("alertId", "42", "matchId", "7")));

        assertEquals("Bearer test-access", sentAuth.get());
        JsonNode message = read(sentBody.get()).path("message");
        assertEquals("good", message.path("token").asText());
        assertEquals("But", message.path("notification").path("title").asText());
        assertEquals("Il a marqué à la 67e minute", message.path("notification").path("body").asText());
        assertEquals("42", message.path("data").path("alertId").asText());
        assertEquals("scouthub_alerts", message.path("android").path("notification").path("channel_id").asText());
    }

    @Test
    void recognisesUnregisteredAndInvalidTokens() {
        assertEquals(FcmClient.Result.INVALID_TOKEN, client.send("gone", "Titre", "Corps", Map.of()));
        assertEquals(FcmClient.Result.INVALID_TOKEN, client.send("bad", "Titre", "Corps", Map.of()));
    }

    @Test
    void doesNothingWithoutAServiceAccount() {
        FcmClient empty = new FcmClient(json, "", HttpClient.newHttpClient(), "http://127.0.0.1:1", "http://127.0.0.1:1");
        assertEquals(false, empty.configured());
        assertEquals(FcmClient.Result.FAILED, empty.send("token", "Titre", "Corps", Map.of()));
    }

    private JsonNode read(String text) {
        try {
            return json.readTree(text);
        } catch (IOException e) {
            throw new RuntimeException(e);
        }
    }

    private static void respond(HttpExchange exchange, int status, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().add("Content-Type", "application/json");
        exchange.sendResponseHeaders(status, bytes.length);
        exchange.getResponseBody().write(bytes);
        exchange.close();
    }

    private static String serviceAccount() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        String pem = "-----BEGIN PRIVATE KEY-----\n"
                + Base64.getMimeEncoder(64, new byte[] {'\n'}).encodeToString(generator.generateKeyPair().getPrivate().getEncoded())
                + "\n-----END PRIVATE KEY-----\n";
        ObjectMapper mapper = new ObjectMapper();
        var node = mapper.createObjectNode();
        node.put("type", "service_account");
        node.put("project_id", "demo");
        node.put("client_email", "push@demo.iam.gserviceaccount.com");
        node.put("private_key", pem);
        assertNotNull(node.get("private_key"));
        return node.toString();
    }
}
