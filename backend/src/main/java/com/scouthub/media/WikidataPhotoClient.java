package com.scouthub.media;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Finds player photos on Wikidata: P2446 is the Transfermarkt player id (our own player id) and
 * P18 the picture, a freely licensed Wikimedia Commons file.
 */
@Component
public class WikidataPhotoClient {

    private static final String FILE_PATH = "/Special:FilePath/";

    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    private final ObjectMapper mapper;
    private final URI endpoint;
    private final String userAgent;

    public WikidataPhotoClient(ObjectMapper mapper,
                               @Value("${scouthub.media.wikidata-url:https://query.wikidata.org/sparql}") String endpoint,
                               @Value("${scouthub.media.user-agent:ScoutHub/1.0 (https://github.com/3akwijo-Zaid/scouthub)}") String userAgent) {
        this.mapper = mapper;
        this.endpoint = URI.create(endpoint);
        this.userAgent = userAgent;
    }

    /** Commons file name per player id; players without a photo are absent from the map. */
    public Map<Long, String> findPhotos(Collection<Long> playerIds) throws IOException, InterruptedException {
        if (playerIds.isEmpty()) {
            return Map.of();
        }
        String values = playerIds.stream().map(id -> "\"" + id + "\"").collect(Collectors.joining(" "));
        String query = "SELECT ?id (SAMPLE(?image) AS ?photo) WHERE { VALUES ?id { " + values
                + " } ?player wdt:P2446 ?id ; wdt:P18 ?image . } GROUP BY ?id";
        HttpRequest request = HttpRequest.newBuilder(endpoint)
                .timeout(Duration.ofSeconds(60))
                .header("User-Agent", userAgent)
                .header("Accept", "application/sparql-results+json")
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString("query=" + URLEncoder.encode(query, StandardCharsets.UTF_8)))
                .build();
        HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (response.statusCode() != 200) {
            throw new IOException("Wikidata a répondu " + response.statusCode());
        }
        Map<Long, String> photos = new HashMap<>();
        JsonNode rows = mapper.readTree(response.body()).path("results").path("bindings");
        for (JsonNode row : rows) {
            String file = fileName(row.path("photo").path("value").asText(""));
            if (file != null) {
                photos.put(Long.parseLong(row.path("id").path("value").asText()), file);
            }
        }
        return photos;
    }

    /** ".../Special:FilePath/Conor%20Gallagher.jpg" → "Conor Gallagher.jpg"; null for anything else. */
    static String fileName(String url) {
        int at = url.indexOf(FILE_PATH);
        if (at < 0) {
            return null;
        }
        // "+" is a real character in a path, unlike in a form
        String name = URLDecoder.decode(url.substring(at + FILE_PATH.length()).replace("+", "%2B"), StandardCharsets.UTF_8);
        return name.isBlank() || name.length() > 500 ? null : name;
    }
}
