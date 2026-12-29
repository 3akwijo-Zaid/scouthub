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

    /** What we need to resolve a player's headshot on FotMob. */
    public record PlayerRef(long id, String name, String club) {
    }

    private final JdbcTemplate jdbc;

    public PlayerPhotoRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Players never looked up, then those last checked more than 30 days ago; most valuable first. */
    public List<PlayerRef> playersToCheck(int limit) {
        return jdbc.query("""
                select p.id, p.name, c.name as club
                from players p
                left join clubs c on c.id = p.club_id
                left join player_photos f on f.player_id = p.id
                where f.player_id is null or f.checked_at < now() - interval '30 days'
                order by (f.player_id is null) desc, p.market_value_eur desc nulls last, p.id
                limit ?
                """, (rs, i) -> new PlayerRef(rs.getLong("id"), rs.getString("name"), rs.getString("club")), limit);
    }

    /** Records the result for every checked player, including "no photo". */
    public void save(Collection<Long> checked, Map<Long, Long> fotmobIds) {
        List<Object[]> rows = checked.stream().map(id -> new Object[]{id, fotmobIds.get(id)}).toList();
        jdbc.batchUpdate("""
                insert into player_photos (player_id, fotmob_id) values (?, ?)
                on conflict (player_id) do update set fotmob_id = excluded.fotmob_id, checked_at = now()
                """, rows);
    }

    public Optional<Long> findPhotoId(long playerId) {
        return jdbc.query("select fotmob_id from player_photos where player_id = ? and fotmob_id is not null",
                (rs, i) -> rs.getLong(1), playerId).stream().findFirst();
    }

    public Optional<Long> findClubId(long playerId) {
        return jdbc.query("select club_id from players where id = ? and club_id is not null",
                (rs, i) -> rs.getLong(1), playerId).stream().findFirst();
    }
}
