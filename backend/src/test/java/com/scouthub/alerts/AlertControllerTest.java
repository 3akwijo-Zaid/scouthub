package com.scouthub.alerts;

import com.scouthub.common.ApiExceptionHandler;
import com.scouthub.alerts.dto.AlertDtos.AlertItem;
import com.scouthub.alerts.dto.AlertDtos.AlertPage;
import com.scouthub.alerts.dto.AlertDtos.ScanResult;
import com.scouthub.alerts.dto.AlertDtos.WatchItem;
import com.scouthub.alerts.dto.AlertDtos.WatchUpdateRequest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.OffsetDateTime;
import java.util.List;

import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(AlertController.class)
@Import({ApiExceptionHandler.class, AlertControllerTest.MethodSecurity.class})
class AlertControllerTest {

    /** Turns @PreAuthorize on in this slice (the full SecurityConfig is tested in SecurityWebTest). */
    @TestConfiguration
    @EnableMethodSecurity
    static class MethodSecurity {
    }

    private static final String EMAIL = "scout@esi.ac.ma";

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private AlertService service;

    @MockitoBean
    private AlertScanner scanner;

    @Test
    @WithMockUser(username = EMAIL)
    void followReturns201ThenOkAndValidatesTheThreshold() throws Exception {
        when(service.follow(EMAIL, 7L, 15)).thenReturn(true);
        mvc.perform(put("/watchlist/7").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"valueThresholdPct\":15}"))
                .andExpect(status().isCreated());

        when(service.follow(EMAIL, 7L, null)).thenReturn(false);
        mvc.perform(put("/watchlist/7").with(csrf()))
                .andExpect(status().isOk());

        mvc.perform(put("/watchlist/7").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"valueThresholdPct\":0}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    @WithMockUser(username = EMAIL)
    void patchesPipelineFieldsAndRejectsInvalidStatus() throws Exception {
        mvc.perform(patch("/watchlist/7").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"CONTACTED\",\"priority\":\"HIGH\",\"tags\":[\"urgent\",\"ligue 1\"],\"note\":\"Voir le match de samedi\"}"))
                .andExpect(status().isNoContent());
        verify(service).updateWatch(EMAIL, 7L, new WatchUpdateRequest(null, "CONTACTED", "HIGH", List.of("urgent", "ligue 1"), "Voir le match de samedi"));

        mvc.perform(patch("/watchlist/7").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"valueThresholdPct\":0}"))
                .andExpect(status().isBadRequest());

        doThrow(new AlertNotFoundException("Joueur 99 absent de votre shortlist.")).when(service).updateWatch(EMAIL, 99L,
                new WatchUpdateRequest(null, "SIGNED", null, null, null));
        mvc.perform(patch("/watchlist/99").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"SIGNED\"}"))
                .andExpect(status().isNotFound());
    }

    @Test
    @WithMockUser(username = EMAIL)
    void listsWatchlistAndAlertsOfTheLoggedInUser() throws Exception {
        when(service.watchlist(EMAIL)).thenReturn(List.of(new WatchItem(7, "Ayoub", "Midfield", "Club", 22,
                48_000_000L, 40_000_000L, 20.0, 0.5, 0.4, 10, OffsetDateTime.parse("2026-12-23T10:00:00Z"))));
        mvc.perform(get("/watchlist"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].valueChangePct").value(20.0));

        when(service.alerts(EMAIL, true, null, null)).thenReturn(new AlertPage(List.of(
                new AlertItem(1, 7, "Ayoub", "Club", AlertKind.VALUE_UP, "Valeur de Ayoub : 40 M€ → 48 M€ (+20 %)",
                        4e7, 4.8e7, 20.0, OffsetDateTime.parse("2026-12-23T10:05:00Z"), false)), 1, 0, 20, 1));
        mvc.perform(get("/alerts").param("unreadOnly", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].kind").value("VALUE_UP"))
                .andExpect(jsonPath("$.unread").value(1));

        when(service.unreadCount(EMAIL)).thenReturn(4L);
        mvc.perform(get("/alerts/unread-count")).andExpect(jsonPath("$.unread").value(4));
    }

    @Test
    @WithMockUser(username = EMAIL)
    void readAndUnfollowReturn204AndUnknownAlertIs404() throws Exception {
        mvc.perform(post("/alerts/1/read").with(csrf())).andExpect(status().isNoContent());
        mvc.perform(post("/alerts/read-all").with(csrf())).andExpect(status().isNoContent());
        mvc.perform(delete("/watchlist/7").with(csrf())).andExpect(status().isNoContent());
        verify(service).unfollow(EMAIL, 7L);

        doThrow(new AlertNotFoundException(99)).when(service).markRead(EMAIL, 99L);
        mvc.perform(post("/alerts/99/read").with(csrf()))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("Alerte 99 introuvable."));
    }

    @Test
    @WithMockUser(username = "admin@esi.ac.ma", roles = "ADMIN")
    void adminCanRunTheScan() throws Exception {
        when(scanner.scanAndPublish()).thenReturn(new ScanResult(12, 3, 2, 2));
        mvc.perform(post("/alerts/scan").with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.alertsCreated").value(2));
    }

    @Test
    @WithMockUser(username = EMAIL, roles = "SCOUT")
    void scoutCannotRunTheScan() throws Exception {
        mvc.perform(post("/alerts/scan").with(csrf())).andExpect(status().isForbidden());
    }

    @Test
    void requiresLogin() throws Exception {
        mvc.perform(get("/watchlist")).andExpect(status().isUnauthorized());
    }
}
