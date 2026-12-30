package com.scouthub.observations;

import com.scouthub.observations.dto.ObservationRequestDtos.AvailableScout;
import com.scouthub.observations.dto.ObservationRequestDtos.CreateObservationRequest;
import com.scouthub.observations.dto.ObservationRequestDtos.ObservationRequest;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/** Table {@code observation_requests}. A request is only read by the two people it concerns. */
@Repository
public class ObservationRequestRepository {

    static final int LIMIT = 200;

    private static final String SELECT = """
            select r.id, r.player_id, p.name as player_name, coalesce(p.sub_position, p.position) as player_role,
                   c.name as club, r.match_label, r.due_on, r.question, r.status, r.reason, r.observation_id,
                   o.verdict, o.note, coalesce(a.full_name, split_part(a.email, '@', 1)) as requester,
                   coalesce(s.full_name, split_part(s.email, '@', 1)) as scout, r.scout_id = :reader as received,
                   r.created_at, r.closed_at
            from observation_requests r
            join players p on p.id = r.player_id
            left join clubs c on c.id = p.club_id
            left join observations o on o.id = r.observation_id
            join users a on a.id = r.requester_id
            join users s on s.id = r.scout_id
            """;

    private final NamedParameterJdbcTemplate jdbc;

    public ObservationRequestRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** The least busy first. */
    public List<AvailableScout> scouts() {
        return jdbc.query("""
                select u.id, coalesce(u.full_name, split_part(u.email, '@', 1)) as name,
                       (select count(*) from observation_requests r where r.scout_id = u.id and r.status = 'OPEN') as open
                from users u
                where u.role = 'SCOUT' and u.enabled
                order by open, name
                """, Map.of(), (rs, i) -> new AvailableScout(rs.getObject("id", UUID.class), rs.getString("name"), rs.getInt("open")));
    }

    public boolean isScout(UUID id) {
        return Boolean.TRUE.equals(jdbc.queryForObject(
                "select exists (select 1 from users where id = :id and role = 'SCOUT' and enabled)", Map.of("id", id), Boolean.class));
    }

    /** Empty when this scout already has an open request about this player. */
    public Optional<Long> insert(UUID requester, CreateObservationRequest r) {
        return jdbc.query("""
                insert into observation_requests (requester_id, scout_id, player_id, match_label, due_on, question)
                values (:requester, :scout, :player, :match, :due, :question)
                on conflict (scout_id, player_id) where status = 'OPEN' do nothing
                returning id
                """, new MapSqlParameterSource().addValue("requester", requester).addValue("scout", r.scoutId())
                .addValue("player", r.playerId()).addValue("match", trimToNull(r.matchLabel()))
                .addValue("due", r.dueOn()).addValue("question", trimToNull(r.question())),
                (rs, i) -> rs.getLong("id")).stream().findFirst();
    }

    public Optional<ObservationRequest> find(long id, UUID reader) {
        return jdbc.query(SELECT + " where r.id = :id and :reader in (r.scout_id, r.requester_id)",
                Map.of("id", id, "reader", reader), (rs, i) -> toDto(rs)).stream().findFirst();
    }

    /** What still has to be seen first, the nearest date on top; then the latest answers. */
    public List<ObservationRequest> find(UUID reader, Long playerId) {
        return jdbc.query(SELECT + """
                where :reader in (r.scout_id, r.requester_id)
                  and (cast(:playerId as bigint) is null or r.player_id = :playerId)
                order by r.status <> 'OPEN', case when r.status = 'OPEN' then r.due_on end nulls last,
                         coalesce(r.closed_at, r.created_at) desc, r.id desc
                limit :limit
                """, new MapSqlParameterSource().addValue("reader", reader).addValue("playerId", playerId).addValue("limit", LIMIT),
                (rs, i) -> toDto(rs));
    }

    public boolean decline(long id, UUID scout, String reason) {
        return jdbc.update("""
                update observation_requests set status = 'DECLINED', reason = :reason, closed_at = now()
                where id = :id and scout_id = :scout and status = 'OPEN'
                """, new MapSqlParameterSource().addValue("id", id).addValue("scout", scout).addValue("reason", trimToNull(reason))) > 0;
    }

    /** An answered request is part of the player's history and stays. */
    public boolean delete(long id, UUID requester) {
        return jdbc.update("delete from observation_requests where id = :id and requester_id = :requester and status <> 'DONE'",
                Map.of("id", id, "requester", requester)) > 0;
    }

    /**
     * Closes the request this observation answers, if there is one. A note taken before the request and sent
     * later does not count; ten minutes are left for a phone whose clock is late.
     */
    public boolean answer(UUID scout, long playerId, long observationId, OffsetDateTime seenAt) {
        return jdbc.update("""
                update observation_requests set status = 'DONE', observation_id = :observation, closed_at = now()
                where scout_id = :scout and player_id = :player and status = 'OPEN'
                  and created_at <= cast(:seenAt as timestamptz) + interval '10 minutes'
                """, new MapSqlParameterSource().addValue("scout", scout).addValue("player", playerId)
                .addValue("observation", observationId).addValue("seenAt", seenAt)) > 0;
    }

    private static ObservationRequest toDto(ResultSet rs) throws SQLException {
        long observation = rs.getLong("observation_id");
        Long observationId = rs.wasNull() ? null : observation;
        String verdict = rs.getString("verdict");
        return new ObservationRequest(rs.getLong("id"), rs.getLong("player_id"), rs.getString("player_name"),
                rs.getString("player_role"), rs.getString("club"), rs.getString("match_label"),
                rs.getObject("due_on", LocalDate.class), rs.getString("question"), RequestStatus.valueOf(rs.getString("status")),
                rs.getString("reason"), observationId, verdict == null ? null : Verdict.valueOf(verdict), rs.getString("note"),
                rs.getString("requester"), rs.getString("scout"), rs.getBoolean("received"),
                rs.getObject("created_at", OffsetDateTime.class), rs.getObject("closed_at", OffsetDateTime.class));
    }

    private static String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
