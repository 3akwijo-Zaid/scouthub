package com.scouthub.copilot;

import com.scouthub.common.ApiExceptionHandler;
import com.scouthub.copilot.dto.CopilotAnswer;
import com.scouthub.copilot.dto.CopilotQuestion;
import com.scouthub.copilot.dto.CopilotSource;
import com.scouthub.copilot.dto.CreateReportRequest;
import com.scouthub.copilot.dto.PagedReports;
import com.scouthub.copilot.dto.ReportCreated;
import com.scouthub.copilot.dto.ReportDetail;
import com.scouthub.copilot.dto.ReportSummary;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import com.scouthub.players.PlayerNotFoundException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.OffsetDateTime;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest({ReportController.class, CopilotController.class})
@Import(ApiExceptionHandler.class)
class CopilotControllerTest {

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private RagService service;

    @MockitoBean
    private SwitchableChatClient chat;

    @Test
    @WithMockUser(username = "scout@scouthub.ma")
    void createsReportAndReturns201WithLocation() throws Exception {
        when(service.createReport(new CreateReportRequest(42L, "Hakimi", "Rapport complet."), "scout@scouthub.ma"))
                .thenReturn(new ReportCreated(7L, "Hakimi", 42L, 2));

        mvc.perform(post("/reports").contentType(MediaType.APPLICATION_JSON)
                        .with(csrf()).content("{\"playerId\":42,\"title\":\"Hakimi\",\"body\":\"Rapport complet.\"}"))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", "http://localhost/reports/7"))
                .andExpect(jsonPath("$.id").value(7))
                .andExpect(jsonPath("$.title").value("Hakimi"))
                .andExpect(jsonPath("$.playerId").value(42))
                .andExpect(jsonPath("$.chunks").value(2));
    }

    @Test
    @WithMockUser
    void rejectsReportWithMissingFields() throws Exception {
        mvc.perform(post("/reports").contentType(MediaType.APPLICATION_JSON)
                        .with(csrf()).content("{\"title\":\"\", \"body\":\" \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.title").exists())
                .andExpect(jsonPath("$.errors.body").exists());
    }

    @Test
    @WithMockUser
    void unknownPlayerOnReportReturns404() throws Exception {
        when(service.createReport(any(), any())).thenThrow(new PlayerNotFoundException(99));

        mvc.perform(post("/reports").contentType(MediaType.APPLICATION_JSON)
                        .with(csrf()).content("{\"playerId\":99,\"title\":\"T\",\"body\":\"C\"}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("Joueur 99 introuvable."));
    }

    @Test
    @WithMockUser
    void ollamaUnavailableReturns503Problem() throws Exception {
        when(service.createReport(any(), any()))
                .thenThrow(new LlmUnavailableException("Ollama est indisponible pour le calcul d'embedding."));

        mvc.perform(post("/reports").contentType(MediaType.APPLICATION_JSON)
                        .with(csrf()).content("{\"title\":\"T\",\"body\":\"C\"}"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.title").value("Service indisponible"))
                .andExpect(jsonPath("$.detail").value("Ollama est indisponible pour le calcul d'embedding."));
    }

    @Test
    @WithMockUser
    void asksCopilotAndReturnsAnswerWithSources() throws Exception {
        when(service.ask(new CopilotQuestion("Qui presse le mieux ?"))).thenReturn(new CopilotAnswer(
                "Le rapport [1] le dit.",
                List.of(new CopilotSource(1, 7L, "Hakimi", 42L, 0.91, "Extrait"))));

        mvc.perform(post("/copilot/ask").contentType(MediaType.APPLICATION_JSON)
                        .with(csrf()).content("{\"question\":\"Qui presse le mieux ?\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.answer").value("Le rapport [1] le dit."))
                .andExpect(jsonPath("$.sources[0].rank").value(1))
                .andExpect(jsonPath("$.sources[0].reportId").value(7))
                .andExpect(jsonPath("$.sources[0].playerId").value(42))
                .andExpect(jsonPath("$.sources[0].score").value(0.91))
                .andExpect(jsonPath("$.sources[0].excerpt").value("Extrait"));
    }

    @Test
    @WithMockUser
    void sourceWithoutPlayerOmitsPlayerId() throws Exception {
        when(service.ask(new CopilotQuestion("q"))).thenReturn(new CopilotAnswer("a",
                List.of(new CopilotSource(1, 7L, "Note", null, 0.5, "Extrait"))));

        mvc.perform(post("/copilot/ask").contentType(MediaType.APPLICATION_JSON)
                        .with(csrf()).content("{\"question\":\"q\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sources[0].playerId").doesNotExist());
    }

    @Test
    @WithMockUser
    void rejectsBlankQuestion() throws Exception {
        mvc.perform(post("/copilot/ask").contentType(MediaType.APPLICATION_JSON)
                        .with(csrf()).content("{\"question\":\"  \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.question").exists());
    }

    @Test
    @WithMockUser
    void ollamaDownOnAskReturns503() throws Exception {
        when(service.ask(eq(new CopilotQuestion("q")))).thenThrow(new LlmUnavailableException("Ollama est indisponible."));

        mvc.perform(post("/copilot/ask").contentType(MediaType.APPLICATION_JSON)
                        .with(csrf()).content("{\"question\":\"q\"}"))
                .andExpect(status().isServiceUnavailable());
    }

    @Test
    void unauthenticatedCallIsRejected() throws Exception {
        mvc.perform(post("/copilot/ask").contentType(MediaType.APPLICATION_JSON)
                        .with(csrf()).content("{\"question\":\"q\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @WithMockUser
    void providerStatusReportsCurrentAndAvailability() throws Exception {
        when(chat.provider()).thenReturn("ollama");
        when(chat.groqAvailable()).thenReturn(true);

        mvc.perform(get("/copilot/provider"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.provider").value("ollama"))
                .andExpect(jsonPath("$.groqAvailable").value(true));
    }

    @Test
    @WithMockUser
    void choosesProviderAndReturnsNewStatus() throws Exception {
        when(chat.provider()).thenReturn("groq", "groq");
        when(chat.groqAvailable()).thenReturn(true);

        mvc.perform(post("/copilot/provider").contentType(MediaType.APPLICATION_JSON)
                        .with(csrf()).content("{\"provider\":\"groq\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.provider").value("groq"));

        verify(chat).setProvider("groq");
    }

    @Test
    @WithMockUser
    void groqWithoutKeyReturns400() throws Exception {
        doThrow(new IllegalArgumentException("Groq n'est pas configuré : définissez GROQ_API_KEY."))
                .when(chat).setProvider("groq");

        mvc.perform(post("/copilot/provider").contentType(MediaType.APPLICATION_JSON)
                        .with(csrf()).content("{\"provider\":\"groq\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Groq n'est pas configuré : définissez GROQ_API_KEY."));
    }

    @Test
    @WithMockUser
    void listsReportsWithPagingAndPlayerFilter() throws Exception {
        OffsetDateTime createdAt = OffsetDateTime.parse("2026-12-20T10:15:30Z");
        when(service.listReports(42L, null, 1, 10)).thenReturn(new PagedReports(List.of(
                new ReportSummary(7L, "Hakimi", 42L, 2, createdAt),
                new ReportSummary(8L, "Note", null, 1, createdAt)), 12, 1, 10));

        mvc.perform(get("/reports").param("playerId", "42").param("page", "1").param("size", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value(7))
                .andExpect(jsonPath("$.content[0].title").value("Hakimi"))
                .andExpect(jsonPath("$.content[0].playerId").value(42))
                .andExpect(jsonPath("$.content[0].chunks").value(2))
                .andExpect(jsonPath("$.content[0].createdAt").exists())
                .andExpect(jsonPath("$.content[0].body").doesNotExist())
                .andExpect(jsonPath("$.content[1].playerId").doesNotExist())
                .andExpect(jsonPath("$.totalItems").value(12))
                .andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.pageSize").value(10));
    }

    @Test
    @WithMockUser
    void rejectsInvalidReportPaging() throws Exception {
        when(service.listReports(null, null, 0, 0))
                .thenThrow(new ReportQueryException("La taille de page doit être comprise entre 1 et 100."));

        mvc.perform(get("/reports").param("size", "0"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("La taille de page doit être comprise entre 1 et 100."));
    }

    @Test
    @WithMockUser
    void nonNumericReportPlayerFilterReturnsProblem400() throws Exception {
        mvc.perform(get("/reports").param("playerId", "abc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Paramètre invalide"));
    }

    @Test
    @WithMockUser
    void returnsReportDetail() throws Exception {
        when(service.getReport(7L)).thenReturn(new ReportDetail(7L, "Hakimi", "Rapport complet.", 42L, 2,
                OffsetDateTime.parse("2026-12-20T10:15:30Z")));

        mvc.perform(get("/reports/7"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(7))
                .andExpect(jsonPath("$.title").value("Hakimi"))
                .andExpect(jsonPath("$.body").value("Rapport complet."))
                .andExpect(jsonPath("$.playerId").value(42))
                .andExpect(jsonPath("$.chunks").value(2))
                .andExpect(jsonPath("$.createdAt").exists());
    }

    @Test
    @WithMockUser
    void unknownReportReturnsProblem404() throws Exception {
        when(service.getReport(99L)).thenThrow(new ReportNotFoundException(99));

        mvc.perform(get("/reports/99"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("Rapport 99 introuvable."));
    }

    @Test
    @WithMockUser
    void nonNumericReportIdReturnsProblem400() throws Exception {
        mvc.perform(get("/reports/abc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Paramètre invalide"));
    }

    @Test
    void unauthenticatedReportListIsRejected() throws Exception {
        mvc.perform(get("/reports"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @WithMockUser(username = "scout@scouthub.ma")
    void searchesReportsWithQ() throws Exception {
        OffsetDateTime createdAt = OffsetDateTime.parse("2026-12-20T10:15:30Z");
        when(service.listReports(null, "vitesse", 0, 20)).thenReturn(new PagedReports(List.of(
                new ReportSummary(7L, "Hakimi", 42L, 2, createdAt, "scout@scouthub.ma", null)), 1, 0, 20));

        mvc.perform(get("/reports").param("q", "vitesse"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].title").value("Hakimi"))
                .andExpect(jsonPath("$.content[0].authorEmail").value("scout@scouthub.ma"));
    }

    @Test
    @WithMockUser(username = "scout@scouthub.ma")
    void updatesReportAsAuthor() throws Exception {
        when(service.updateReport(7L, new CreateReportRequest(42L, "Hakimi v2", "Corps"), "scout@scouthub.ma", false))
                .thenReturn(new ReportCreated(7L, "Hakimi v2", 42L, 1));

        mvc.perform(put("/reports/7").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"playerId\":42,\"title\":\"Hakimi v2\",\"body\":\"Corps\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Hakimi v2"));
    }

    @Test
    @WithMockUser(username = "other@scouthub.ma", roles = "SCOUT")
    void updateAndDeleteForbiddenForOtherUser() throws Exception {
        when(service.updateReport(7L, new CreateReportRequest(null, "T", "C"), "other@scouthub.ma", false))
                .thenThrow(new ReportAccessDeniedException(7L));
        mvc.perform(put("/reports/7").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"T\",\"body\":\"C\"}"))
                .andExpect(status().isForbidden());

        doThrow(new ReportAccessDeniedException(7L)).when(service).deleteReport(7L, "other@scouthub.ma", false);
        mvc.perform(delete("/reports/7").with(csrf()))
                .andExpect(status().isForbidden());
    }

    @Test
    @WithMockUser(username = "admin@scouthub.ma", roles = "ADMIN")
    void adminDeletesReport() throws Exception {
        mvc.perform(delete("/reports/7").with(csrf())).andExpect(status().isNoContent());
        verify(service).deleteReport(7L, "admin@scouthub.ma", true);
    }

    @Test
    @WithMockUser(username = "scout@scouthub.ma")
    void deletingUnknownReportReturns404() throws Exception {
        doThrow(new ReportNotFoundException(99)).when(service).deleteReport(99L, "scout@scouthub.ma", false);
        mvc.perform(delete("/reports/99").with(csrf())).andExpect(status().isNotFound());
    }
}
