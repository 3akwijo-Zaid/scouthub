package com.scouthub.reports;

import com.scouthub.copilot.RagService;
import com.scouthub.copilot.dto.ReportSummary;
import com.scouthub.observations.ObservationService;
import com.scouthub.observations.dto.ObservationDtos.Observation;
import com.scouthub.media.PlayerPhotoRepository;
import com.scouthub.players.PlayerService;
import com.scouthub.players.dto.PlayerDto;
import com.scouthub.talents.TalentService;
import com.scouthub.talents.dto.TalentDtos.PlayerSeasons;
import com.scouthub.talents.dto.TalentDtos.SeasonFigures;
import com.scouthub.twins.TwinCandidate;
import com.scouthub.twins.TwinMetric;
import com.scouthub.twins.TwinRepository;
import com.scouthub.twins.TwinService;
import com.scouthub.twins.TwinUnavailableException;
import com.scouthub.twins.dto.TwinDtos.MetricValue;
import com.scouthub.twins.dto.TwinDtos.TwinMatch;
import com.scouthub.twins.dto.TwinDtos.TwinPlayer;
import com.scouthub.twins.dto.TwinDtos.TwinResponse;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeSet;

/**
 * Assembles the three-page player report from the same services the web app reads, renders it as
 * LaTeX and compiles it to PDF. Every figure therefore matches the fiche on screen: the fair-value
 * assessment carried by the player DTO, the twin engine, the season history, the scouts'
 * observations and the written reports.
 */
@Service
public class PlayerReportService {

    private static final int MIN_TRANSFER_PEERS = 8;
    private static final int MIN_MINUTES = 450;
    private static final int TWIN_LIMIT = 6;
    private static final int MAX_OBSERVATIONS = 8;
    private static final int MAX_REPORTS = 8;

    private final PlayerService players;
    private final TwinService twins;
    private final TwinRepository twinPool;
    private final TalentService talents;
    private final ObservationService observations;
    private final RagService reports;
    private final PlayerPhotoRepository photos;
    private final String photoUrl;
    private final String crestUrl;
    private final LatexCompiler compiler;

    public PlayerReportService(PlayerService players, TwinService twins, TwinRepository twinPool,
                               TalentService talents, ObservationService observations,
                               RagService reports, PlayerPhotoRepository photos,
                               LatexCompiler compiler,
                               @org.springframework.beans.factory.annotation.Value("${scouthub.media.fotmob-image-url:https://images.fotmob.com/image_resources/playerimages/}") String photoUrl,
                               @org.springframework.beans.factory.annotation.Value("${scouthub.media.club-crest-url:https://tmssl.akamaized.net/images/wappen/head/}") String crestUrl) {
        this.players = players;
        this.twins = twins;
        this.twinPool = twinPool;
        this.talents = talents;
        this.observations = observations;
        this.reports = reports;
        this.photos = photos;
        this.photoUrl = photoUrl;
        this.crestUrl = crestUrl;
        this.compiler = compiler;
    }

    /** The formal download name: scouthub-fiche-<slug>-<yyyy-mm-dd>.pdf. */
    public String fileName(PlayerDto player, LocalDate day) {
        String slug = player.name() == null ? "" : player.name().toLowerCase(Locale.ROOT)
                .replaceAll("[^\\p{L}\\p{N}]+", "-").replaceAll("(^-|-$)", "");
        if (slug.isBlank()) {
            slug = "joueur-" + player.id();
        }
        return "scouthub-fiche-" + slug + "-" + day + ".pdf";
    }

    @Transactional(readOnly = true)
    public byte[] playerPdf(long playerId, String readerEmail) {
        PlayerDto player = players.get(playerId);
        PlayerSeasons seasons = talents.seasons(playerId);
        TwinResponse twin = twinsFor(playerId);
        List<Observation> seen = observations.list(readerEmail, playerId, false, 0, MAX_OBSERVATIONS).content();
        List<ReportSummary> written = reports.listReports(playerId, null, 0, MAX_REPORTS).content();
        Map<String, String> images = images(player, twin);
        LatexReportTemplate.Input input = new LatexReportTemplate.Input(
                player,
                roleLine(player),
                seasons.statsSeason().replace('-', '–'),
                LocalDate.now(ZoneOffset.UTC),
                perfRows(twin),
                twin == null ? 0 : twin.poolSize(),
                seasons,
                history(seasons),
                career(seasons),
                trend(seasons),
                transfers(player),
                duel(player, twin),
                seen,
                written,
                images.keySet());
        return compiler.compile(LatexReportTemplate.document(input), images);
    }

    /**
     * The same pictures the web page shows: the FotMob headshot of the player and of his twin,
     * and both club crests. Only successfully known sources are listed, so the template can fall
     * back to its placeholders.
     */
    private Map<String, String> images(PlayerDto player, TwinResponse twin) {
        Map<String, String> images = new LinkedHashMap<>();
        photos.findPhotoId(player.id()).ifPresent(id -> images.put("photo-target", photoUrl + id + ".png"));
        photos.findClubId(player.id()).ifPresent(club -> images.put("crest-target", crestUrl + club + ".png"));
        if (twin != null && !twin.twins().isEmpty()) {
            TwinPlayer other = twin.twins().get(0).player();
            if (other.id() != null) {
                photos.findPhotoId(other.id()).ifPresent(id -> images.put("photo-twin", photoUrl + id + ".png"));
            }
            if (other.clubId() != null) {
                images.put("crest-twin", crestUrl + other.clubId() + ".png");
            }
        }
        return images;
    }

    /** Percentiles of the player's own profile, as computed by the twin engine for his role. */
    private List<LatexReportTemplate.PerfRow> perfRows(TwinResponse twin) {
        if (twin == null) {
            return List.of();
        }
        List<LatexReportTemplate.PerfRow> rows = new ArrayList<>();
        for (MetricValue metric : twin.targetProfile()) {
            if (metric.value() == null) {
                continue;
            }
            boolean strong = twin.strengths() != null && twin.strengths().contains(metric.key());
            rows.add(new LatexReportTemplate.PerfRow(metric.label(), metric.value(),
                    metric.percentile() == null ? null : (int) Math.round(metric.percentile()), strong));
        }
        return rows;
    }

    private TwinResponse twinsFor(long playerId) {
        try {
            return twins.forPlayer(playerId, new TwinService.Filters(null, null, null, null, true, TWIN_LIMIT, null));
        } catch (TwinUnavailableException unavailable) {
            return null; // goalkeepers and unverified statistics: the report says so instead
        }
    }

    private LatexReportTemplate.Duel duel(PlayerDto player, TwinResponse twin) {
        if (twin == null || twin.twins().isEmpty()) {
            return null;
        }
        TwinMatch match = twin.twins().get(0);
        TwinPlayer target = twin.target();
        TwinPlayer other = match.player();
        return new LatexReportTemplate.Duel(
                target.name(), line(target.position(), target.subPosition(), target.club(), target.league()),
                other.name(), line(other.position(), other.subPosition(), other.club(), other.league()),
                match.score(), match.valueRatio(), match.breakdown(), twin.twins());
    }

    /** Newest season first, as the printed career table reads. */
    private List<SeasonFigures> history(PlayerSeasons seasons) {
        return seasons.seasons().stream()
                .sorted(Comparator.comparing(SeasonFigures::season).reversed())
                .toList();
    }

    private LatexReportTemplate.Career career(PlayerSeasons seasons) {
        int matches = 0, minutes = 0, goals = 0, assists = 0;
        for (SeasonFigures s : seasons.seasons()) {
            matches += s.matches() == null ? 0 : s.matches();
            minutes += s.minutes();
            goals += s.goals() == null ? 0 : s.goals();
            assists += s.assists() == null ? 0 : s.assists();
        }
        return new LatexReportTemplate.Career(seasons.seasons().size(), matches, minutes, goals, assists);
    }

    private List<LatexReportTemplate.TrendRow> trend(PlayerSeasons seasons) {
        List<SeasonFigures> history = history(seasons);
        if (history.size() < 2) {
            return List.of();
        }
        SeasonFigures now = history.get(0);
        SeasonFigures before = history.get(1);
        List<LatexReportTemplate.TrendRow> rows = new ArrayList<>();
        addTrend(rows, "Minutes", before.minutes(), now.minutes());
        addTrend(rows, "Buts", before.goals(), now.goals());
        addTrend(rows, "Passes décisives", before.assists(), now.assists());
        addTrend(rows, "xG", rounded(before.xg()), rounded(now.xg()));
        return rows;
    }

    private void addTrend(List<LatexReportTemplate.TrendRow> rows, String label, Integer before, Integer now) {
        if (before != null && now != null) {
            rows.add(new LatexReportTemplate.TrendRow(label, before, now, now - before));
        }
    }

    private static Integer rounded(Double value) {
        return value == null ? null : (int) Math.round(value);
    }

    /**
     * The virtual transfer, computed like the web page does: the player's per-90 figures ranked among
     * the players of his role in every other championship with a complete pool. No level correction.
     */
    private List<LatexReportTemplate.TransferRow> transfers(PlayerDto player) {
        Double[] stats = statsOf(player);
        boolean comparable = false;
        for (Double stat : stats) {
            comparable |= stat != null;
        }
        if (!comparable || "Goalkeeper".equalsIgnoreCase(player.position())) {
            return List.of();
        }
        List<TwinCandidate> pool = twinPool.loadPool();
        TreeSet<String> leagues = pool.stream().map(TwinCandidate::league)
                .filter(l -> l != null && !l.isBlank())
                .filter(l -> !l.equalsIgnoreCase(player.league()))
                .collect(java.util.stream.Collectors.toCollection(TreeSet::new));
        List<LatexReportTemplate.TransferRow> rows = new ArrayList<>();
        for (String league : leagues) {
            List<TwinCandidate> there = peers(pool, league, player);
            if (there.size() < MIN_TRANSFER_PEERS) {
                continue;
            }
            List<TwinCandidate> here = player.league() == null ? List.of() : peers(pool, player.league(), player);
            boolean rankableHere = here.size() >= MIN_TRANSFER_PEERS;
            double moved = 0;
            int told = 0;
            TwinMetric best = null;
            int bestPercentile = -1;
            for (TwinMetric metric : TwinMetric.values()) {
                Double value = stats[metric.ordinal()];
                if (value == null) {
                    continue;
                }
                int then = percentile(value, metric, there);
                if (then < 0) {
                    continue;
                }
                if (then > bestPercentile) {
                    bestPercentile = then;
                    best = metric;
                }
                if (rankableHere) {
                    moved += then - percentile(value, metric, here);
                    told++;
                }
            }
            if (best == null) {
                continue;
            }
            Integer delta = told == 0 ? null : (int) Math.round(moved / told);
            rows.add(new LatexReportTemplate.TransferRow(league, delta, best.label(), bestPercentile, there.size() + 1));
        }
        return rows;
    }

    /** Same role when it is common enough, the whole line otherwise, minutes floor applied. */
    private List<TwinCandidate> peers(List<TwinCandidate> pool, String league, PlayerDto player) {
        List<TwinCandidate> sameRole = pool.stream()
                .filter(c -> c.id() != player.id())
                .filter(c -> league.equalsIgnoreCase(c.league()))
                .filter(c -> c.minutes() != null && c.minutes() >= MIN_MINUTES)
                .filter(c -> equalsNullable(player.subPosition(), c.subPosition()))
                .toList();
        if (sameRole.size() >= MIN_TRANSFER_PEERS) {
            return sameRole;
        }
        return pool.stream()
                .filter(c -> c.id() != player.id())
                .filter(c -> league.equalsIgnoreCase(c.league()))
                .filter(c -> c.minutes() != null && c.minutes() >= MIN_MINUTES)
                .filter(c -> equalsNullable(player.position(), c.position()))
                .toList();
    }

    /** Mid-rank percentile like the web page, or -1 when the metric cannot be ranked there. */
    private int percentile(double value, TwinMetric metric, List<TwinCandidate> peers) {
        if (peers.isEmpty()) {
            return -1;
        }
        long below = peers.stream().filter(c -> c.stat(metric) < value).count();
        long tied = peers.stream().filter(c -> c.stat(metric) == value).count();
        return (int) Math.round(((below + (tied + 1) / 2.0) / (peers.size() + 1)) * 100);
    }

    private static Double[] statsOf(PlayerDto player) {
        return new Double[]{player.goalsP90(), player.assistsP90(), player.xgP90(), player.progPassesP90(),
                player.progCarriesP90(), player.tacklesP90(), player.interceptionsP90(), player.dribblesP90()};
    }

    private static boolean equalsNullable(String a, String b) {
        return a != null && a.equalsIgnoreCase(b);
    }

    private static String roleLine(PlayerDto player) {
        String role = player.subPosition() != null ? player.subPosition() : player.position();
        String club = player.club() == null ? "sans club" : player.club();
        String league = player.league() == null ? "" : " (" + LatexReportTemplate.leagueName(player.league()) + ")";
        return (role == null ? "Poste non renseigné" : role) + " · " + club + league;
    }

    private static String line(String position, String subPosition, String club, String league) {
        String role = subPosition != null ? subPosition : position;
        String where = club == null ? "" : " · " + club;
        return (role == null ? "Joueur" : role) + where
                + (league == null ? "" : " · " + LatexReportTemplate.leagueName(league));
    }
}
