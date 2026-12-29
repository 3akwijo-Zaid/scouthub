package com.scouthub.galaxy;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.support.PropertySourcesPlaceholderConfigurer;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.client.ExpectedCount.once;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class GalaxyClientTest {

    private static final String VALID = """
            {
              "model_version": "galaxy-v1",
              "method": "umap+hdbscan",
              "min_minutes": 450,
              "features": ["goals_p90", "xg_p90"],
              "noise_count": 1,
              "clusters": [
                {"id": 0, "size": 2, "dominant_position": "Attack", "top_features": ["goals_p90", "xg_p90"]}
              ],
              "players": [
                {"player_id": 42, "x": 1.25, "y": -0.5, "cluster": 0},
                {"player_id": 43, "x": -2.0, "y": 3.5, "cluster": 0},
                {"player_id": 44, "x": 0.0, "y": 0.0, "cluster": -1}
              ],
              "ignored": "extra"
            }
            """;

    private MockRestServiceServer server;
    private GalaxyClient client;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://ml.test");
        server = MockRestServiceServer.bindTo(builder).build();
        client = new GalaxyClient(builder.build());
    }

    @Test
    void fetchesAndParsesProjection() {
        server.expect(once(), requestTo("http://ml.test/galaxy/projection"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess(VALID, MediaType.APPLICATION_JSON));

        GalaxyClient.Projection projection = client.fetch();

        assertEquals("galaxy-v1", projection.modelVersion());
        assertEquals("umap+hdbscan", projection.method());
        assertEquals(450, projection.minMinutes());
        assertEquals(2, projection.features().size());
        assertEquals(1, projection.clusters().size());
        assertEquals("Attack", projection.clusters().get(0).dominantPosition());
        assertEquals(3, projection.players().size());
        assertEquals(42L, projection.players().get(0).playerId());
        assertEquals(-1, projection.players().get(2).cluster());
        server.verify();
    }

    @Test
    void rejectsUnknownClusterForAPlayer() {
        String body = VALID.replace("\"cluster\": -1", "\"cluster\": 9");
        server.expect(once(), requestTo("http://ml.test/galaxy/projection"))
                .andRespond(withSuccess(body, MediaType.APPLICATION_JSON));

        GalaxyUnavailableException error = assertThrows(GalaxyUnavailableException.class, () -> client.fetch());

        assertTrue(error.getMessage().contains("invalide"), error.getMessage());
        server.verify();
    }

    @Test
    void rejectsInconsistentClusterSizesAndDuplicatePlayers() {
        server.expect(once(), requestTo("http://ml.test/galaxy/projection"))
                .andRespond(withSuccess(VALID.replace("\"size\": 2", "\"size\": 3"), MediaType.APPLICATION_JSON));
        assertThrows(GalaxyUnavailableException.class, () -> client.fetch());
        server.verify();

        server = null;
        setUp();
        server.expect(once(), requestTo("http://ml.test/galaxy/projection"))
                .andRespond(withSuccess(VALID.replace("\"player_id\": 43", "\"player_id\": 42"),
                        MediaType.APPLICATION_JSON));
        assertThrows(GalaxyUnavailableException.class, () -> client.fetch());
        server.verify();
    }

    @Test
    void rejectsNonFiniteCoordinatesAndMissingFields() {
        server.expect(once(), requestTo("http://ml.test/galaxy/projection"))
                .andRespond(withSuccess(VALID.replace("\"x\": 1.25", "\"x\": null"), MediaType.APPLICATION_JSON));
        assertThrows(GalaxyUnavailableException.class, () -> client.fetch());
        server.verify();

        setUp();
        server.expect(once(), requestTo("http://ml.test/galaxy/projection"))
                .andRespond(withSuccess("{}", MediaType.APPLICATION_JSON));
        assertThrows(GalaxyUnavailableException.class, () -> client.fetch());
        server.verify();
    }

    @Test
    void mapsHttpFailuresAndInvalidJsonToUnavailable() {
        server.expect(once(), requestTo("http://ml.test/galaxy/projection"))
                .andRespond(withStatus(HttpStatus.SERVICE_UNAVAILABLE));
        GalaxyUnavailableException unavailable =
                assertThrows(GalaxyUnavailableException.class, () -> client.fetch());
        assertTrue(unavailable.getMessage().contains("indisponible"), unavailable.getMessage());
        server.verify();

        setUp();
        server.expect(once(), requestTo("http://ml.test/galaxy/projection"))
                .andRespond(withSuccess("not-json", MediaType.APPLICATION_JSON));
        assertThrows(GalaxyUnavailableException.class, () -> client.fetch());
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
                .withUserConfiguration(GalaxyClient.class)
                .run(context -> {
                    assertNull(context.getStartupFailure(), "Spring must select the @Autowired constructor");
                    assertNotNull(context.getBean(GalaxyClient.class));
                });
    }
}
