package com.scouthub.copilot;

import com.scouthub.copilot.RagRepository.RetrievedChunk;
import com.scouthub.copilot.dto.CopilotAnswer;
import com.scouthub.copilot.dto.CopilotSource;
import com.scouthub.copilot.dto.CreateReportRequest;
import com.scouthub.copilot.dto.CopilotQuestion;
import com.scouthub.copilot.dto.PagedReports;
import com.scouthub.copilot.dto.ReportCreated;
import com.scouthub.copilot.dto.ReportDetail;
import com.scouthub.copilot.dto.ReportSummary;
import com.scouthub.players.PlayerNotFoundException;
import com.scouthub.players.PlayerService;
import com.scouthub.players.dto.PlayerDto;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Scout Copilot skeleton (CdC Sprint 3): a scouting report is chunked, each chunk is
 * embedded with Ollama and stored in pgvector; a question is embedded, the closest chunks
 * are retrieved by cosine distance and given to the chat model as the only context.
 * Chunks below {@code scouthub.rag.min-score} are discarded, so an unrelated question
 * gets no answer instead of the model's general knowledge.
 */
@Service
public class RagService {

    /** nomic-embed-text returns 768 dimensions; must match {@code vector(768)} in the migration. */
    static final int EMBEDDING_DIMENSIONS = 768;
    static final int EXCERPT_CHARS = 160;
    static final int MAX_PAGE_SIZE = 100;

    static final String NO_REPORTS_ANSWER =
            "Aucun rapport de scouting n'est indexé pour l'instant : ajoutez un rapport avant d'interroger le Copilot.";
    static final String NO_RELEVANT_ANSWER =
            "Aucun extrait de rapport n'est assez pertinent pour répondre à cette question.";

    private static final Pattern CITATION = Pattern.compile("\\[(\\d+)]");
    /** Attached screenshots live in the body as data URIs; they must not be embedded as text. */
    private static final Pattern EMBEDDED_IMAGE = Pattern.compile("!\\[[^\\]]*]\\(\\s*data:image/[^)]+\\)");

    private static final String ANSWER_SYSTEM_PROMPT = """
            Tu es Scout Copilot, l'assistant de scouting de ScoutHub, un analyste professionnel.
            Réponds à la question uniquement à partir des extraits de rapports fournis.
            N'utilise aucune connaissance extérieure aux extraits.
            Structure ta réponse autour des points analytiques, de l'approche tactique et des perspectives d'avenir du joueur.
            Sois précis : donne des exemples concrets, cite des séquences observées et relève les forces comme les limites.
            Cite chaque source utilisée avec son numéro entre crochets, par exemple [1].
            Si les extraits ne permettent pas de répondre, dis-le clairement sans inventer.
            Réponds dans la langue de la question, en 3 à 5 paragraphes détaillés.
            """;

    private final RagRepository repository;
    private final OllamaClient ollama;
    private final ChatClient chat;
    private final PlayerService players;
    private final int topK;
    private final double minScore;

    public RagService(RagRepository repository, OllamaClient ollama, ChatClient chat, PlayerService players,
                      @Value("${scouthub.rag.top-k:5}") int topK,
                      @Value("${scouthub.rag.min-score:0.6}") double minScore) {
        this.repository = repository;
        this.ollama = ollama;
        this.chat = chat;
        this.players = players;
        this.topK = Math.max(1, Math.min(topK, 20));
        this.minScore = Double.isFinite(minScore) ? Math.max(-1.0, Math.min(1.0, minScore)) : 0.0;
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
        List<String> chunks = ReportChunker.chunk(indexable(body));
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

    /** Paginated report list, newest first, optionally restricted to one player. */
    @Transactional(readOnly = true)
    public PagedReports listReports(Long playerId, int page, int size) {
        return listReports(playerId, null, page, size);
    }

    /** Same list, with an optional full-text search on the title and the body. */
    @Transactional(readOnly = true)
    public PagedReports listReports(Long playerId, String q, int page, int size) {
        if (page < 0) {
            throw new ReportQueryException("Le numéro de page doit être positif ou nul.");
        }
        if (size < 1 || size > MAX_PAGE_SIZE) {
            throw new ReportQueryException("La taille de page doit être comprise entre 1 et " + MAX_PAGE_SIZE + ".");
        }
        if (playerId != null && playerId <= 0) {
            throw new ReportQueryException("L'identifiant de joueur doit être strictement positif.");
        }
        String query = q == null ? "" : q.trim();
        if (query.length() > 200) {
            throw new ReportQueryException("La recherche ne doit pas dépasser 200 caractères.");
        }
        long offset = (long) page * size;
        if (offset > Integer.MAX_VALUE) {
            throw new ReportQueryException("Le numéro de page est trop grand.");
        }
        long total = query.isEmpty() ? repository.countReports(playerId) : repository.countReports(playerId, query);
        if (total == 0 || offset >= total) {
            return new PagedReports(List.of(), total, page, size);
        }
        List<ReportSummary> content = (query.isEmpty()
                ? repository.findReports(playerId, size, (int) offset)
                : repository.findReports(playerId, query, size, (int) offset)).stream()
                .map(RagService::toSummary)
                .toList();
        return new PagedReports(content, total, page, size);
    }

    /**
     * Edits a report then re-indexes it: the old chunks are replaced by new embeddings computed
     * before touching the database, so an Ollama failure leaves the report unchanged.
     * Only the author or an admin may edit.
     */
    @Transactional
    public ReportCreated updateReport(long id, CreateReportRequest request, String actorEmail, boolean admin) {
        RagRepository.ReportDetailRow existing = repository.findReport(id)
                .orElseThrow(() -> new ReportNotFoundException(id));
        if (!canModify(existing.authorEmail(), actorEmail, admin)) {
            throw new ReportAccessDeniedException(id);
        }
        if (request.playerId() != null && !repository.playerExists(request.playerId())) {
            throw new PlayerNotFoundException(request.playerId());
        }
        String title = request.title().trim();
        String body = request.body().strip();
        List<String> chunks = ReportChunker.chunk(indexable(body));
        List<float[]> embeddings = new ArrayList<>(chunks.size());
        for (String chunk : chunks) {
            embeddings.add(checkedEmbedding(ollama.embed(chunk)));
        }
        if (repository.updateReport(id, request.playerId(), title, body) == 0) {
            throw new ReportNotFoundException(id);
        }
        repository.deleteChunks(id);
        for (int i = 0; i < chunks.size(); i++) {
            repository.insertChunk(id, i, chunks.get(i), RagRepository.vectorLiteral(embeddings.get(i)));
        }
        return new ReportCreated(id, title, request.playerId(), chunks.size());
    }

    /** Deletes a report and its chunks. Only the author or an admin may delete. */
    @Transactional
    public void deleteReport(long id, String actorEmail, boolean admin) {
        RagRepository.ReportDetailRow existing = repository.findReport(id)
                .orElseThrow(() -> new ReportNotFoundException(id));
        if (!canModify(existing.authorEmail(), actorEmail, admin)) {
            throw new ReportAccessDeniedException(id);
        }
        repository.deleteReport(id);
    }

    static boolean canModify(String authorEmail, String actorEmail, boolean admin) {
        if (admin) {
            return true;
        }
        return authorEmail != null && actorEmail != null && authorEmail.equalsIgnoreCase(actorEmail);
    }

    @Transactional(readOnly = true)
    public ReportDetail getReport(long id) {
        return repository.findReport(id)
                .map(RagService::toDetail)
                .orElseThrow(() -> new ReportNotFoundException(id));
    }

    /** Retrieves the closest relevant report chunks and asks the chat model to answer from them only. */
    public CopilotAnswer ask(CopilotQuestion request) {
        String q = request.question().trim();
        float[] questionEmbedding = checkedEmbedding(ollama.embed(q));
        List<RetrievedChunk> candidates = repository.findNearest(RagRepository.vectorLiteral(questionEmbedding), topK);
        if (candidates.isEmpty()) {
            return new CopilotAnswer(NO_REPORTS_ANSWER, List.of());
        }
        List<RetrievedChunk> hits = candidates.stream()
                .filter(hit -> hit.score() >= minScore)
                .toList();
        if (hits.isEmpty()) {
            return new CopilotAnswer(NO_RELEVANT_ANSWER, List.of());
        }

        StringBuilder context = new StringBuilder();
        for (int i = 0; i < hits.size(); i++) {
            RetrievedChunk hit = hits.get(i);
            context.append('[').append(i + 1).append("] ")
                    .append(hit.title()).append(" (rapport #").append(hit.reportId()).append(")\n")
                    .append(hit.content()).append("\n\n");
        }

        Long playerId = request.playerId();
        if (playerId != null) {
            try {
                PlayerDto p = players.get(playerId);
                context.append("--- Statistiques du joueur ---\n");
                context.append("Nom : ").append(p.name()).append("\n");
                if (p.position() != null) context.append("Poste : ").append(p.position()).append("\n");
                if (p.subPosition() != null) context.append("Poste précis : ").append(p.subPosition()).append("\n");
                if (p.club() != null) context.append("Club : ").append(p.club()).append("\n");
                if (p.league() != null) context.append("Championnat : ").append(p.league()).append("\n");
                if (p.age() != null) context.append("Âge : ").append(p.age()).append(" ans\n");
                if (p.minutes() != null) context.append("Minutes jouées : ").append(p.minutes()).append("\n");
                if (p.goalsP90() != null) context.append("Buts / 90 : ").append(String.format("%.2f", p.goalsP90())).append("\n");
                if (p.assistsP90() != null) context.append("Passes décisives / 90 : ").append(String.format("%.2f", p.assistsP90())).append("\n");
                if (p.xgP90() != null) context.append("xG / 90 : ").append(String.format("%.2f", p.xgP90())).append("\n");
                if (p.progPassesP90() != null) context.append("Passes progressives / 90 : ").append(String.format("%.2f", p.progPassesP90())).append("\n");
                if (p.progCarriesP90() != null) context.append("Portées progressives / 90 : ").append(String.format("%.2f", p.progCarriesP90())).append("\n");
                if (p.tacklesP90() != null) context.append("Tacles / 90 : ").append(String.format("%.2f", p.tacklesP90())).append("\n");
                if (p.interceptionsP90() != null) context.append("Interceptions / 90 : ").append(String.format("%.2f", p.interceptionsP90())).append("\n");
                if (p.dribblesP90() != null) context.append("Dribbles réussis / 90 : ").append(String.format("%.2f", p.dribblesP90())).append("\n");
                if (p.statsSeason() != null) context.append("Saison des stats : ").append(p.statsSeason()).append("\n");
                context.append("\n");
            } catch (PlayerNotFoundException ignored) {
                // ignore missing playerId
            }
        }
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
        String answer = chat.chat(ANSWER_SYSTEM_PROMPT,
                "Question : " + q + "\n\nExtraits :\n" + context);
        if (!hasValidCitation(answer, sources.size())) {
            // Small local models sometimes forget the [n] markers: add a deterministic sources line.
            StringBuilder cited = new StringBuilder(answer.strip()).append("\n\nSources : ");
            for (int i = 0; i < sources.size(); i++) {
                if (i > 0) {
                    cited.append(" ; ");
                }
                CopilotSource source = sources.get(i);
                cited.append('[').append(source.rank()).append("] ").append(source.title());
            }
            answer = cited.toString();
        }
        return new CopilotAnswer(answer, sources);
    }

    private static boolean hasValidCitation(String answer, int sourceCount) {
        var matcher = CITATION.matcher(answer);
        while (matcher.find()) {
            try {
                int rank = Integer.parseInt(matcher.group(1));
                if (rank >= 1 && rank <= sourceCount) {
                    return true;
                }
            } catch (NumberFormatException ignored) {
                // an oversized group cannot be a valid source rank
            }
        }
        return false;
    }

    private static ReportSummary toSummary(RagRepository.ReportSummaryRow row) {
        return new ReportSummary(row.id(), row.title(), row.playerId(), row.chunks(), row.createdAt(),
                row.authorEmail(), row.updatedAt());
    }

    private static ReportDetail toDetail(RagRepository.ReportDetailRow row) {
        return new ReportDetail(row.id(), row.title(), row.body(), row.playerId(), row.chunks(), row.createdAt(),
                row.authorEmail(), row.updatedAt());
    }

    private static float[] checkedEmbedding(float[] embedding) {
        if (embedding == null || embedding.length != EMBEDDING_DIMENSIONS) {
            throw new LlmUnavailableException(
                    "Embedding de dimension inattendue (attendu " + EMBEDDING_DIMENSIONS + ").");
        }
        for (float value : embedding) {
            if (!Float.isFinite(value)) {
                throw new LlmUnavailableException("Embedding invalide renvoyé par Ollama.");
            }
        }
        return embedding;
    }

    static String excerpt(String content) {
        String flat = content.replaceAll("\\s+", " ").strip();
        return flat.length() <= EXCERPT_CHARS ? flat : flat.substring(0, EXCERPT_CHARS - 1).strip() + "…";
    }

    /** The text that is embedded: screenshots are stored in the report but never indexed. */
    private static String indexable(String body) {
        return EMBEDDED_IMAGE.matcher(body).replaceAll("").replaceAll("\\n{3,}", "\n\n");
    }
}
