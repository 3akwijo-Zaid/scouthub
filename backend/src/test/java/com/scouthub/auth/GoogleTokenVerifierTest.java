package com.scouthub.auth;

import io.jsonwebtoken.Jwts;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.math.BigInteger;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.NoSuchAlgorithmException;
import java.security.interfaces.RSAPublicKey;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.Date;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Tokens signed here with our own key pair, published the way Google publishes its keys. */
class GoogleTokenVerifierTest {

    private static final String CLIENT = "1234-client.apps.googleusercontent.com";
    private static final String IOS = "1234-iphone.apps.googleusercontent.com";
    private static final Instant NOW = Instant.parse("2026-12-29T20:00:00Z");
    private static final KeyPair GOOGLE = rsa();

    private final GoogleTokenVerifier verifier = new GoogleTokenVerifier(CLIENT, IOS, () -> jwks("k1", GOOGLE), at(NOW));

    private static Clock at(Instant instant) {
        return Clock.fixed(instant, ZoneOffset.UTC);
    }

    private static KeyPair rsa() {
        try {
            KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
            generator.initialize(2048);
            return generator.generateKeyPair();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String jwks(String id, KeyPair pair) {
        RSAPublicKey key = (RSAPublicKey) pair.getPublic();
        return "{\"keys\":[{\"kty\":\"RSA\",\"use\":\"sig\",\"alg\":\"RS256\",\"kid\":\"" + id + "\",\"n\":\""
                + base64(key.getModulus()) + "\",\"e\":\"" + base64(key.getPublicExponent()) + "\"}]}";
    }

    private static String base64(BigInteger number) {
        byte[] bytes = number.toByteArray();
        int from = bytes[0] == 0 ? 1 : 0; // no sign byte in a JWK
        return Base64.getUrlEncoder().withoutPadding().encodeToString(java.util.Arrays.copyOfRange(bytes, from, bytes.length));
    }

    private static Map<String, Object> claims() {
        Map<String, Object> claims = new HashMap<>();
        claims.put("iss", "https://accounts.google.com");
        claims.put("aud", CLIENT);
        claims.put("sub", "1234567890");
        claims.put("email", "scout@gmail.com");
        claims.put("email_verified", true);
        claims.put("name", "Scout");
        return claims;
    }

    private static String token(Map<String, Object> claims, KeyPair signer) {
        return Jwts.builder().header().keyId("k1").and()
                .claims(claims)
                .expiration(Date.from(NOW.plusSeconds(3600)))
                .signWith(signer.getPrivate(), Jwts.SIG.RS256)
                .compact();
    }

    private static String with(String claim, Object value) {
        Map<String, Object> claims = claims();
        claims.put(claim, value);
        return token(claims, GOOGLE);
    }

    private void refused(String token) {
        assertThatThrownBy(() -> verifier.verify(token)).isInstanceOf(AuthException.class)
                .hasMessageContaining("n'a pas confirmé");
    }

    @Test
    void acceptsATokenFromGoogleForOurApp() {
        var profile = verifier.verify(token(claims(), GOOGLE));

        assertThat(profile.subject()).isEqualTo("1234567890");
        assertThat(profile.email()).isEqualTo("scout@gmail.com");
        assertThat(profile.name()).isEqualTo("Scout");
    }

    @Test
    void acceptsATokenFromTheIphoneApp() {
        assertThat(verifier.verify(with("aud", IOS)).email()).isEqualTo("scout@gmail.com");

        var webOnly = new GoogleTokenVerifier(CLIENT, "", () -> jwks("k1", GOOGLE), at(NOW));
        assertThat(webOnly.iosClientId()).isNull();
        assertThatThrownBy(() -> webOnly.verify(with("aud", IOS))).isInstanceOf(AuthException.class);
    }

    @Test
    void refusesATokenSignedBySomebodyElse() {
        refused(token(claims(), rsa()));
    }

    @Test
    void refusesATokenForAnotherAppIssuerOrAnUnverifiedEmail() {
        refused(with("aud", "another-app.apps.googleusercontent.com"));
        refused(with("iss", "https://accounts.example.com"));
        refused(with("email_verified", false));
        refused("not.a.token");
    }

    @Test
    void refusesAnExpiredToken() {
        String token = token(claims(), GOOGLE);
        var later = new GoogleTokenVerifier(CLIENT, IOS, () -> jwks("k1", GOOGLE), at(NOW.plusSeconds(3700)));

        assertThatThrownBy(() -> later.verify(token)).isInstanceOf(AuthException.class);
    }

    @Test
    void downloadsTheKeysOnce() {
        AtomicInteger downloads = new AtomicInteger();
        var counting = new GoogleTokenVerifier(CLIENT, IOS, () -> {
            downloads.incrementAndGet();
            return jwks("k1", GOOGLE);
        }, at(NOW));

        counting.verify(token(claims(), GOOGLE));
        counting.verify(token(claims(), GOOGLE));

        assertThat(downloads).hasValue(1);
    }

    @Test
    void saysSoWhenGoogleCannotBeReached() {
        var offline = new GoogleTokenVerifier(CLIENT, IOS, () -> {
            throw new IOException("offline");
        }, at(NOW));

        assertThatThrownBy(() -> offline.verify(token(claims(), GOOGLE))).isInstanceOf(AuthException.class)
                .hasMessageContaining("ne répond pas");
    }

    @Test
    void ignoresTheExampleLeftInTheSettings() {
        for (String example : new String[]{"paste-it-here.apps.googleusercontent.com", "….apps.googleusercontent.com", "1234"}) {
            assertThat(new GoogleTokenVerifier(example, null, () -> jwks("k1", GOOGLE), at(NOW)).clientId()).as(example).isNull();
        }
        assertThat(new GoogleTokenVerifier(" " + CLIENT + " ", null, () -> jwks("k1", GOOGLE), at(NOW)).clientId()).isEqualTo(CLIENT);
    }

    @Test
    void isOffWithoutAClientId() {
        var off = new GoogleTokenVerifier(" ", "", () -> jwks("k1", GOOGLE), at(NOW));

        assertThat(off.clientId()).isNull();
        assertThatThrownBy(() -> off.verify("x")).isInstanceOf(AuthException.class).hasMessageContaining("pas activée");
    }
}
