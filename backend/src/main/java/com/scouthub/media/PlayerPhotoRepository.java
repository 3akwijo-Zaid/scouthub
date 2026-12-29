package com.scouthub.media;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** Table {@code player_photos}. */
@Repository
public class PlayerPhotoRepository {

    private final JdbcTemplate jdbc;

    public PlayerPhotoRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Players never looked up, then those last checked more than 30 days ago; most valuable first. */
    public List<Long> playersToCheck(int limit) {
        return jdbc.query("""
                select p.id from players p
                left join player_photos f on f.player_id = p.id
                where f.player_id is null or f.checked_at < now() - interval '30 days'
                order by (f.player_id is null) desc, p.market_value_eur desc nulls last, p.id
                limit ?
                """, (rs, i) -> rs.getLong(1), limit);
    }

    /** Records the result for every checked player, including "no photo". */
    public void save(Collection<Long> checked, Map<Long, String> photos) {
        List<Object[]> rows = checked.stream().map(id -> new Object[]{id, photos.get(id)}).toList();
        jdbc.batchUpdate("""
                insert into player_photos (player_id, file_name) values (?, ?)
                on conflict (player_id) do update set file_name = excluded.file_name, checked_at = now()
                """, rows);
    }

    public Optional<String> findFile(long playerId) {
        return jdbc.query("select file_name from player_photos where player_id = ? and file_name is not null",
                (rs, i) -> rs.getString(1), playerId).stream().findFirst();
    }

    public Optional<Long> findClubId(long playerId) {
        return jdbc.query("select club_id from players where id = ? and club_id is not null",
                (rs, i) -> rs.getLong(1), playerId).stream().findFirst();
    }
}
