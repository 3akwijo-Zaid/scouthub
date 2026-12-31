package com.scouthub.copilot;

import com.scouthub.copilot.RagRepository.RetrievedChunk;
import com.scouthub.copilot.dto.CopilotAnswer;
import com.scouthub.copilot.dto.CopilotQuestion;
import com.scouthub.copilot.dto.CreateReportRequest;
import com.scouthub.copilot.dto.ReportCreated;
import com.scouthub.players.PlayerNotFoundException;
import com.scouthub.players.PlayerService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.lenient;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RagServiceTest {

    private static final UUID AUTHOR_ID = UUID.fromString("11111111-2222-3333-4444-555555555555");

    @Mock
    private RagRepository repository;

    @Mock
    private OllamaClient ollama;

    @Mock
    private PlayerService players;

    private RagService service;

    @BeforeEach
    void setUp() {
        service = new RagService(repository, ollama, ollama::chat, players, 3, 0.0);
        lenient().when(players.get(anyLong())).thenThrow(new PlayerNotFoundException(0L));
    }

    private static float[] vector(float value) {
        float[] v = new float[RagService.EMBEDDING_DIMENSIONS];
        java.util.Arrays.fill(v, value);
        return v;
    }

    @Test
    void createsReportEmbedsEachChunkAndStoresThem() {
        String longBody = "Rapide, technique et décisif dans les trente derniers mètres. ".repeat(40);
        when(repository.playerExists(42L)).thenReturn(true);
        when(ollama.embed(anyString())).thenReturn(vector(0.1f));
        when(repository.findUserIdByEmail("scout@scouthub.ma")).thenReturn(Optional.of(AUTHOR_ID));
        when(repository.insertReport(42L, AUTHOR_ID, "Hakimi", longBody.strip())).thenReturn(7L);

        ReportCreated created = service.createReport(
                new CreateReportRequest(42L, "  Hakimi  ", "  " + longBody + "  "), "scout@scouthub.ma");

        assertEquals(7L, created.id());
        assertEquals("Hakimi", created.title());
        assertEquals(42L, created.playerId());
        assertTrue(created.chunks() > 1);
        verify(repository).insertChunk(eq(7L), eq(0), anyString(), anyString());
        verify(ollama, times(created.chunks())).embed(anyString());
        ArgumentCaptor<Integer> indexes = ArgumentCaptor.forClass(Integer.class);
        verify(repository, times(created.chunks())).insertChunk(eq(7L), indexes.capture(), anyString(), anyString());
        List<Integer> stored = indexes.getAllValues();
        List<Integer> expected = new ArrayList<>();
        for (int i = 0; i < created.chunks(); i++) {
            expected.add(i);
        }
        assertEquals(expected, stored, "chunk indexes are 0..n-1 in order");
    }

    @Test
    void reportWithoutPlayerAndWithoutKnownAuthorStillWorks() {
        when(ollama.embed(anyString())).thenReturn(vector(0.2f));
        when(repository.findUserIdByEmail("x@y.ma")).thenReturn(Optional.empty());
        when(repository.insertReport(null, null, "Note", "Court rapport.")).thenReturn(3L);

        ReportCreated created = service.createReport(
                new CreateReportRequest(null, "Note", "Court rapport."), "x@y.ma");

        assertEquals(1, created.chunks());
        assertEquals(3L, created.id());
        verify(repository).insertChunk(eq(3L), eq(0), eq("Court rapport."), anyString());
    }

    @Test
    void unknownPlayerIsRejectedBeforeCallingOllama() {
        when(repository.playerExists(99L)).thenReturn(false);

        assertThrows(PlayerNotFoundException.class,
                () -> service.createReport(new CreateReportRequest(99L, "T", "Corps"), "a@b.ma"));

        verify(ollama, never()).embed(anyString());
        verify(repository, never()).insertReport(any(), any(), any(), any());
    }

    @Test
    void failedEmbeddingStoresNothing() {
        when(ollama.embed(anyString())).thenThrow(new LlmUnavailableException("down"));

        assertThrows(LlmUnavailableException.class,
                () -> service.createReport(new CreateReportRequest(null, "T", "Corps"), "a@b.ma"));

        verify(repository, never()).insertReport(any(), any(), any(), any());
        verify(repository, never()).insertChunk(anyInt(), anyInt(), any(), any());
    }

    @Test
    void wrongEmbeddingDimensionIsRejected() {
        when(ollama.embed(anyString())).thenReturn(new float[]{1f, 2f, 3f});

        LlmUnavailableException error = assertThrows(LlmUnavailableException.class,
                () -> service.createReport(new CreateReportRequest(null, "T", "Corps"), "a@b.ma"));
        assertTrue(error.getMessage().contains("768"));
    }

    @Test
    void asksOllamaWithNumberedContextAndReturnsNumberedSources() {
        when(ollama.embed("Qui presse le mieux ?")).thenReturn(vector(0.3f));
        when(repository.findNearest(anyString(), eq(3))).thenReturn(List.of(
                new RetrievedChunk(7L, "Hakimi", 42L, "Presse très haut et récupère beaucoup de ballons.", 0.91234),
                new RetrievedChunk(8L, "Note divers", null, "Un autre passage   avec\ndes espaces.", 0.8)));
        when(ollama.chat(anyString(), anyString())).thenReturn("Le rapport [1] dit qu'il presse haut.");

        CopilotAnswer answer = service.ask(new CopilotQuestion("  Qui presse le mieux ?  "));

        assertEquals("Le rapport [1] dit qu'il presse haut.", answer.answer());
        assertEquals(2, answer.sources().size());
        assertEquals(1, answer.sources().get(0).rank());
        assertEquals(7L, answer.sources().get(0).reportId());
        assertEquals("Hakimi", answer.sources().get(0).title());
        assertEquals(42L, answer.sources().get(0).playerId());
        assertEquals(0.9123, answer.sources().get(0).score());
        assertEquals("Presse très haut et récupère beaucoup de ballons.", answer.sources().get(0).excerpt());
        assertEquals(2, answer.sources().get(1).rank());
        assertNull(answer.sources().get(1).playerId());

        ArgumentCaptor<String> userPrompt = ArgumentCaptor.forClass(String.class);
        verify(ollama).chat(anyString(), userPrompt.capture());
        assertTrue(userPrompt.getValue().contains("Question : Qui presse le mieux ?"));
        assertTrue(userPrompt.getValue().contains("[1] Hakimi (rapport #7)"));
        assertTrue(userPrompt.getValue().contains("[2] Note divers (rapport #8)"));
    }

    @Test
    void noIndexedReportSkipsTheChatModel() {
        when(ollama.embed("Une question ?")).thenReturn(vector(0.4f));
        when(repository.findNearest(anyString(), eq(3))).thenReturn(List.of());

        CopilotAnswer answer = service.ask(new CopilotQuestion("Une question ?"));

        assertTrue(answer.answer().contains("Aucun rapport"));
        assertTrue(answer.sources().isEmpty());
        verify(ollama, never()).chat(anyString(), anyString());
    }

    @Test
    void ollamaFailureWhileAskingBecomesUnavailable() {
        when(ollama.embed(anyString())).thenThrow(new LlmUnavailableException("down"));

        assertThrows(LlmUnavailableException.class, () -> service.ask(new CopilotQuestion("Question")));
    }

    @Test
    void chatFailurePropagatesAsUnavailable() {
        when(ollama.embed(anyString())).thenReturn(vector(0.5f));
        when(repository.findNearest(anyString(), eq(3)))
                .thenReturn(List.of(new RetrievedChunk(1L, "T", null, "C", 0.5)));
        when(ollama.chat(anyString(), anyString())).thenThrow(new LlmUnavailableException("down"));

        assertThrows(LlmUnavailableException.class, () -> service.ask(new CopilotQuestion("Question")));
    }

    @Test
    void excerptFlattensWhitespaceAndTruncatesLongText() {
        assertEquals("a b c", RagService.excerpt("  a\n b\t\tc  "));
        String longText = "mot ".repeat(100);
        String excerpt = RagService.excerpt(longText);
        assertEquals(RagService.EXCERPT_CHARS, excerpt.length());
        assertTrue(excerpt.endsWith("…"));
    }

    @Test
    void topKLimitsAreClamped() {
        RagService low = new RagService(repository, ollama, ollama::chat, players, 0, 0.0);
        RagService high = new RagService(repository, ollama, ollama::chat, players, 999, 0.0);
        when(ollama.embed(anyString())).thenReturn(vector(0.1f));
        when(repository.findNearest(anyString(), anyInt())).thenReturn(List.of());

        low.ask(new CopilotQuestion("q"));
        high.ask(new CopilotQuestion("q"));

        verify(repository).findNearest(anyString(), eq(1));
        verify(repository).findNearest(anyString(), eq(20));
    }

    @Test
    void offTopicQuestionBelowMinScoreSkipsChatAndReturnsNoRelevantMessage() {
        RagService strict = new RagService(repository, ollama, ollama::chat, players, 3, 0.6);
        when(ollama.embed("Quelle est la capitale de la France ?")).thenReturn(vector(0.25f));
        when(repository.findNearest(anyString(), eq(3))).thenReturn(List.of(
                new RetrievedChunk(7L, "Hakimi", 42L, "Presse haut.", 0.57),
                new RetrievedChunk(8L, "El Kaabi", 44L, "Fort dans les airs.", 0.52)));

        CopilotAnswer answer = strict.ask(new CopilotQuestion("Quelle est la capitale de la France ?"));

        assertTrue(answer.answer().contains("assez pertinent"), answer.answer());
        assertTrue(answer.sources().isEmpty());
        verify(ollama, never()).chat(anyString(), anyString());
    }

    @Test
    void dropsLowScoreCandidatesAndKeepsOnlyRelevantSources() {
        RagService strict = new RagService(repository, ollama, ollama::chat, players, 3, 0.6);
        when(ollama.embed("Qui presse haut ?")).thenReturn(vector(0.3f));
        when(repository.findNearest(anyString(), eq(3))).thenReturn(List.of(
                new RetrievedChunk(7L, "Hakimi", 42L, "Presse très haut.", 0.71),
                new RetrievedChunk(9L, "Note cuisine", null, "Recette de couscous.", 0.55)));
        when(ollama.chat(anyString(), anyString())).thenReturn("Hakimi presse haut [1].");

        CopilotAnswer answer = strict.ask(new CopilotQuestion("Qui presse haut ?"));

        assertEquals("Hakimi presse haut [1].", answer.answer());
        assertEquals(1, answer.sources().size());
        assertEquals(1, answer.sources().get(0).rank());
        assertEquals(7L, answer.sources().get(0).reportId());
        ArgumentCaptor<String> userPrompt = ArgumentCaptor.forClass(String.class);
        verify(ollama).chat(anyString(), userPrompt.capture());
        assertTrue(userPrompt.getValue().contains("[1] Hakimi (rapport #7)"));
        assertTrue(userPrompt.getValue().contains("Presse très haut."));
        assertTrue(!userPrompt.getValue().contains("couscous"));
    }

    @Test
    void scoreEqualToMinScoreIsAccepted() {
        RagService strict = new RagService(repository, ollama, ollama::chat, players, 3, 0.6);
        when(ollama.embed("q")).thenReturn(vector(0.3f));
        when(repository.findNearest(anyString(), eq(3)))
                .thenReturn(List.of(new RetrievedChunk(7L, "T", null, "C", 0.6)));
        when(ollama.chat(anyString(), anyString())).thenReturn("ok [1]");

        CopilotAnswer answer = strict.ask(new CopilotQuestion("q"));

        assertEquals(1, answer.sources().size());
        verify(ollama).chat(anyString(), anyString());
    }

    @Test
    void uncitedAnswerGetsADeterministicSourcesLine() {
        when(ollama.embed("Qui presse ?")).thenReturn(vector(0.3f));
        when(repository.findNearest(anyString(), eq(3))).thenReturn(List.of(
                new RetrievedChunk(7L, "Hakimi", 42L, "Presse haut.", 0.91),
                new RetrievedChunk(8L, "El Kaabi", 44L, "Fort dans les airs.", 0.72)));
        when(ollama.chat(anyString(), anyString())).thenReturn("Hakimi presse haut.");

        CopilotAnswer answer = service.ask(new CopilotQuestion("Qui presse ?"));

        assertEquals("Hakimi presse haut.\n\nSources : [1] Hakimi ; [2] El Kaabi", answer.answer());
        assertEquals(2, answer.sources().size());
    }

    @Test
    void outOfRangeCitationIsTreatedAsUncitedAndReplacedByRealSources() {
        when(ollama.embed("Qui presse ?")).thenReturn(vector(0.3f));
        when(repository.findNearest(anyString(), eq(3))).thenReturn(List.of(
                new RetrievedChunk(7L, "Hakimi", 42L, "Presse haut.", 0.91)));
        when(ollama.chat(anyString(), anyString())).thenReturn("Selon [9], Hakimi presse haut.");

        CopilotAnswer answer = service.ask(new CopilotQuestion("Qui presse ?"));

        assertTrue(answer.answer().endsWith("Sources : [1] Hakimi"), answer.answer());
        assertTrue(answer.answer().startsWith("Selon [9], Hakimi presse haut."));
    }

    @Test
    void listReportsMapsRowsAndPagination() {
        var createdAt = java.time.OffsetDateTime.parse("2026-12-20T10:15:30Z");
        when(repository.countReports(null)).thenReturn(2L);
        when(repository.findReports(null, 20, 0)).thenReturn(List.of(
                new RagRepository.ReportSummaryRow(7L, "Hakimi", 42L, 2, createdAt),
                new RagRepository.ReportSummaryRow(8L, "Note", null, 1, createdAt)));

        com.scouthub.copilot.dto.PagedReports page = service.listReports(null, 0, 20);

        assertEquals(2, page.totalItems());
        assertEquals(0, page.page());
        assertEquals(20, page.pageSize());
        assertEquals(2, page.content().size());
        assertEquals(7L, page.content().get(0).id());
        assertEquals("Hakimi", page.content().get(0).title());
        assertEquals(42L, page.content().get(0).playerId());
        assertEquals(2, page.content().get(0).chunks());
        assertEquals(createdAt, page.content().get(0).createdAt());
        assertNull(page.content().get(1).playerId());
    }

    @Test
    void listReportsFiltersByPlayerAndSkipsEmptyPages() {
        when(repository.countReports(42L)).thenReturn(0L);

        var empty = service.listReports(42L, 0, 20);

        assertTrue(empty.content().isEmpty());
        assertEquals(0, empty.totalItems());
        verify(repository, never()).findReports(any(), anyInt(), anyInt());

        when(repository.countReports(null)).thenReturn(25L);
        var beyond = service.listReports(null, 2, 10);
        assertTrue(beyond.content().isEmpty());
        assertEquals(25, beyond.totalItems());
        verify(repository, never()).findReports(null, 10, 30);
    }

    @Test
    void listReportsRejectsInvalidPagingAndPlayerId() {
        assertThrows(ReportQueryException.class, () -> service.listReports(null, -1, 20));
        assertThrows(ReportQueryException.class, () -> service.listReports(null, 0, 0));
        assertThrows(ReportQueryException.class, () -> service.listReports(null, 0, RagService.MAX_PAGE_SIZE + 1));
        assertThrows(ReportQueryException.class, () -> service.listReports(0L, 0, 20));
        assertThrows(ReportQueryException.class, () -> service.listReports(null, Integer.MAX_VALUE, 20));
    }

    @Test
    void getReportMapsDetailOrThrowsNotFound() {
        var createdAt = java.time.OffsetDateTime.parse("2026-12-20T10:15:30Z");
        when(repository.findReport(7L)).thenReturn(Optional.of(
                new RagRepository.ReportDetailRow(7L, "Hakimi", "Rapport complet.", 42L, 2, createdAt)));
        when(repository.findReport(99L)).thenReturn(Optional.empty());

        var detail = service.getReport(7L);

        assertEquals(7L, detail.id());
        assertEquals("Hakimi", detail.title());
        assertEquals("Rapport complet.", detail.body());
        assertEquals(42L, detail.playerId());
        assertEquals(2, detail.chunks());
        assertEquals(createdAt, detail.createdAt());

        ReportNotFoundException error = assertThrows(ReportNotFoundException.class, () -> service.getReport(99L));
        assertEquals("Rapport 99 introuvable.", error.getMessage());
    }
}
