package com.scouthub.auth;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Header;
import io.jsonwebtoken.JwsHeader;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Jwk;
import io.jsonwebtoken.security.Jwks;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.Key;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.HashMap;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * Checks the ID token that the "Continue with Google" button gives to the web and mobile apps: signed by Google,
 * issued for one of our client ids, not expired, with a verified email. Off while no client id is configured.
 * The iPhone app has its own id: Google does not let it use the one of the web app.
 */
@Component
public class GoogleTokenVerifier {

    /** What we keep of a Google account. {@code subject} never changes, unlike the email. */
    public record GoogleProfile(String subject, String email, String name) {
    }

    /** Where Google's public keys (a JWK set) come from. */
    @FunctionalInterface
    interface KeySource {
        String fetch() throws IOException, InterruptedException;
    }

    private static final Logger log = LoggerFactory.getLogger(GoogleTokenVerifier.class);
    private static final Set<String> ISSUERS = Set.of("https://accounts.google.com", "accounts.google.com");
    /** Google's ids start with the number of the project. */
    private static final Pattern CLIENT_ID = Pattern.compile("\\d[\\w-]*\\.apps\\.googleusercontent\\.com");
    private static final Duration KEEP_KEYS = Duration.ofHours(1);
    /** An unknown key id triggers a new download, but forged tokens must not make us call Google in a loop. */
    private static final Duration RETRY_KEYS = Duration.ofMinutes(1);

    private final String clientId;
    private final String iosClientId;
    private final KeySource source;
    private final Clock clock;
    private Map<String, Key> keys = Map.of();
    private Instant fetchedAt = Instant.EPOCH;

    @Autowired
    public GoogleTokenVerifier(@Value("${scouthub.google.client-id:}") String clientId,
                               @Value("${scouthub.google.ios-client-id:}") String iosClientId,
                               @Value("${scouthub.google.keys-url:https://www.googleapis.com/oauth2/v3/certs}") String keysUrl) {
        this(clientId, iosClientId, download(keysUrl), Clock.systemUTC());
    }

    GoogleTokenVerifier(String clientId, String iosClientId, KeySource source, Clock clock) {
        this.clientId = usable("GOOGLE_CLIENT_ID", clientId);
        this.iosClientId = usable("GOOGLE_IOS_CLIENT_ID", iosClientId);
        this.source = source;
        this.clock = clock;
    }

    /** An example left in .env would open a Google page that says "invalid_client": better ignored. */
    private static String usable(String setting, String clientId) {
        String id = clientId == null ? "" : clientId.trim();
        if (id.isEmpty()) {
            return null;
        }
        if (!CLIENT_ID.matcher(id).matches()) {
            log.warn("{} ignoré : « {} » n'est pas un identifiant client Google "
                    + "(attendu : 1234567890-abc….apps.googleusercontent.com). Connexion Google désactivée.", setting, id);
            return null;
        }
        return id;
    }

    /** Client id the button needs, or null when Google sign-in is off. It is public, not a secret. */
    public String clientId() {
        return clientId;
    }

    /** The same for the iPhone app. */
    public String iosClientId() {
        return iosClientId;
    }

    private boolean ours(Set<String> audience) {
        return audience != null && Stream.of(clientId, iosClientId).filter(Objects::nonNull).anyMatch(audience::contains);
    }

    public GoogleProfile verify(String credential) {
        if (clientId == null && iosClientId == null) {
            throw AuthException.googleOff();
        }
        Claims claims;
        try {
            claims = Jwts.parser()
                    .keyLocator(this::keyOf)
                    .clock(() -> Date.from(clock.instant()))
                    .clockSkewSeconds(60)
                    .build()
                    .parseSignedClaims(credential)
                    .getPayload();
        } catch (JwtException | IllegalArgumentException e) {
            log.debug("Jeton Google refusé : {}", e.getMessage());
            throw AuthException.googleRefused();
        }
        String subject = claims.getSubject();
        String email = claims.get("email") instanceof String s ? s : null;
        boolean ours = ours(claims.getAudience())
                && ISSUERS.contains(claims.getIssuer())
                && claims.getExpiration() != null;
        boolean verified = Boolean.TRUE.equals(claims.get("email_verified"));
        if (!ours || !verified || subject == null || subject.isBlank() || email == null || email.isBlank() || email.length() > 255) {
            throw AuthException.googleRefused();
        }
        return new GoogleProfile(subject, email, claims.get("name") instanceof String n ? n : null);
    }

    private Key keyOf(Header header) {
        // Google signs with RS256 only
        return header instanceof JwsHeader jws && "RS256".equals(jws.getAlgorithm()) ? key(jws.getKeyId()) : null;
    }

    private synchronized Key key(String id) {
        Instant now = clock.instant();
        Duration age = Duration.between(fetchedAt, now);
        if (age.compareTo(KEEP_KEYS) > 0 || (!keys.containsKey(id) && age.compareTo(RETRY_KEYS) > 0)) {
            try {
                Map<String, Key> fresh = new HashMap<>();
                for (Jwk<?> jwk : Jwks.setParser().build().parse(source.fetch()).getKeys()) {
                    fresh.put(jwk.getId(), jwk.toKey());
                }
                keys = fresh;
                fetchedAt = now;
            } catch (IOException | JwtException e) {
                log.warn("Clés publiques de Google indisponibles : {}", e.getMessage());
                throw AuthException.googleUnavailable();
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw AuthException.googleUnavailable();
            }
        }
        return keys.get(id);
    }

    private static KeySource download(String url) {
        HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
        HttpRequest request = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(5)).GET().build();
        return () -> {
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (response.statusCode() != 200) {
                throw new IOException("Google a répondu " + response.statusCode());
            }
            return response.body();
        };
    }
}
