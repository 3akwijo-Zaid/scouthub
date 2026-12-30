package com.scouthub.twins;

import com.scouthub.common.ApiExceptionHandler;
import com.scouthub.twins.dto.TwinDtos.MetricGap;
import com.scouthub.twins.dto.TwinDtos.MetricValue;
import com.scouthub.twins.dto.TwinDtos.ScoutedProfile;
import com.scouthub.twins.dto.TwinDtos.TwinMatch;
import com.scouthub.twins.dto.TwinDtos.TwinPlayer;
import com.scouthub.twins.dto.TwinDtos.TwinResponse;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(TwinController.class)
@Import(ApiExceptionHandler.class)
class TwinControllerTest {

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private TwinService service;

    private static TwinResponse response() {
        TwinPlayer target = new TwinPlayer(42L, "Target", "Midfield", "Central Midfield", "Club A", 1L,
                "FR1", 25, 50_000_000L, 2500);
        TwinPlayer twin = new TwinPlayer(7L, "Twin", "Midfield", "Central Midfield", "Club B", 2L,
                "ES1", 22, 10_000_000L, 2100);
        return new TwinResponse(target,
                List.of(new MetricValue("goalsP90", "Buts", 0.2, 61.5)),
                List.of("goalsP90", "xgP90", "tacklesP90"), List.of("goalsP90"), "milieux centraux", 1800, 640, 500,
                List.of(new TwinMatch(twin, 93.4, 5, 0.2,
                        List.of(new MetricGap("goalsP90", "Buts", 0.2, 0.21, 61.5, 63.0, 1.6)))));
    }

    @Test
    @WithMockUser
    void passesReplacementFiltersToService() throws Exception {
        when(service.forPlayer(eq(42L), eq(new TwinService.Filters(null, 28, 20_000_000L, "ES1",
                true, 5, List.of("goalsP90", "xgP90", "tacklesP90"))))).thenReturn(response());

        mvc.perform(get("/twins/players/42").param("maxAge", "28").param("maxValue", "20000000")
                        .param("league", "ES1").param("excludeOwnClub", "true").param("limit", "5")
                        .param("metrics", "goalsP90,xgP90,tacklesP90"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.target.name").value("Target"))
                .andExpect(jsonPath("$.poolSize").value(1800))
                .andExpect(jsonPath("$.twins[0].player.id").value(7))
                .andExpect(jsonPath("$.twins[0].score").value(93.4))
                .andExpect(jsonPath("$.twins[0].valueRatio").value(0.2))
                .andExpect(jsonPath("$.strengths[0]").value("goalsP90"))
                .andExpect(jsonPath("$.peers").value("milieux centraux"))
                .andExpect(jsonPath("$.setAside").value(500))
                .andExpect(jsonPath("$.twins[0].roleCost").value(5))
                .andExpect(jsonPath("$.twins[0].breakdown[0].lost").value(1.6))
                .andExpect(jsonPath("$.twins[0].breakdown[0].twinPercentile").value(63.0));
    }

    @Test
    @WithMockUser
    void searchesForAScoutedProfile() throws Exception {
        when(service.forProfile(any(ScoutedProfile.class), eq(new TwinService.Filters(null, null, null, null,
                false, null, null)))).thenReturn(response());

        mvc.perform(post("/twins/search").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Scouted\",\"position\":\"Midfield\",\"goalsP90\":0.2,"
                                + "\"xgP90\":0.18,\"tacklesP90\":2.1}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.twins[0].player.name").value("Twin"));
    }

    @Test
    @WithMockUser
    void rejectsNegativeStatsAndMapsServiceErrors() throws Exception {
        mvc.perform(post("/twins/search").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"goalsP90\":-1,\"xgP90\":0.1,\"tacklesP90\":1}"))
                .andExpect(status().isBadRequest());

        when(service.forPlayer(eq(9L), any())).thenThrow(new TwinUnavailableException("gardien"));
        mvc.perform(get("/twins/players/9"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.title").value("Statistical Twin indisponible"));

        when(service.forPlayer(eq(8L), any())).thenThrow(new TwinQueryException("limit"));
        mvc.perform(get("/twins/players/8").param("limit", "99"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void requiresLogin() throws Exception {
        mvc.perform(get("/twins/players/42")).andExpect(status().isUnauthorized());
    }
}
