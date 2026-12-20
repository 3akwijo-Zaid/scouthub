package com.scouthub.copilot;

import com.scouthub.common.ApiExceptionHandler;
import com.scouthub.copilot.dto.CopilotAnswer;
import com.scouthub.copilot.dto.CopilotSource;
import com.scouthub.copilot.dto.CreateReportRequest;
import com.scouthub.copilot.dto.ReportCreated;
import com.scouthub.players.PlayerNotFoundException;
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
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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
                .thenThrow(new OllamaUnavailableException("Ollama est indisponible pour le calcul d'embedding."));

        mvc.perform(post("/reports").contentType(MediaType.APPLICATION_JSON)
                        .with(csrf()).content("{\"title\":\"T\",\"body\":\"C\"}"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.title").value("Service indisponible"))
                .andExpect(jsonPath("$.detail").value("Ollama est indisponible pour le calcul d'embedding."));
    }

    @Test
    @WithMockUser
    void asksCopilotAndReturnsAnswerWithSources() throws Exception {
        when(service.ask("Qui presse le mieux ?")).thenReturn(new CopilotAnswer(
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
        when(service.ask("q")).thenReturn(new CopilotAnswer("a",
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
        when(service.ask(eq("q"))).thenThrow(new OllamaUnavailableException("Ollama est indisponible."));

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
}
