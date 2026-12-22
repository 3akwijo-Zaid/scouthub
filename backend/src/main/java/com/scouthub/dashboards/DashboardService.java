package com.scouthub.dashboards;

import com.scouthub.dashboards.DashboardRepository.LeagueAggregate;
import com.scouthub.dashboards.DashboardRepository.Ranking;
import com.scouthub.dashboards.dto.DashboardDtos.ClubDashboard;
import com.scouthub.dashboards.dto.DashboardDtos.ClubKpi;
import com.scouthub.dashboards.dto.DashboardDtos.ClubRow;
import com.scouthub.dashboards.dto.DashboardDtos.LeagueDashboard;
import com.scouthub.dashboards.dto.DashboardDtos.LeagueKpi;
import com.scouthub.dashboards.dto.DashboardDtos.LeaguesOverview;
import com.scouthub.dashboards.dto.DashboardDtos.PlayerRow;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Club and league dashboards (CdC: KPI cards with filters). Numbers come from the imported
 * Transfermarkt + FBref data; nothing here is predicted.
 * <ul>
 *   <li>under 23: players aged 22 or less, the usual "young player" cut in scouting;</li>
 *   <li>expiring contracts: contracts ending within the next 12 months;</li>
 *   <li>top scorers / creators: goals or assists per 90, only players with 900+ minutes,
 *       so a substitute with one goal in 30 minutes does not top the list.</li>
 * </ul>
 */
@Service
public class DashboardService {

    static final int TOP = 5;
    static final int MIN_MINUTES_FOR_RATES = 900;
    static final int EXPIRING_MONTHS = 12;

    /** Transfermarkt competition codes of the five leagues in the base. */
    static final Map<String, String[]> LEAGUES = Map.of(
            "GB1", new String[]{"Premier League", "Angleterre"},
            "ES1", new String[]{"LaLiga", "Espagne"},
            "IT1", new String[]{"Serie A", "Italie"},
            "L1", new String[]{"Bundesliga", "Allemagne"},
            "FR1", new String[]{"Ligue 1", "France"});

    private final DashboardRepository repository;
    private final Clock clock;

    @Autowired
    public DashboardService(DashboardRepository repository) {
        this(repository, Clock.systemUTC());
    }

    DashboardService(DashboardRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public LeaguesOverview leagues(String position) {
        String pos = normalizePosition(position);
        LocalDate expiring = expiringBefore();
        List<LeagueKpi> leagues = repository.leagues(pos, expiring).stream()
                .map(a -> kpi(a, pos))
                .toList();
        return new LeaguesOverview(leagues, expiring);
    }

    @Transactional(readOnly = true)
    public LeagueDashboard league(String code, String position) {
        String pos = normalizePosition(position);
        LocalDate expiring = expiringBefore();
        LeagueAggregate aggregate = repository.leagues(pos, expiring).stream()
                .filter(a -> a.code().equalsIgnoreCase(code.trim()))
                .findFirst()
                .orElseThrow(() -> new DashboardNotFoundException("Ligue « " + code.trim() + " » introuvable."));
        String league = aggregate.code();
        return new LeagueDashboard(
                kpi(aggregate, pos),
                repository.clubs(league, pos, expiring),
                repository.positions(league, null),
                repository.topPlayers(league, null, pos, Ranking.MARKET_VALUE, 0, TOP),
                repository.topPlayers(league, null, pos, Ranking.GOALS_P90, MIN_MINUTES_FOR_RATES, TOP),
                repository.topPlayers(league, null, pos, Ranking.ASSISTS_P90, MIN_MINUTES_FOR_RATES, TOP),
                expiring);
    }

    @Transactional(readOnly = true)
    public ClubDashboard club(long id) {
        DashboardRepository.ClubInfo info = repository.club(id)
                .orElseThrow(() -> new DashboardNotFoundException("Club " + id + " introuvable."));
        LocalDate expiring = expiringBefore();
        List<ClubRow> table = info.league() == null ? List.of() : repository.clubs(info.league(), "", expiring);
        ClubRow row = table.stream().filter(c -> c.id() == id).findFirst().orElse(null);
        String[] names = leagueNames(info.league());
        ClubKpi kpi = new ClubKpi(
                info.id(), info.name(), info.league(), names == null ? info.league() : names[0], info.country(),
                row == null ? 0 : row.players(),
                row == null ? null : row.averageAge(),
                row == null ? null : row.squadValue(),
                row == null ? null : row.valueRank(),
                table.size(),
                row == null ? 0 : row.under23(),
                row == null ? 0 : row.expiringContracts());
        return new ClubDashboard(kpi, repository.positions(null, id), repository.ageBands(id),
                repository.squad(id), expiring);
    }

    private LeagueKpi kpi(LeagueAggregate a, String position) {
        String[] names = leagueNames(a.code());
        PlayerRow mostValuable = first(repository.topPlayers(a.code(), null, position, Ranking.MARKET_VALUE, 0, 1));
        PlayerRow topScorer = first(repository.topPlayers(a.code(), null, position, Ranking.GOALS_P90,
                MIN_MINUTES_FOR_RATES, 1));
        return new LeagueKpi(a.code(), names == null ? a.code() : names[0],
                names == null ? a.country() : names[1], a.clubs(), a.players(), a.averageAge(),
                a.totalMarketValue(), a.medianMarketValue(), a.under23(), a.expiringContracts(),
                mostValuable, topScorer);
    }

    LocalDate expiringBefore() {
        return LocalDate.now(clock).plusMonths(EXPIRING_MONTHS);
    }

    /** "" = every position; anything else must be one of the four Transfermarkt groups. */
    static String normalizePosition(String position) {
        if (position == null || position.isBlank() || position.equalsIgnoreCase("any")) {
            return "";
        }
        String p = position.trim().toLowerCase(Locale.ROOT);
        return switch (p) {
            case "attack", "midfield", "defender", "goalkeeper" -> Character.toUpperCase(p.charAt(0)) + p.substring(1);
            default -> throw new DashboardQueryException("Poste inconnu : « " + position.trim()
                    + " » (Attack, Midfield, Defender ou Goalkeeper).");
        };
    }

    private static PlayerRow first(List<PlayerRow> rows) {
        return rows.isEmpty() ? null : rows.get(0);
    }

    /** Display name and country of a known league code, else null. */
    private static String[] leagueNames(String code) {
        return code == null ? null : LEAGUES.get(code.toUpperCase(Locale.ROOT));
    }
}
