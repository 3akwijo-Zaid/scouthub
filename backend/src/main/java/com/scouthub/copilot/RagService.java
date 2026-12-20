package com.scouthub.copilot;

import com.scouthub.copilot.RagRepository.RetrievedChunk;
import com.scouthub.copilot.dto.CopilotAnswer;
import com.scouthub.copilot.dto.CopilotSource;
import com.scouthub.copilot.dto.CreateReportRequest;
import com.scouthub.copilot.dto.ReportCreated;
import com.scouthub.players.PlayerNotFoundException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Scout Copilot skeleton (CdC Sprint 3): a scouting report is chunked, each chunk is
 * embedded with Ollama and stored in pgvector; a question is embedded, the closest chunks
 * are retrieved by cosine distance and given to the chat model as the only context.
 * The answer cites the reports it was given; nothing is generated when there is no report.
 */
@Service
public class RagService {

    /** nomic-embed-text returns 768 dimensions; must match {@code vector(768)} in the migration. */
    static final int EMBEDDING_DIMENSIONS = 768;
    static final int EXCERPT_CHARS = 160;

    private static final String ANSWER_SYSTEM_PROMPT = """
            Tu es Scout Copilot, l'assistant de scouting de ScoutHub.
            Réponds à la question uniquement à partir des extraits de rapports fournis.
            Cite chaque source utilisée avec son numéro entre crochets, par exemple [1].
            Si les extraits ne permettent pas de répondre, dis-le clairement sans inventer.
            Réponds dans la langue de la question, en quelques phrases.
            """;

    private final RagRepository repository;
    private final OllamaClient ollama;
    private final int topK;

    public RagService(RagRepository repository, OllamaClient ollama,
                      @Value("${scouthub.rag.top-k:5}") int topK) {
        this.repository = repository;
        this.ollama = ollama;
        this.topK = Math.max(1, Math.min(topK, 20));
    }

    /**
     * Chunks the report, embeds every chunk, then stores report + chunks atomically.
     * Embedding runs before the first insert: if Ollama is down, nothing is stored (503).
     */
    @Transactional
    public ReportCreated createReport(CreateReportRequest request, String authorEmail) {
        if (request.playerId() != null && !repository.playerExists(request.playerId())) {
            throw new PlayerNotFoundException(request.playerId());
        }
        String title = request.title().trim();
        String body = request.body().strip();
        List<String> chunks = ReportChunker.chunk(body);
        List<float[]> embeddings = new ArrayList<>(chunks.size());
        for (String chunk : chunks) {
            embeddings.add(checkedEmbedding(ollama.embed(chunk)));
        }

        UUID authorId = authorEmail == null ? null : repository.findUserIdByEmail(authorEmail).orElse(null);
        long reportId = repository.insertReport(request.playerId(), authorId, title, body);
        for (int i = 0; i < chunks.size(); i++) {
            repository.insertChunk(reportId, i, chunks.get(i), RagRepository.vectorLiteral(embeddings.get(i)));
        }
        return new ReportCreated(reportId, title, request.playerId(), chunks.size());
    }

    /** Retrieves the closest report chunks and asks Ollama to answer from them only. */
    public CopilotAnswer ask(String question) {
        String q = question.trim();
        float[] questionEmbedding = checkedEmbedding(ollama.embed(q));
        List<RetrievedChunk> hits = repository.findNearest(RagRepository.vectorLiteral(questionEmbedding), topK);
        if (hits.isEmpty()) {
            return new CopilotAnswer(
                    "Aucun rapport de scouting n'est indexé pour l'instant : ajoutez un rapport avant d'interroger le Copilot.",
                    List.of());
        }

        StringBuilder context = new StringBuilder();
        for (int i = 0; i < hits.size(); i++) {
            RetrievedChunk hit = hits.get(i);
            context.append('[').append(i + 1).append("] ")
                    .append(hit.title()).append(" (rapport #").append(hit.reportId()).append(")\n")
                    .append(hit.content()).append("\n\n");
        }
        String answer = ollama.chat(ANSWER_SYSTEM_PROMPT,
                "Question : " + q + "\n\nExtraits :\n" + context);

        List<CopilotSource> sources = new ArrayList<>(hits.size());
        for (int i = 0; i < hits.size(); i++) {
            RetrievedChunk hit = hits.get(i);
            sources.add(new CopilotSource(
                    i + 1,
                    hit.reportId(),
                    hit.title(),
                    hit.playerId(),
                    Math.round(hit.score() * 10_000.0) / 10_000.0,
                    excerpt(hit.content())));
        }
        return new CopilotAnswer(answer, sources);
    }

    private static float[] checkedEmbedding(float[] embedding) {
        if (embedding == null || embedding.length != EMBEDDING_DIMENSIONS) {
            throw new OllamaUnavailableException(
                    "Embedding de dimension inattendue (attendu " + EMBEDDING_DIMENSIONS + ").");
        }
        for (float value : embedding) {
            if (!Float.isFinite(value)) {
                throw new OllamaUnavailableException("Embedding invalide renvoyé par Ollama.");
            }
        }
        return embedding;
    }

    static String excerpt(String content) {
        String flat = content.replaceAll("\\s+", " ").strip();
        return flat.length() <= EXCERPT_CHARS ? flat : flat.substring(0, EXCERPT_CHARS - 1).strip() + "…";
    }
}
