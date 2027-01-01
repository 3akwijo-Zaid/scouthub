package com.scouthub.media;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The FotMob client against a small local HTTP server. */
class FotMobPhotoClientTest {

    private HttpServer server;
    private FotMobPhotoClient client;
    private final List<String> received = new CopyOnWriteArrayList<>();
    private int status = 200;
    private String body = "{}";
    private final Map<String, String> bodies = new ConcurrentHashMap<>();

    @BeforeEach
    void start() throws IOException {
        server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext("/suggest", ex -> {
            String query = URLDecoder.decode(ex.getRequestURI().getRawQuery(), StandardCharsets.UTF_8);
            received.add(ex.getRequestHeaders().getFirst("User-Agent") + " " + query);
            String term = query.startsWith("term=") ? query.substring(5) : query;
            byte[] bytes = bodies.getOrDefault(term, body).getBytes(StandardCharsets.UTF_8);
            ex.getResponseHeaders().add("Content-Type", "application/json");
            ex.sendResponseHeaders(status, bytes.length);
            ex.getResponseBody().write(bytes);
            ex.close();
        });
        server.start();
        client = new FotMobPhotoClient(new ObjectMapper(),
                "http://127.0.0.1:" + server.getAddress().getPort() + "/suggest", "ScoutHub/test");
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    @Test
    void asksByEncodedNameAndReadsTheFotmobId() throws Exception {
        body = """
                {"squadMemberSuggest":[{"options":[
                  {"text":"Luka Modrić|31097","score":300842.0,"payload":{"id":"31097","isCoach":false,"teamName":"Milan"}},
                  {"text":"Tai Luka Modric|2114808","score":300000.0,"payload":{"id":"2114808","isCoach":false,"teamName":"Aluminij"}}]}]}""";

        Map<Long, Long> photos = client.findPhotos(List.of(
                new PlayerPhotoRepository.PlayerRef(27992L, "Luka Modrić", "Real Madrid"),
                new PlayerPhotoRepository.PlayerRef(7L, "Personne", "Nowhere")));

        assertEquals(Map.of(27992L, 31097L), photos);
        assertEquals("ScoutHub/test term=Luka Modrić", received.get(0));
        assertEquals("ScoutHub/test term=Personne", received.get(1));
    }

    @Test
    void picksTheSameClubWhenSeveralPlayersShareAName() throws Exception {
        body = """
                {"squadMemberSuggest":[{"options":[
                  {"text":"Emre Can|813516","score":999999.0,"payload":{"id":"813516","isCoach":false,"teamName":"Fortuna Düsseldorf II"}},
                  {"text":"Emre Can|307021","score":300000.0,"payload":{"id":"307021","isCoach":false,"teamName":"Borussia Dortmund"}}]}]}""";

        assertEquals(307021L, client.findPhoto(new PlayerPhotoRepository.PlayerRef(119296L, "Emre Can", "Borussia Dortmund")));
    }

    @Test
    void ignoresCoachesAndAcceptsAOneLetterSpellingDifference() throws Exception {
        body = """
                {"squadMemberSuggest":[{"options":[
                  {"text":"Milan Badelj|141699","score":300500.0,"payload":{"id":"141699","isCoach":true,"teamName":"Dinamo Zagreb U19"}},
                  {"text":"Yéremi Pino|999001","score":300400.0,"payload":{"id":"999001","isCoach":false,"teamName":"Crystal Palace"}}]}]}""";

        assertNull(client.findPhoto(new PlayerPhotoRepository.PlayerRef(40633L, "Milan Badelj", "Genoa CFC")));
        assertEquals(999001L, client.findPhoto(new PlayerPhotoRepository.PlayerRef(568157L, "Yéremy Pino", "Villarreal CF")));
    }

    @Test
    void returnsNothingWhenFotMobHasNoMatch() throws Exception {
        body = "{\"squadMemberSuggest\":[]}";

        assertNull(client.findPhoto(new PlayerPhotoRepository.PlayerRef(1L, "Fiete Arp", "Holstein Kiel")));
    }

    @Test
    void failsWhenFotMobRefusesSoNothingIsMarkedAsChecked() {
        status = 429;
        assertThrows(IOException.class, () -> client.findPhotos(List.of(
                new PlayerPhotoRepository.PlayerRef(1L, "Daley Blind", "Girona FC"))));
    }


    @Test
    void findsPlayersKnownByTheirFirstNameAlone() throws Exception {
        bodies.put("Gabriel Magalhães", "{\"squadMemberSuggest\":[]}");
        bodies.put("magalhaes", "{\"squadMemberSuggest\":[]}");
        bodies.put("gabriel", """
                {"squadMemberSuggest":[{"options":[
                  {"text":"Gabriel|795179","score":301081.0,"payload":{"id":"795179","isCoach":false,"teamName":"Arsenal"}},
                  {"text":"Gabriel Jesus|576165","score":300945.0,"payload":{"id":"576165","isCoach":false,"teamName":"Arsenal"}}]}]}""");

        assertEquals(795179L, client.findPhoto(new PlayerPhotoRepository.PlayerRef(12166359703L, "Gabriel Magalhães", "Arsenal FC")));
        assertEquals(List.of("ScoutHub/test term=Gabriel Magalhães", "ScoutHub/test term=magalhaes", "ScoutHub/test term=gabriel"), received);
    }

    @Test
    void matchesCivilNamesNicknamesAndMononymsWhenTheClubConfirms() throws Exception {
        ObjectMapper json = new ObjectMapper();
        var bremer = json.readTree("""
                {"squadMemberSuggest":[{"options":[
                  {"text":"Gleison Bremer|857269","score":300873.0,"payload":{"id":"857269","isCoach":false,"teamName":"Juventus"}},
                  {"text":"Marcel Bremer|1292855","score":300000.0,"payload":{"id":"1292855","isCoach":false,"teamName":"SV Lichtenberg 47"}}]}]}""");
        assertEquals(857269L, FotMobPhotoClient.bestMatch(bremer, "Bremer", "Juventus FC"));

        var boniface = json.readTree("""
                {"squadMemberSuggest":[{"options":[
                  {"text":"Victor Okoh Boniface|1035208","score":300424.0,"payload":{"id":"1035208","isCoach":false,"teamName":"Bayer Leverkusen"}}]}]}""");
        assertEquals(1035208L, FotMobPhotoClient.bestMatch(boniface, "Victor Boniface", "Bayer 04 Leverkusen"));

        var vivian = json.readTree("""
                {"squadMemberSuggest":[{"options":[
                  {"text":"Daniel Vivian|940743","score":300000.0,"payload":{"id":"940743","isCoach":false,"teamName":"Athletic Club"}}]}]}""");
        assertEquals(940743L, FotMobPhotoClient.bestMatch(vivian, "Dani Vivian", "Athletic Bilbao"));

        var livramento = json.readTree("""
                {"squadMemberSuggest":[{"options":[
                  {"text":"Valentino Livramento|1107910","score":300000.0,"payload":{"id":"1107910","isCoach":false,"teamName":"Newcastle United"}},
                  {"text":"Dailon Livramento|1309634","score":299000.0,"payload":{"id":"1309634","isCoach":false,"teamName":"Hellas Verona"}}]}]}""");
        assertEquals(1107910L, FotMobPhotoClient.bestMatch(livramento, "Tino Livramento", "Newcastle United"));

        var hwang = json.readTree("""
                {"squadMemberSuggest":[{"options":[
                  {"text":"Hwang Hee-Chan|620026","score":300062.0,"payload":{"id":"620026","isCoach":false,"teamName":"Schalke 04"}},
                  {"text":"Hwang Do-Yun|1440100","score":300007.0,"payload":{"id":"1440100","isCoach":false,"teamName":"FC Seoul"}}]}]}""");
        assertEquals(620026L, FotMobPhotoClient.bestMatch(hwang, "Hee-chan Hwang", "Wolverhampton Wanderers"));

        var willock = json.readTree("""
                {"squadMemberSuggest":[{"options":[
                  {"text":"Joseph Willock|860975","score":300457.0,"payload":{"id":"860975","isCoach":false,"teamName":"Newcastle United"}},
                  {"text":"Chris Willock|674498","score":300022.0,"payload":{"id":"674498","isCoach":false,"teamName":"Cardiff City"}}]}]}""");
        assertEquals(860975L, FotMobPhotoClient.bestMatch(willock, "Joe Willock", "Newcastle United"));

        var djene = json.readTree("""
                {"squadMemberSuggest":[{"options":[
                  {"text":"Djené|421365","score":300036.0,"payload":{"id":"421365","isCoach":false,"teamName":"Getafe"}},
                  {"text":"Djenepo|862645","score":300009.0,"payload":{"id":"862645","isCoach":false,"teamName":"Panetolikos"}}]}]}""");
        assertEquals(421365L, FotMobPhotoClient.bestMatch(djene, "Dakonam Djené", "Getafe CF"));

        var arp = json.readTree("""
                {"squadMemberSuggest":[{"options":[
                  {"text":"Jann-Fiete Arp|844432","score":300007.0,"payload":{"id":"844432","isCoach":false,"teamName":"OB"}}]}]}""");
        assertEquals(844432L, FotMobPhotoClient.bestMatch(arp, "Fiete Arp", "Holstein Kiel"));

        var gabriel = json.readTree("""
                {"squadMemberSuggest":[{"options":[
                  {"text":"Gabriel|795179","score":301081.0,"payload":{"id":"795179","isCoach":false,"teamName":"Arsenal"}},
                  {"text":"Gabriel Jesus|576165","score":300945.0,"payload":{"id":"576165","isCoach":false,"teamName":"Arsenal"}}]}]}""");
        assertEquals(795179L, FotMobPhotoClient.bestMatch(gabriel, "Gabriel Magalhães", "Arsenal FC"));

        var esposito = json.readTree("""
                {"squadMemberSuggest":[{"options":[
                  {"text":"Francesco Esposito|1190222","score":301081.0,"payload":{"id":"1190222","isCoach":false,"teamName":"Pineto"}},
                  {"text":"Francesco Pio Esposito|1367618","score":300945.0,"payload":{"id":"1367618","isCoach":false,"teamName":"Inter"}}]}]}""");
        assertEquals(1367618L, FotMobPhotoClient.bestMatch(esposito, "Francesco Esposito", "Inter Milan"));
    }

    @Test
    void normalizesAccentsPunctuationAndSpecials() {
        assertEquals("lukasz fabianski", FotMobPhotoClient.normalize("Łukasz Fabiański"));
        assertEquals("danilo d ambrosio", FotMobPhotoClient.normalize("Danilo D'Ambrosio"));
        assertEquals("luka modric", FotMobPhotoClient.normalize("Luka Modrić"));
        assertTrue(FotMobPhotoClient.normalize("İlkay Gündoğan").startsWith("ilkay gundogan"));
    }
}
