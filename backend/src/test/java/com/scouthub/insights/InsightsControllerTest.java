package com.scouthub.insights;

import com.scouthub.common.ApiExceptionHandler;
import com.scouthub.insights.InsightsDtos.FreshnessItem;
import com.scouthub.insights.InsightsDtos.FreshnessReport;
import com.scouthub.insights.InsightsDtos.QualityCheck;
import com.scouthub.insights.InsightsDtos.QualityReport;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.OffsetDateTime;
import java.util.List;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(InsightsController.class)
@Import(ApiExceptionHandler.class)
class InsightsControllerTest {

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private InsightsService service;

    @Test
    @WithMockUser(username = "scout@esi.ac.ma")
    void returnsFreshnessSources() throws Exception {
        OffsetDateTime now = OffsetDateTime.parse("2026-12-30T10:00:00Z");
        when(service.freshness()).thenReturn(new FreshnessReport(now, List.of(
                new FreshnessItem("players", "Joueurs", "Base Transfermarkt", 1797, "1797 joueurs", now, "à chaque import"))));
        mvc.perform(get("/insights/freshness"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sources[0].key").value("players"))
                .andExpect(jsonPath("$.sources[0].count").value(1797));
    }

    @Test
    @WithMockUser(username = "scout@esi.ac.ma")
    void returnsQualityScoreAndChecks() throws Exception {
        when(service.quality()).thenReturn(new QualityReport(OffsetDateTime.parse("2026-12-30T10:00:00Z"),
                78, 1797, 2, 91.5, List.of(
                        new QualityCheck("photo", "Photo", 1797, 1797, 100.0, "Photo résolue"),
                        new QualityCheck("foot", "Pied fort", 900, 1797, 50.1, "Souvent absent"))));
        mvc.perform(get("/insights/quality"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.overallScore").value(78))
                .andExpect(jsonPath("$.checks[1].pct").value(50.1))
                .andExpect(jsonPath("$.averageDatasetScore").value(91.5));
    }

    @Test
    void requiresLogin() throws Exception {
        mvc.perform(get("/insights/quality")).andExpect(status().isUnauthorized());
    }
}
