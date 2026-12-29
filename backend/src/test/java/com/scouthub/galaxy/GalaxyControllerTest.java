package com.scouthub.galaxy;

import com.scouthub.common.ApiExceptionHandler;
import com.scouthub.galaxy.dto.GalaxyDtos.GalaxyCluster;
import com.scouthub.galaxy.dto.GalaxyDtos.GalaxyPoint;
import com.scouthub.galaxy.dto.GalaxyDtos.GalaxyResponse;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(GalaxyController.class)
@Import(ApiExceptionHandler.class)
class GalaxyControllerTest {

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private GalaxyService service;

    private static GalaxyResponse response() {
        return new GalaxyResponse("galaxy-v1", "umap+hdbscan", 450, List.of("goals_p90", "xg_p90"),
                1, List.of(new GalaxyCluster(0, 2, "Attack", List.of("goals_p90", "xg_p90"))),
                List.of(
                        new GalaxyPoint(42L, "Attacker", "Attack", "Centre-Forward", "Club A", "FR1",
                                24, 30_000_000L, 2200, 1.25, -0.5, 0,
                                0.4, 0.2, 0.35, 2.0, 1.8, 0.6, 0.3, 0.9),
                        new GalaxyPoint(43L, "Noise", "Midfield", "Central Midfield", null, "ES1",
                                27, null, 1800, 0.0, 0.0, -1,
                                0.1, 0.1, 0.08, 3.0, 2.0, 1.1, 0.8, 0.5)));
    }

    @Test
    @WithMockUser
    void returnsProjectionWithClustersAndPlayerContext() throws Exception {
        when(service.projection()).thenReturn(response());

        mvc.perform(get("/galaxy"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.modelVersion").value("galaxy-v1"))
                .andExpect(jsonPath("$.method").value("umap+hdbscan"))
                .andExpect(jsonPath("$.minMinutes").value(450))
                .andExpect(jsonPath("$.noiseCount").value(1))
                .andExpect(jsonPath("$.clusters[0].id").value(0))
                .andExpect(jsonPath("$.clusters[0].size").value(2))
                .andExpect(jsonPath("$.clusters[0].dominantPosition").value("Attack"))
                .andExpect(jsonPath("$.clusters[0].topFeatures[0]").value("goals_p90"))
                .andExpect(jsonPath("$.players[0].id").value(42))
                .andExpect(jsonPath("$.players[0].subPosition").value("Centre-Forward"))
                .andExpect(jsonPath("$.players[0].club").value("Club A"))
                .andExpect(jsonPath("$.players[0].x").value(1.25))
                .andExpect(jsonPath("$.players[0].cluster").value(0))
                .andExpect(jsonPath("$.players[0].goalsP90").value(0.4))
                .andExpect(jsonPath("$.players[1].club").doesNotExist())
                .andExpect(jsonPath("$.players[1].marketValue").doesNotExist())
                .andExpect(jsonPath("$.players[1].cluster").value(-1));
    }

    @Test
    @WithMockUser
    void mapsUnavailableProjectionTo503Problem() throws Exception {
        when(service.projection()).thenThrow(new GalaxyUnavailableException("Service ML indisponible."));

        mvc.perform(get("/galaxy"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.title").value("Galaxy indisponible"))
                .andExpect(jsonPath("$.detail").value("Service ML indisponible."));
    }

    @Test
    void requiresLogin() throws Exception {
        mvc.perform(get("/galaxy")).andExpect(status().isUnauthorized());
    }
}
