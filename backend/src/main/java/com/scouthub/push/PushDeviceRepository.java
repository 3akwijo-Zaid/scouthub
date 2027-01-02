package com.scouthub.push;

import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** FCM registration tokens of the mobile app, one row per device. */
@Repository
public class PushDeviceRepository {

    private final NamedParameterJdbcTemplate jdbc;

    public PushDeviceRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** A token belongs to the last user who signed in on that device. */
    public void upsert(UUID userId, String token, String platform) {
        jdbc.update("""
                insert into push_devices (user_id, token, platform)
                values (:userId, :token, :platform)
                on conflict (token) do update
                   set user_id = excluded.user_id,
                       platform = excluded.platform,
                       updated_at = now()
                """, new MapSqlParameterSource()
                .addValue("userId", userId).addValue("token", token).addValue("platform", platform));
    }

    public boolean delete(UUID userId, String token) {
        return jdbc.update("delete from push_devices where user_id = :userId and token = :token",
                new MapSqlParameterSource().addValue("userId", userId).addValue("token", token)) > 0;
    }

    /** Called when FCM says the token is no longer valid. */
    public void deleteToken(String token) {
        jdbc.update("delete from push_devices where token = :token", Map.of("token", token));
    }

    public List<String> tokens(UUID userId) {
        return jdbc.queryForList("select token from push_devices where user_id = :userId order by created_at",
                Map.of("userId", userId), String.class);
    }
}
