package com.scouthub.players.value;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.support.PropertySourcesPlaceholderConfigurer;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.client.ExpectedCount.once;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class FairValueClientTest {

    private MockRestServiceServer server;
    private FairValueClient client;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://ml.test");
        server = MockRestServiceServer.bindTo(builder).build();
        client = new FairValueClient(builder.build());
    }

    private static PlayerValueFeatures fullFeatures(long id) {
        return new PlayerValueFeatures(id, 27, "Defender", "Right-Back", "right", 181, "L1", 1L,
                LocalDate.of(2026, 6, 30), 2740, 0.16, 0.20, 0.12, 5.8, 4.1, 0.5, 0.4, 0.3);
    }

    private static PlayerValueFeatures minimalFeatures(long id) {
        return new PlayerValueFeatures(id, null, null, null, null, null, null, null,
                null, null, null, null, null, null, null, null, null, null);
    }

    @Test
    void postsSnakeCaseFeaturesAndParsesValidPredictions() {
        server.expect(once(), requestTo("http://ml.test/value/predict"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.players[0].player_id").value(42))
                .andExpect(jsonPath("$.players[0].age").value(27))
                .andExpect(jsonPath("$.players[0].sub_position").value("Right-Back"))
                .andExpect(jsonPath("$.players[0].height_cm").value(181))
                .andExpect(jsonPath("$.players[0].contract_expiration").value("2026-06-30"))
                .andExpect(jsonPath("$.players[0].goals_p90").value(0.16))
                .andExpect(jsonPath("$.players[0].market_value_eur").doesNotExist())
                .andExpect(jsonPath("$.players[1].player_id").value(43))
                .andExpect(jsonPath("$.players[1].age").doesNotExist())
                .andRespond(withSuccess("""
                        {
                          "predictions": [
                            {"player_id": 42, "fair_value": 62000000.0, "model_version": "value-v1"},
                            {"player_id": 43, "fair_value": 30000000.0},
                            {"player_id": 999, "fair_value": 1.0},
                            {"player_id": 42, "fair_value": null},
                            {"player_id": null, "fair_value": 5.0}
                          ],
                          "extra": "ignored"
                        }
                        """, MediaType.APPLICATION_JSON));

        Map<Long, Double> result = client.predict(List.of(fullFeatures(42), minimalFeatures(43)));

        assertEquals(Map.of(42L, 62_000_000.0, 43L, 30_000_000.0), result);
        server.verify();
    }

    @Test
    void ignoresNegativeOrMalformedPredictionValues() {
        server.expect(once(), requestTo("http://ml.test/value/predict"))
                .andRespond(withSuccess("""
                        {"predictions": [
                          {"player_id": 42, "fair_value": -10.0},
                          {"player_id": 43}
                        ]}
                        """, MediaType.APPLICATION_JSON));

        Map<Long, Double> result = client.predict(List.of(fullFeatures(42), minimalFeatures(43)));

        assertTrue(result.isEmpty());
        server.verify();
    }

    @Test
    void returnsEmptyMapWhenMlServiceIsUnavailable() {
        server.expect(once(), requestTo("http://ml.test/value/predict"))
                .andRespond(withStatus(HttpStatus.SERVICE_UNAVAILABLE));

        Map<Long, Double> result = client.predict(List.of(fullFeatures(42)));

        assertTrue(result.isEmpty());
        server.verify();
    }

    @Test
    void returnsEmptyMapOnInvalidJsonResponse() {
        server.expect(once(), requestTo("http://ml.test/value/predict"))
                .andRespond(withSuccess("not-json", MediaType.APPLICATION_JSON));

        Map<Long, Double> result = client.predict(List.of(fullFeatures(42)));

        assertTrue(result.isEmpty());
        server.verify();
    }

    @Test
    void emptyInputSkipsTheHttpCall() {
        assertTrue(client.predict(List.of()).isEmpty());
        assertTrue(client.predict(null).isEmpty());
        server.verify();
    }

    @Test
    void splitsRequestsIntoBatchesOfAtMostOneHundredPlayers() {
        List<PlayerValueFeatures> players = java.util.stream.LongStream.rangeClosed(1, 101)
                .mapToObj(FairValueClientTest::minimalFeatures)
                .toList();
        server.expect(once(), requestTo("http://ml.test/value/predict"))
                .andExpect(jsonPath("$.players.length()").value(100))
                .andRespond(withSuccess("""
                        {"predictions": [{"player_id": 1, "fair_value": 1000000.0}]}
                        """, MediaType.APPLICATION_JSON));
        server.expect(once(), requestTo("http://ml.test/value/predict"))
                .andExpect(jsonPath("$.players.length()").value(1))
                .andExpect(jsonPath("$.players[0].player_id").value(101))
                .andRespond(withSuccess("""
                        {"predictions": [{"player_id": 101, "fair_value": 2000000.0}]}
                        """, MediaType.APPLICATION_JSON));

        Map<Long, Double> result = client.predict(players);

        assertEquals(Map.of(1L, 1_000_000.0, 101L, 2_000_000.0), result);
        server.verify();
    }

    @Test
    void springCanConstructTheBeanDespiteTheTestConstructor() {
        new ApplicationContextRunner()
                .withInitializer(context -> context.addBeanFactoryPostProcessor(
                        new PropertySourcesPlaceholderConfigurer()))
                .withPropertyValues(
                        "ml.serviceUrl=http://ml.test",
                        "ml.connect-timeout-ms=250",
                        "ml.read-timeout-ms=750")
                .withUserConfiguration(FairValueClient.class)
                .run(context -> {
                    assertNull(context.getStartupFailure(), "Spring must select the @Autowired constructor");
                    assertNotNull(context.getBean(FairValueClient.class));
                });
    }
}
