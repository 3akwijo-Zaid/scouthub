package com.scouthub.dashboards;

import com.scouthub.common.ApiExceptionHandler;
import com.scouthub.dashboards.dto.DashboardDtos.ClubDashboard;
import com.scouthub.dashboards.dto.DashboardDtos.ClubKpi;
import com.scouthub.dashboards.dto.DashboardDtos.LeagueKpi;
import com.scouthub.dashboards.dto.DashboardDtos.LeaguesOverview;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDate;
import java.util.List;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(DashboardController.class)
@Import(ApiExceptionHandler.class)
class DashboardControllerTest {

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private DashboardService service;

    @Test
    @WithMockUser
    void returnsLeagueKpisWithPositionFilter() throws Exception {
        when(service.leagues("Defender")).thenReturn(new LeaguesOverview(List.of(
                new LeagueKpi("FR1", "Ligue 1", "France", 18, 120, 25.4, 900_000_000L, 3_000_000L, 30, 12,
                        null, null)), LocalDate.of(2027, 12, 22)));

        mvc.perform(get("/dashboards/leagues").param("position", "Defender"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.leagues[0].name").value("Ligue 1"))
                .andExpect(jsonPath("$.leagues[0].players").value(120))
                .andExpect(jsonPath("$.leagues[0].mostValuable").doesNotExist())
                .andExpect(jsonPath("$.expiringBefore").value("2027-12-22"));
    }

    @Test
    @WithMockUser
    void returnsAClubAndMapsErrors() throws Exception {
        when(service.club(10)).thenReturn(new ClubDashboard(
                new ClubKpi(10, "Club", "FR1", "Ligue 1", "France", 25, 25.1, 400_000_000L, 3, 18, 7, 4),
                List.of(), List.of(), List.of(), LocalDate.of(2027, 12, 22)));
        mvc.perform(get("/dashboards/clubs/10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.club.valueRank").value(3))
                .andExpect(jsonPath("$.club.leagueClubs").value(18));

        when(service.league("ZZ1", null)).thenThrow(new DashboardNotFoundException("Ligue « ZZ1 » introuvable."));
        mvc.perform(get("/dashboards/leagues/ZZ1")).andExpect(status().isNotFound());

        when(service.leagues("striker")).thenThrow(new DashboardQueryException("Poste inconnu"));
        mvc.perform(get("/dashboards/leagues").param("position", "striker")).andExpect(status().isBadRequest());
    }

    @Test
    void requiresLogin() throws Exception {
        mvc.perform(get("/dashboards/leagues")).andExpect(status().isUnauthorized());
    }
}
