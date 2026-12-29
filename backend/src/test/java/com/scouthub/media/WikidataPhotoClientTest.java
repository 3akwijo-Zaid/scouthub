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
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The Wikidata client against a small local HTTP server. */
class WikidataPhotoClientTest {

    private HttpServer server;
    private WikidataPhotoClient client;
    private final AtomicReference<String> received = new AtomicReference<>();
    private int status = 200;
    private String body = "{}";

    @BeforeEach
    void start() throws IOException {
        server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext("/sparql", ex -> {
            received.set(ex.getRequestHeaders().getFirst("User-Agent") + " "
                    + URLDecoder.decode(new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8), StandardCharsets.UTF_8));
            byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
            ex.sendResponseHeaders(status, bytes.length);
            ex.getResponseBody().write(bytes);
            ex.close();
        });
        server.start();
        client = new WikidataPhotoClient(new ObjectMapper(), "http://127.0.0.1:" + server.getAddress().getPort() + "/sparql", "ScoutHub/test");
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    @Test
    void asksForEveryIdAndReadsTheFileNames() throws Exception {
        body = """
                {"results":{"bindings":[
                  {"id":{"value":"488362"},"photo":{"value":"http://commons.wikimedia.org/wiki/Special:FilePath/Conor%20Gallagher%202024%20%28cropped%29.jpg"}},
                  {"id":{"value":"58358"},"photo":{"value":"http://commons.wikimedia.org/wiki/Special:FilePath/Thomas%20M%C3%BCller.jpg"}}]}}""";

        Map<Long, String> photos = client.findPhotos(List.of(488362L, 58358L, 7L));

        assertEquals(Map.of(488362L, "Conor Gallagher 2024 (cropped).jpg", 58358L, "Thomas Müller.jpg"), photos);
        assertTrue(received.get().startsWith("ScoutHub/test query=SELECT"));
        assertTrue(received.get().contains("\"488362\" \"58358\" \"7\""));
    }

    @Test
    void failsWhenWikidataRefusesSoNothingIsMarkedAsChecked() {
        status = 429;
        assertThrows(IOException.class, () -> client.findPhotos(List.of(1L)));
    }

    @Test
    void onlyAcceptsCommonsFiles() {
        assertNull(WikidataPhotoClient.fileName("https://example.org/photo.jpg"));
        assertEquals("A+B.jpg", WikidataPhotoClient.fileName("http://commons.wikimedia.org/wiki/Special:FilePath/A+B.jpg"));
    }
}
