package com.scouthub.matches;

import com.scouthub.alerts.dto.AlertDtos.MatchInfo;
import com.scouthub.matches.dto.MatchDtos.Event;
import com.scouthub.matches.dto.MatchDtos.FirstTime;
import com.scouthub.matches.dto.MatchDtos.FollowedClub;
import com.scouthub.matches.dto.MatchDtos.Match;
import com.scouthub.matches.dto.MatchDtos.PlayerMatch;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/** SQL for the matches, the followed teams and what each player did (migration V20261231_1800). */
@Repository
public class MatchRepository {

    private static final String AGE =
            "date_part('year', age(current_date, coalesce(p.birth_date, make_date(p.birth_year, 7, 1))))::int";

    /** The match {@code m} between {@code h} and {@code v}, with an alias in front of every column. */
    private static String columns(String prefix, String atHome) {
        return """
                m.id as %1$sid, m.home_club_id as %1$shome_id, h.name as %1$shome, m.away_club_id as %1$saway_id, v.name as %1$saway,
                m.home_goals as %1$shome_goals, m.away_goals as %1$saway_goals, m.day as %1$sday, m.kickoff as %1$skickoff,
                (%2$s) as %1$sat_home""".formatted(prefix, atHome);
    }

    private final NamedParameterJdbcTemplate jdbc;

    public MatchRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<UUID> userId(String email) {
        return jdbc.query("select id from users where lower(email) = lower(:email)", Map.of("email", email),
                (rs, i) -> rs.getObject("id", UUID.class)).stream().findFirst();
    }

    // ── calendar ─────────────────────────────────────────────────────────

    /** One match, with its goals and cards. */
    /** Players who appeared in the match (local data, no formation). */
    public List<java.util.Map<String, Object>> matchPlayers(long matchId) {
        return jdbc.query("""
                select pm.club_id, pm.player_id, p.name, pm.minutes, pm.goals, pm.assists
                from player_matches pm
                join players p on p.id = pm.player_id
                where pm.match_id = :id
                order by pm.club_id, pm.minutes desc, pm.goals desc, p.name
                """, java.util.Map.of("id", matchId), (rs, i) -> {
            java.util.Map<String, Object> m = new java.util.LinkedHashMap<>();
            m.put("clubId", rs.getLong("club_id"));
            m.put("playerId", rs.getLong("player_id"));
            m.put("name", rs.getString("name"));
            m.put("minutes", rs.getInt("minutes"));
            m.put("goals", rs.getInt("goals"));
            m.put("assists", rs.getInt("assists"));
            return m;
        });
    }

    public Optional<Match> match(UUID user, long id) {
        MapSqlParameterSource params = new MapSqlParameterSource().addValue("user", user).addValue("id", id);
        List<Event> events = jdbc.query("""
                select e.kind, e.player_id, p.name, %s as age, e.club_id, e.minute,
                       exists (select 1 from watchlist w where w.user_id = :user and w.player_id = e.player_id) as mine
                from match_events e
                join players p on p.id = e.player_id
                where e.match_id = :id
                order by e.minute, e.ref
                """.formatted(AGE), params, (rs, i) -> new Event(rs.getString("kind"),
                rs.getLong("player_id"), rs.getString("name"), integer(rs, "age"), rs.getLong("club_id"),
                rs.getInt("minute"), rs.getBoolean("mine")));
        return jdbc.query("""
                with clubs_of_mine as (
                    select club_id from club_follows where user_id = :user
                    union
                    select p.club_id from watchlist w join players p on p.id = w.player_id
                    where w.user_id = :user and w.status <> 'DISMISSED' and p.club_id is not null
                )
                select m.*, h.name as home, v.name as away,
                       (m.home_club_id in (select club_id from clubs_of_mine)
                        or m.away_club_id in (select club_id from clubs_of_mine)) as mine
                from matches m
                join clubs h on h.id = m.home_club_id
                join clubs v on v.id = m.away_club_id
                where m.id = :id
                """, params, (rs, i) -> new Match(rs.getLong("id"), rs.getString("season"), rs.getString("league"),
                integer(rs, "matchday"), rs.getObject("day", LocalDate.class), time(rs, "kickoff"),
                rs.getLong("home_club_id"), rs.getString("home"), rs.getLong("away_club_id"), rs.getString("away"),
                integer(rs, "home_goals"), integer(rs, "away_goals"), rs.getBoolean("mine"), events, null)).stream().findFirst();
    }

    /** Matches between two days, both included. {@code league} and {@code clubId} are optional. */
    public List<Match> matches(UUID user, LocalDate from, LocalDate to, String league, Long clubId, boolean mineOnly) {
        MapSqlParameterSource params = new MapSqlParameterSource().addValue("user", user).addValue("from", from)
                .addValue("to", to).addValue("league", league).addValue("club", clubId).addValue("mineOnly", mineOnly);
        Map<Long, List<Event>> events = new HashMap<>();
        jdbc.query("""
                select e.match_id, e.kind, e.player_id, p.name, %s as age, e.club_id, e.minute,
                       exists (select 1 from watchlist w where w.user_id = :user and w.player_id = e.player_id) as mine
                from match_events e
                join matches m on m.id = e.match_id
                join players p on p.id = e.player_id
                where m.day between :from and :to
                order by e.minute, e.ref
                """.formatted(AGE), params, rs -> {
            events.computeIfAbsent(rs.getLong("match_id"), k -> new ArrayList<>()).add(new Event(rs.getString("kind"),
                    rs.getLong("player_id"), rs.getString("name"), integer(rs, "age"), rs.getLong("club_id"),
                    rs.getInt("minute"), rs.getBoolean("mine")));
        });
        return jdbc.query("""
                with clubs_of_mine as (
                    select club_id from club_follows where user_id = :user
                    union
                    select p.club_id from watchlist w join players p on p.id = w.player_id
                    where w.user_id = :user and w.status <> 'DISMISSED' and p.club_id is not null
                ), found as (
                    select m.*, h.name as home, v.name as away,
                           (m.home_club_id in (select club_id from clubs_of_mine)
                            or m.away_club_id in (select club_id from clubs_of_mine)) as mine
                    from matches m
                    join clubs h on h.id = m.home_club_id
                    join clubs v on v.id = m.away_club_id
                    where m.day between :from and :to
                      and (cast(:league as text) is null or m.league = :league)
                      and (cast(:club as bigint) is null or :club in (m.home_club_id, m.away_club_id))
                )
                select * from found where mine or not :mineOnly
                order by day, kickoff nulls last, league, id
                """, params, (rs, i) -> new Match(rs.getLong("id"), rs.getString("season"), rs.getString("league"),
                integer(rs, "matchday"), rs.getObject("day", LocalDate.class), time(rs, "kickoff"),
                rs.getLong("home_club_id"), rs.getString("home"), rs.getLong("away_club_id"), rs.getString("away"),
                integer(rs, "home_goals"), integer(rs, "away_goals"), rs.getBoolean("mine"),
                events.getOrDefault(rs.getLong("id"), List.of()), null));
    }

    // ── teams ────────────────────────────────────────────────────────────

    /** @return false when no such club exists */
    public boolean follow(UUID user, long club) {
        MapSqlParameterSource params = new MapSqlParameterSource().addValue("user", user).addValue("club", club);
        jdbc.update("""
                insert into club_follows (user_id, club_id) select :user, id from clubs where id = :club
                on conflict do nothing
                """, params);
        return Boolean.TRUE.equals(jdbc.queryForObject("select exists (select 1 from clubs where id = :club)", params,
                Boolean.class));
    }

    public void unfollow(UUID user, long club) {
        jdbc.update("delete from club_follows where user_id = :user and club_id = :club",
                new MapSqlParameterSource().addValue("user", user).addValue("club", club));
    }

    public List<FollowedClub> followedClubs(UUID user) {
        String sql = """
                select c.id, c.name, c.league, last.*, next.*
                from club_follows f
                join clubs c on c.id = f.club_id
                left join lateral (
                    select %s from matches m join clubs h on h.id = m.home_club_id join clubs v on v.id = m.away_club_id
                    where c.id in (m.home_club_id, m.away_club_id) and m.home_goals is not null
                    order by m.day desc limit 1) last on true
                left join lateral (
                    select %s from matches m join clubs h on h.id = m.home_club_id join clubs v on v.id = m.away_club_id
                    where c.id in (m.home_club_id, m.away_club_id) and m.home_goals is null and m.day >= current_date
                    order by m.day, m.kickoff limit 1) next on true
                where f.user_id = :user
                order by c.name
                """.formatted(columns("last_", "c.id = m.home_club_id"), columns("next_", "c.id = m.home_club_id"));
        return jdbc.query(sql, Map.of("user", user), (rs, i) -> new FollowedClub(rs.getLong("id"), rs.getString("name"),
                rs.getString("league"), match(rs, "last_"), match(rs, "next_")));
    }

    // ── players ──────────────────────────────────────────────────────────

    /** Every match a player took part in, the oldest first. */
    public List<PlayerMatch> playerMatches(long player) {
        String sql = """
                select m.season, x.minutes, x.goals, x.assists, x.xg, %s
                from player_matches x
                join matches m on m.id = x.match_id
                join clubs h on h.id = m.home_club_id
                join clubs v on v.id = m.away_club_id
                where x.player_id = :player
                order by m.day, m.id
                """.formatted(columns("m_", "x.club_id = m.home_club_id"));
        return jdbc.query(sql, Map.of("player", player), (rs, i) -> {
            double value = rs.getDouble("xg");
            Double xg = rs.wasNull() ? null : Math.round(value * 100) / 100.0;
            return new PlayerMatch(rs.getString("season"), match(rs, "m_"), rs.getInt("minutes"), rs.getInt("goals"),
                    rs.getInt("assists"), xg);
        });
    }

    /**
     * What young players did for the first time in the last {@code days}: came on, played a whole match, scored.
     * A player who already had a season in 2024-25 did not start with our first match, so he is left out.
     */
    public List<FirstTime> firstTimes(UUID user, int maxAge, int days, int limit) {
        String sql = """
                with young as (
                    select p.id, p.name, p.position, %1$s as age from players p
                    where coalesce(p.birth_date, make_date(p.birth_year, 7, 1)) > current_date - make_interval(years => :maxAge + 1)
                      and p.position <> 'Goalkeeper'
                      and not exists (select 1 from player_seasons s where s.player_id = p.id and s.season = '2024-25')
                ), played as (
                    select y.*, x.match_id, x.club_id, x.minutes, x.goals, m.day,
                           row_number() over (partition by y.id order by m.day) as nth,
                           case when x.minutes >= 85 then row_number() over (partition by y.id, x.minutes >= 85 order by m.day) end as nth_full,
                           case when x.goals > 0 then row_number() over (partition by y.id, x.goals > 0 order by m.day) end as nth_goal
                    from young y join player_matches x on x.player_id = y.id join matches m on m.id = x.match_id
                ), firsts as (
                    select 'GOAL' as kind, 1 as weight, played.* from played where nth_goal = 1
                    union all select 'DEBUT', 2, played.* from played where nth = 1
                    union all select 'FULL', 3, played.* from played where nth_full = 1
                )
                select f.kind, f.id as player_id, f.name, f.position, f.age, f.minutes, %2$s,
                       exists (select 1 from watchlist w where w.user_id = :user and w.player_id = f.id) as followed
                from (select distinct on (id, match_id) * from firsts order by id, match_id, weight) f
                join matches m on m.id = f.match_id
                join clubs h on h.id = m.home_club_id
                join clubs v on v.id = m.away_club_id
                where f.day >= current_date - :days
                order by f.day desc, f.weight, f.age, f.name
                limit :limit
                """.formatted(AGE, columns("m_", "f.club_id = m.home_club_id"));
        return jdbc.query(sql, new MapSqlParameterSource().addValue("user", user).addValue("maxAge", maxAge)
                .addValue("days", days).addValue("limit", limit), (rs, i) -> new FirstTime(rs.getString("kind"),
                rs.getLong("player_id"), rs.getString("name"), rs.getString("position"), integer(rs, "age"),
                rs.getBoolean("followed"), rs.getInt("minutes"), match(rs, "m_")));
    }

    // ── mapping ──────────────────────────────────────────────────────────

    private static MatchInfo match(ResultSet rs, String prefix) throws SQLException {
        long id = rs.getLong(prefix + "id");
        return rs.wasNull() ? null : new MatchInfo(id, rs.getLong(prefix + "home_id"), rs.getString(prefix + "home"),
                rs.getLong(prefix + "away_id"), rs.getString(prefix + "away"), integer(rs, prefix + "home_goals"),
                integer(rs, prefix + "away_goals"), rs.getObject(prefix + "day", LocalDate.class),
                time(rs, prefix + "kickoff"), rs.getBoolean(prefix + "at_home"), null);
    }

    private static Integer integer(ResultSet rs, String column) throws SQLException {
        int value = rs.getInt(column);
        return rs.wasNull() ? null : value;
    }

    private static OffsetDateTime time(ResultSet rs, String column) throws SQLException {
        Timestamp value = rs.getTimestamp(column);
        return value == null ? null : value.toInstant().atOffset(ZoneOffset.UTC);
    }
}
