package com.scouthub.observations;

import com.scouthub.observations.dto.ObservationDtos.CreateObservation;
import com.scouthub.observations.dto.ObservationDtos.Observation;
import com.scouthub.observations.dto.ObservationDtos.PlayerMarks;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/** Table {@code observations}. The photo is only read by {@link #photo}. */
@Repository
public class ObservationRepository {

    public record Photo(byte[] bytes, String type) {
    }

    /** Columns and JSON keys, in the order of the shape on the phone. */
    private static final List<String> MARKS = List.of("technique", "vision", "physique", "mental", "speed");

    private static final String SELECT = """
            select o.id, o.client_id, o.player_id, o.player_name, o.match_label, o.seen_at, o.technique, o.vision,
                   o.physique, o.mental, o.speed, o.verdict, o.note, o.zones, o.place, o.latitude, o.longitude,
                   o.photo_type, o.created_at, coalesce(u.full_name, split_part(u.email, '@', 1)) as author,
                   o.author_id = :reader as mine
            from observations o
            join users u on u.id = o.author_id
            """;
    private static final String FILTER = """
            where (cast(:playerId as bigint) is null or o.player_id = :playerId)
              and (not :mine or o.author_id = :reader)
            """;

    private final NamedParameterJdbcTemplate jdbc;

    public ObservationRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<UUID> userId(String email) {
        return jdbc.query("select id from users where lower(email) = lower(:email)", Map.of("email", email),
                (rs, i) -> rs.getObject("id", UUID.class)).stream().findFirst();
    }

    public boolean playerExists(long playerId) {
        return Boolean.TRUE.equals(jdbc.queryForObject("select exists (select 1 from players where id = :id)",
                Map.of("id", playerId), Boolean.class));
    }

    /** False when this phone already sent it. */
    public boolean insert(UUID author, CreateObservation o, Photo photo) {
        return jdbc.update("""
                insert into observations (client_id, author_id, player_id, player_name, match_label, seen_at, technique,
                                          vision, physique, mental, speed, verdict, note, zones, place, latitude,
                                          longitude, photo, photo_type)
                values (:clientId, :author, :playerId, :playerName, :matchLabel, :seenAt, :technique, :vision, :physique,
                        :mental, :speed, :verdict, :note, :zones, :place, :latitude, :longitude, :photo, :photoType)
                on conflict (client_id) do nothing
                """, new MapSqlParameterSource()
                .addValue("clientId", o.clientId()).addValue("author", author).addValue("playerId", o.playerId())
                .addValue("playerName", o.playerName().trim()).addValue("matchLabel", trimToNull(o.matchLabel()))
                .addValue("seenAt", o.seenAt()).addValue("technique", o.technique()).addValue("vision", o.vision())
                .addValue("physique", o.physique()).addValue("mental", o.mental()).addValue("speed", o.speed())
                .addValue("verdict", o.verdict().name()).addValue("note", trimToNull(o.note()))
                .addValue("zones", trimToNull(o.zones())).addValue("place", trimToNull(o.place()))
                .addValue("latitude", o.latitude()).addValue("longitude", o.longitude())
                .addValue("photo", photo == null ? null : photo.bytes(), java.sql.Types.BINARY)
                .addValue("photoType", photo == null ? null : photo.type())) > 0;
    }

    /** By the id the phone chose, only for its author: another account must not read it by guessing. */
    public Optional<Observation> findByClientId(UUID clientId, UUID author) {
        return jdbc.query(SELECT + " where o.client_id = :clientId and o.author_id = :reader",
                Map.of("clientId", clientId, "reader", author), (rs, i) -> toDto(rs)).stream().findFirst();
    }

    public List<Observation> find(UUID reader, Long playerId, boolean mine, int size, long offset) {
        return jdbc.query(SELECT + FILTER + " order by o.seen_at desc, o.id desc limit :size offset :offset",
                filter(reader, playerId, mine).addValue("size", size).addValue("offset", offset), (rs, i) -> toDto(rs));
    }

    public long count(UUID reader, Long playerId, boolean mine) {
        Long n = jdbc.queryForObject("select count(*) from observations o " + FILTER, filter(reader, playerId, mine), Long.class);
        return n == null ? 0 : n;
    }

    /** What the others think of a player, and what the reader does. */
    public PlayerMarks marks(UUID reader, long playerId) {
        String latest = MARKS.stream()
                .map(m -> "(array_agg(%1$s order by seen_at desc, id desc) filter (where %1$s is not null))[1] as %1$s".formatted(m))
                .collect(Collectors.joining(", "));
        String columns = MARKS.stream()
                .map(m -> "avg(%1$s) filter (where author_id <> :reader) as others_%1$s, avg(%1$s) filter (where author_id = :reader) as mine_%1$s".formatted(m))
                .collect(Collectors.joining(", "));
        return jdbc.queryForObject("""
                with votes as (select author_id, %s from observations where player_id = :playerId group by author_id)
                select count(*) filter (where author_id <> :reader and coalesce(%s) is not null) as voters, %s from votes
                """.formatted(latest, String.join(", ", MARKS), columns),
                Map.of("reader", reader, "playerId", playerId),
                (rs, i) -> new PlayerMarks(rs.getLong("voters"), marks(rs, "others_"), marks(rs, "mine_")));
    }

    private static Map<String, Double> marks(ResultSet rs, String side) throws SQLException {
        Map<String, Double> marks = new LinkedHashMap<>();
        for (String m : MARKS) {
            double value = rs.getDouble(side + m);
            if (!rs.wasNull()) {
                marks.put(m, Math.round(value * 10) / 10.0);
            }
        }
        return marks;
    }

    public Optional<Photo> photo(long id) {
        return jdbc.query("select photo, photo_type from observations where id = :id and photo is not null", Map.of("id", id),
                (rs, i) -> new Photo(rs.getBytes("photo"), rs.getString("photo_type"))).stream().findFirst();
    }

    public boolean delete(long id, UUID author) {
        return jdbc.update("delete from observations where id = :id and author_id = :author", Map.of("id", id, "author", author)) > 0;
    }

    private static MapSqlParameterSource filter(UUID reader, Long playerId, boolean mine) {
        return new MapSqlParameterSource().addValue("reader", reader).addValue("playerId", playerId).addValue("mine", mine);
    }

    private static Observation toDto(ResultSet rs) throws SQLException {
        Integer technique = mark(rs, "technique");
        Integer vision = mark(rs, "vision");
        Integer physique = mark(rs, "physique");
        Integer mental = mark(rs, "mental");
        Integer speed = mark(rs, "speed");
        double average = Stream.of(technique, vision, physique, mental, speed).filter(m -> m != null)
                .mapToInt(m -> m).average().orElse(-1);
        long playerId = rs.getLong("player_id");
        boolean unknown = rs.wasNull();
        return new Observation(rs.getLong("id"), rs.getObject("client_id", UUID.class), unknown ? null : playerId,
                rs.getString("player_name"), rs.getString("match_label"), rs.getObject("seen_at", OffsetDateTime.class),
                technique, vision, physique, mental, speed, average < 0 ? null : Math.round(average * 10) / 10.0,
                Verdict.valueOf(rs.getString("verdict")), rs.getString("note"), rs.getString("zones"), rs.getString("place"),
                nullableDouble(rs, "latitude"), nullableDouble(rs, "longitude"), rs.getString("photo_type") != null,
                rs.getString("author"), rs.getBoolean("mine"), rs.getObject("created_at", OffsetDateTime.class));
    }

    private static Integer mark(ResultSet rs, String column) throws SQLException {
        int value = rs.getInt(column);
        return rs.wasNull() ? null : value;
    }

    private static Double nullableDouble(ResultSet rs, String column) throws SQLException {
        double value = rs.getDouble(column);
        return rs.wasNull() ? null : value;
    }

    private static String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
