package com.scouthub.matches;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.scouthub.dashboards.DashboardNotFoundException;
import com.scouthub.dashboards.DashboardQueryException;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.time.Duration;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

/** Compositions et stats d'un match (worldcup26.ir), mises en cache. */
@Service
public class LineupService {

    private static final Map<String, String> LEAGUES = Map.of(
            "GB1", "eng.1", "ES1", "esp.1", "IT1", "ita.1", "L1", "ger.1", "FR1", "fra.1");
    private static final java.util.Set<String> STOP = java.util.Set.of("fc", "cf", "sc", "ac", "ss", "rc", "us", "afc", "ssc", "sv");
    private static final java.util.Map<String, String> STAT_LABELS = java.util.Map.ofEntries(
            java.util.Map.entry("appearances", "Apparitions"),
            java.util.Map.entry("foulscommitted", "Fautes commises"),
            java.util.Map.entry("fouls", "Fautes"),
            java.util.Map.entry("woncorners", "Corners obtenus"),
            java.util.Map.entry("corners", "Corners"),
            java.util.Map.entry("goalassists", "Passes décisives"),
            java.util.Map.entry("assists", "Passes décisives"),
            java.util.Map.entry("possessionpct", "Possession"),
            java.util.Map.entry("possession", "Possession"),
            java.util.Map.entry("shotassists", "Passes clés"),
            java.util.Map.entry("shotsontarget", "Tirs cadrés"),
            java.util.Map.entry("totalshots", "Tirs"),
            java.util.Map.entry("shots", "Tirs"),
            java.util.Map.entry("shotsblocked", "Tirs contrés"),
            java.util.Map.entry("totalgoals", "Buts"),
            java.util.Map.entry("goals", "Buts"),
            java.util.Map.entry("saves", "Arrêts"),
            java.util.Map.entry("yellowcards", "Cartons jaunes"),
            java.util.Map.entry("redcards", "Cartons rouges"),
            java.util.Map.entry("offsides", "Hors-jeu"),
            java.util.Map.entry("wontackles", "Tacles réussis"),
            java.util.Map.entry("tackles", "Tacles"),
            java.util.Map.entry("interceptions", "Interceptions"),
            java.util.Map.entry("accuratepasses", "Passes réussies"),
            java.util.Map.entry("totalpasses", "Passes"),
            java.util.Map.entry("passes", "Passes"),
            java.util.Map.entry("passpct", "Précision des passes"),
            java.util.Map.entry("passaccuracy", "Précision des passes"),
            java.util.Map.entry("crosses", "Centres"),
            java.util.Map.entry("duelswon", "Duels gagnés"),
            java.util.Map.entry("duels", "Duels"),
            java.util.Map.entry("aerialduelswon", "Duels aériens gagnés"),
            java.util.Map.entry("bigchancescreated", "Grosses occasions créées"),
            java.util.Map.entry("bigchancesmissed", "Grosses occasions manquées"),
            java.util.Map.entry("blocks", "Contres défensifs"),
            java.util.Map.entry("clearances", "Dégagements"),
            java.util.Map.entry("recoveries", "Ballons récupérés"),
            java.util.Map.entry("dribbleswon", "Dribbles réussis"));

    private final NamedParameterJdbcTemplate jdbc;
    private final ObjectMapper json;
    private final HttpClient http;

    public LineupService(NamedParameterJdbcTemplate jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
        this.http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    }

    public JsonNode lineups(long matchId) {
        Optional<String> cached = jdbc.query("select payload::text from match_lineups where match_id = :id",
                Map.of("id", matchId), (rs, i) -> rs.getString(1)).stream().findFirst();
        if (cached.isPresent()) {
            JsonNode node = read(cached.get());
            if (node.isObject() && node.has("lineups")) {
                normalizeStats(node);
                return node;
            }
            // legacy cached array
            ObjectNode wrapped = json.createObjectNode();
            wrapped.set("lineups", node);
            normalizeStats(wrapped);
            return wrapped;
        }

        MatchRow match = jdbc.query("""
                select m.id, m.league, m.day::text as day, m.home_club_id, m.away_club_id, h.name as home, v.name as away
                from matches m
                join clubs h on h.id = m.home_club_id
                join clubs v on v.id = m.away_club_id
                where m.id = :id
                """, Map.of("id", matchId), (rs, i) -> new MatchRow(rs.getLong("id"), rs.getString("league"),
                rs.getString("day"), rs.getLong("home_club_id"), rs.getLong("away_club_id"), rs.getString("home"), rs.getString("away")))
                .stream().findFirst().orElseThrow(() -> new DashboardNotFoundException("Match " + matchId + " introuvable."));

        String slug = LEAGUES.get(match.league());
        if (slug == null) throw new DashboardQueryException("Championnat non pris en charge pour les compositions.");

        String eventId = findEvent(slug, match.day(), match.home(), match.away());
        JsonNode summary = get("/get/soccer/" + enc(slug) + "/summary?event=" + enc(eventId));
        JsonNode plays = get("/get/soccer/" + enc(slug) + "/events/" + enc(eventId) + "/plays?important=true&limit=300");

        ObjectNode out = json.createObjectNode();
        out.put("source", "worldcup26");
        ArrayNode lineups = toLineups(summary.path("rosters"));
        enrichWithInternalIds(lineups, match);
        out.set("lineups", lineups);
        out.set("stats", toStats(summary.path("boxscore").path("teams")));
        out.set("events", toPlayEvents(plays.path("items"), summary.path("keyEvents"), summary.path("rosters"), match));
        JsonNode venue = summary.path("gameInfo").path("venue");
        if (venue.isObject() && !venue.path("fullName").asText("").isBlank()) {
            ObjectNode v = out.putObject("venue");
            v.put("name", venue.path("fullName").asText());
            v.put("city", venue.path("address").path("city").asText(""));
        }
        JsonNode att = summary.path("gameInfo").path("attendance");
        if (att.isNumber() && att.asInt() > 0) out.put("attendance", att.asInt());

        jdbc.update("""
                insert into match_lineups (match_id, payload) values (:id, cast(:payload as jsonb))
                on conflict (match_id) do update set payload = excluded.payload, fetched_at = now()
                """, new MapSqlParameterSource().addValue("id", matchId).addValue("payload", out.toString()));
        return out;
    }

    private String findEvent(String slug, String day, String home, String away) {
        String ymd = day.replace("-", "");
        JsonNode fixtures = get("/get/soccer/" + enc(slug) + "/fixtures?from=" + ymd + "&to=" + ymd + "&limit=200");
        for (JsonNode event : fixtures.path("events")) {
            String h = "", a = "";
            for (JsonNode c : event.path("competitions").path(0).path("competitors")) {
                String name = c.path("team").path("displayName").asText(c.path("team").path("name").asText());
                if ("home".equals(c.path("homeAway").asText())) h = name; else a = name;
            }
            if (sameTeam(h, home) && sameTeam(a, away)) return event.path("id").asText();
        }
        throw new DashboardNotFoundException("Match introuvable sur worldcup26.ir pour " + home + " - " + away + ".");
    }

    public JsonNode latestForClub(long clubId) {
        Long matchId = jdbc.query("""
                select m.id
                from matches m
                where (m.home_club_id = :id or m.away_club_id = :id)
                  and m.home_goals is not null
                order by m.day desc, m.id desc
                limit 1
                """, Map.of("id", clubId), rs -> rs.next() ? rs.getLong("id") : null);
        if (matchId == null) throw new DashboardNotFoundException("Aucun match terminé pour ce club.");
        JsonNode payload = lineups(matchId);
        if (payload instanceof ObjectNode o) {
            o.put("matchId", matchId);
            o.put("clubId", clubId);
        }
        return payload;
    }

    private ArrayNode toLineups(JsonNode rosters) {
        ArrayNode out = json.createArrayNode();
        if (!rosters.isArray()) return out;
        for (JsonNode roster : rosters) {
            ArrayNode players = roster.has("roster") ? (ArrayNode) roster.path("roster") : null;
            if (players == null || players.isEmpty()) continue;
            ObjectNode team = out.addObject();
            team.set("team", json.createObjectNode().put("name", roster.path("team").path("displayName").asText(roster.path("team").path("name").asText())));
            if (!roster.path("formation").isMissingNode() && !roster.path("formation").isNull()) team.put("formation", roster.path("formation").asText());
            team.put("homeAway", roster.path("homeAway").asText(""));
            ArrayNode startXI = team.putArray("startXI");
            ArrayNode subs = team.putArray("substitutes");
            for (JsonNode p : players) {
                boolean starter = p.path("starter").asBoolean(false);
                ObjectNode slot = (starter ? startXI : subs).addObject();
                ObjectNode player = slot.putObject("player");
                player.put("name", p.path("athlete").path("displayName").asText(p.path("athlete").path("shortName").asText()));
                String jersey = p.path("jersey").asText("");
                if (!jersey.isBlank()) player.put("number", parseInt(jersey));
                String pos = p.path("position").path("abbreviation").asText(p.path("position").path("name").asText(""));
                if (!pos.isBlank()) player.put("pos", pos);
            }
        }
        return out;
    }

    private ArrayNode toPlayEvents(JsonNode items, JsonNode keyEvents, JsonNode rosters, MatchRow match) {
        ArrayNode out = json.createArrayNode();
        java.util.Map<String, String> sideByTeam = new java.util.HashMap<>();
        if (rosters.isArray()) {
            for (JsonNode r : rosters) sideByTeam.put(r.path("team").path("id").asText(), r.path("homeAway").asText());
        }
        var rows = jdbc.query("""
                select p.id, p.name, pm.club_id
                from player_matches pm
                join players p on p.id = pm.player_id
                where pm.match_id = :id
                union
                select p.id, p.name, p.club_id
                from players p
                where p.club_id in (:home, :away)
                """, Map.of("id", match.id(), "home", match.homeClubId(), "away", match.awayClubId()), (rs, i) -> new Object[] { rs.getLong("id"), rs.getString("name"), rs.getLong("club_id") });

        // index play texts by clock+type (list, because multiple subs can share clock+type)
        java.util.Map<String, java.util.List<JsonNode>> playsByKey = new java.util.HashMap<>();
        if (items.isArray()) {
            for (JsonNode p : items) {
                String k = p.path("clock").path("displayValue").asText("") + "|" + p.path("type").path("text").asText("");
                playsByKey.computeIfAbsent(k, x -> new java.util.ArrayList<>()).add(p);
            }
        }

        // Merge: keyEvents (goals/cards) + substitution plays (keyEvents often omit subs)
        java.util.List<JsonNode> merged = new java.util.ArrayList<>();
        java.util.Set<String> seen = new java.util.HashSet<>();
        if (keyEvents != null && keyEvents.isArray()) {
            for (JsonNode e : keyEvents) {
                String kind = e.path("type").path("text").asText("");
                String clock = e.path("clock").path("displayValue").asText("");
                String who = e.path("athletesInvolved").isArray() && e.path("athletesInvolved").size() > 0 ? e.path("athletesInvolved").get(0).path("displayName").asText("") : "";
                merged.add(e);
                seen.add(clock + "|" + kind.toLowerCase() + "|" + norm(who));
            }
        }
        if (items != null && items.isArray()) {
            for (JsonNode p : items) {
                boolean sub = p.path("substitution").asBoolean(false) || "Substitution".equalsIgnoreCase(p.path("type").path("text").asText(""));
                if (!sub) continue;
                String clock = p.path("clock").path("displayValue").asText("");
                String text = p.path("text").asText("");
                // normalize key from text to catch duplicates across sources
                String key = clock + "|sub|" + norm(text);
                if (seen.add(key)) merged.add(p);
            }
        }
        if (merged.isEmpty() && items != null && items.isArray()) for (JsonNode e : items) merged.add(e);

        // final dedupe (handles keyEvents-vs-plays mismatches)
        java.util.List<JsonNode> deduped = new java.util.ArrayList<>();
        java.util.Set<String> seen2 = new java.util.HashSet<>();
        for (JsonNode e : merged) {
            String clock = e.path("clock").path("displayValue").asText("");
            String kind = e.path("type").path("text").asText("").toLowerCase();
            String text = e.path("text").asText("");
            String who = e.path("athletesInvolved").isArray() && e.path("athletesInvolved").size() > 0 ? e.path("athletesInvolved").get(0).path("displayName").asText("") : "";
            String k;
            boolean isSub = kind.contains("substitution") || e.path("substitution").asBoolean(false);
            if (isSub) {
                String tail = text;
                int dot = tail.lastIndexOf(". ");
                if (dot >= 0) tail = tail.substring(dot + 2);
                java.util.regex.Matcher m = java.util.regex.Pattern.compile("(.+?)\\s+(?:replaces|remplace)\\s+(.+?)\\.?$", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(tail.trim());
                if (m.find()) {
                    k = clock + "|sub|" + norm(m.group(1)) + "|" + norm(m.group(2));
                } else {
                    String inName = who;
                    JsonNode parts = e.path("participants");
                    if (parts.isArray() && parts.size() > 0) inName = parts.get(0).path("athlete").path("displayName").asText(inName);
                    k = clock + "|sub|" + norm(inName.isBlank() ? text : inName);
                }
            } else {
                k = clock + "|" + kind + "|" + (text.isBlank() ? norm(who) : norm(text));
            }
            if (seen2.add(k)) deduped.add(e);
        }
        merged = deduped;
        merged.sort((a,b) -> Integer.compare(a.path("clock").path("value").asInt(0), b.path("clock").path("value").asInt(0)));

        for (JsonNode e : merged) {
            ObjectNode row = out.addObject();
            String clock = e.path("clock").path("displayValue").asText("");
            String kind = e.path("type").path("text").asText("");
            row.put("clock", clock);
            row.put("kind", kind);

            String side = e.path("team").path("side").asText("");
            if (side.isBlank() || "unknown".equals(side)) side = sideByTeam.getOrDefault(e.path("team").path("id").asText(e.path("team").path("source_id").asText()), "");
            row.put("side", side);
            long clubId = "home".equals(side) ? match.homeClubId() : "away".equals(side) ? match.awayClubId() : 0;

            String text = e.path("text").asText("");
            if (text.isBlank()) {
                java.util.List<JsonNode> candidates = playsByKey.getOrDefault(clock + "|" + kind, java.util.List.of());
                if (candidates.size() == 1) text = candidates.get(0).path("text").asText("");
                else if (!candidates.isEmpty()) {
                    // try to match by player name
                    String whoName = e.path("athletesInvolved").isArray() && e.path("athletesInvolved").size() > 0 ? e.path("athletesInvolved").get(0).path("displayName").asText("") : "";
                    String found = "";
                    for (JsonNode c : candidates) {
                        String ct = c.path("text").asText("");
                        if (!whoName.isBlank() && ct.toLowerCase().contains(whoName.toLowerCase())) { found = ct; break; }
                    }
                    text = found.isBlank() ? candidates.get(0).path("text").asText("") : found;
                }
            }
            row.put("text", text);
            row.put("scoringPlay", e.path("scoringPlay").asBoolean(false));
            row.put("yellowCard", e.path("yellowCard").asBoolean(false));
            row.put("redCard", e.path("redCard").asBoolean(false));
            row.put("ownGoal", e.path("ownGoal").asBoolean(false));
            boolean sub = e.path("substitution").asBoolean(false) || "Substitution".equalsIgnoreCase(kind);
            row.put("substitution", sub);

            JsonNode parts = e.path("participants");
            JsonNode involved = e.path("athletesInvolved");
            if (sub) {
                JsonNode subParts = (parts.isArray() && !parts.isEmpty()) ? parts : involved;
                String inName = "", outName = "";
                if (subParts.isArray() && subParts.size() > 0) inName = subParts.get(0).path("athlete").path("displayName").asText(subParts.get(0).path("displayName").asText(""));
                if (subParts.isArray() && subParts.size() > 1) outName = subParts.get(1).path("athlete").path("displayName").asText(subParts.get(1).path("displayName").asText(""));
                if ((inName.isBlank() || outName.isBlank()) && text != null && !text.isBlank()) {
                    String t = text;
                    int dot = t.lastIndexOf(". ");
                    String tail = dot >= 0 ? t.substring(dot + 2) : t;
                    java.util.regex.Matcher m = java.util.regex.Pattern.compile("(.+?)\\s+(?:replaces|remplace)\\s+(.+?)\\.?$", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(tail.trim());
                    if (m.find()) { if (inName.isBlank()) inName = m.group(1).trim(); if (outName.isBlank()) outName = m.group(2).trim(); }
                }
                if (!inName.isBlank()) { inName = cleanSubName(inName); row.put("playerIn", inName); Long pid = findPlayerId(rows, inName, clubId); if (pid != null) row.put("playerInId", pid); }
                if (!outName.isBlank()) { outName = cleanSubName(outName); row.put("playerOut", outName); Long pid = findPlayerId(rows, outName, clubId); if (pid != null) row.put("playerOutId", pid); }
            } else {
                JsonNode who = (involved.isArray() && !involved.isEmpty()) ? involved : parts;
                if (who.isArray() && !who.isEmpty()) {
                    JsonNode first = who.get(0);
                    String name = first.path("athlete").path("displayName").asText(first.path("displayName").asText(""));
                    if (!name.isBlank()) {
                        row.put("player", name);
                        Long pid = findPlayerId(rows, name, clubId); if (pid != null) row.put("playerId", pid);
                    }
                }
            }
            JsonNode scoreSource = e.has("homeScore") ? e : null;
            if (scoreSource == null) {
                java.util.List<JsonNode> candidates = playsByKey.getOrDefault(clock + "|" + kind, java.util.List.of());
                for (JsonNode c : candidates) { if (c.has("homeScore")) { scoreSource = c; break; } }
            }
            if (scoreSource != null && scoreSource.has("homeScore") && scoreSource.has("awayScore")) {
                row.put("homeScore", scoreSource.path("homeScore").asInt());
                row.put("awayScore", scoreSource.path("awayScore").asInt());
            }
        }
        return out;
    }

    private void enrichWithInternalIds(ArrayNode lineups, MatchRow match) {
        var rows = jdbc.query("""
                select p.id, p.name, pm.club_id
                from player_matches pm
                join players p on p.id = pm.player_id
                where pm.match_id = :id
                union
                select p.id, p.name, p.club_id
                from players p
                where p.club_id in (:home, :away)
                """, Map.of("id", match.id(), "home", match.homeClubId(), "away", match.awayClubId()), (rs, i) -> new Object[] { rs.getLong("id"), rs.getString("name"), rs.getLong("club_id") });
        for (JsonNode teamNode : lineups) {
            String side = teamNode.path("homeAway").asText("");
            long clubId = "home".equals(side) ? match.homeClubId() : "away".equals(side) ? match.awayClubId() : 0;
            for (String group : java.util.List.of("startXI", "substitutes")) {
                for (JsonNode slot : teamNode.path(group)) {
                    ObjectNode player = (ObjectNode) slot.path("player");
                    String name = player.path("name").asText("");
                    Long found = findPlayerId(rows, name, clubId);
                    if (found != null) player.put("internalId", found);
                }
            }
        }
    }

    private Long findPlayerId(java.util.List<Object[]> rows, String name, long clubId) {
        String n = norm(name);
        String last = lastToken(n);
        for (Object[] r : rows) {
            long cid = ((Number) r[2]).longValue();
            if (clubId != 0 && cid != clubId) continue;
            String rn = norm((String) r[1]);
            if (rn.equals(n) || rn.contains(n) || n.contains(rn) || tokens(rn).equals(tokens(n))) return ((Number) r[0]).longValue();
        }
        if (last.length() > 2) {
            for (Object[] r : rows) {
                long cid = ((Number) r[2]).longValue();
                if (clubId != 0 && cid != clubId) continue;
                String rn = norm((String) r[1]);
                if (lastToken(rn).equals(last)) return ((Number) r[0]).longValue();
            }
        }
        for (Object[] r : rows) {
            String rn = norm((String) r[1]);
            if (rn.equals(n) || tokens(rn).equals(tokens(n))) return ((Number) r[0]).longValue();
        }
        return null;
    }

    private String lastToken(String s) {
        String[] parts = s.split(" ");
        return parts.length == 0 ? "" : parts[parts.length - 1];
    }

    private String cleanSubName(String name) {
        if (name == null) return "";
        // remove trailing reasons like "because of an injury"
        String n = name.replaceAll("(?i)\\s+because of.*$", "").trim();
        n = n.replaceAll("(?i)\\s+due to.*$", "").trim();
        return n;
    }

    private ArrayNode toStats(JsonNode teams) {
        ArrayNode out = json.createArrayNode();
        if (!teams.isArray()) return out;
        // Collect stat names from first team, then pair home/away values.
        Map<String, String[]> map = new java.util.LinkedHashMap<>();
        for (JsonNode t : teams) {
            String side = t.path("homeAway").asText();
            for (JsonNode s : t.path("statistics")) {
                String name = s.path("name").asText();
                if (name.isBlank() || "appearances".equals(name)) continue;
                String[] pair = map.computeIfAbsent(name, k -> new String[] {"0", "0", s.path("abbreviation").asText(name), s.path("displayName").asText(name)});
                int idx = "home".equals(side) ? 0 : 1;
                pair[idx] = s.path("displayValue").asText(s.path("value").asText("0"));
            }
        }
        for (var e : map.entrySet()) {
            ObjectNode row = out.addObject();
            row.put("name", statLabel(e.getKey(), e.getValue()[3]));
            row.put("key", e.getKey());
            row.put("home", e.getValue()[0]);
            row.put("away", e.getValue()[1]);
        }
        return out;
    }

    /** Turns the raw provider keys (possessionPct, foulsCommitted…) into the labels the site shows. */
    private void normalizeStats(JsonNode payload) {
        JsonNode stats = payload.path("stats");
        if (!stats.isArray()) return;
        for (JsonNode row : stats) {
            if (row instanceof ObjectNode o) {
                String key = o.path("key").asText(o.path("name").asText(""));
                String name = o.path("name").asText("");
                o.put("name", statLabel(key, name));
            }
        }
    }

    private String statLabel(String key, String name) {
        String label = STAT_LABELS.get(statKey(key));
        if (label == null) label = STAT_LABELS.get(statKey(name));
        if (label != null) return label;
        String source = name == null || name.isBlank() || name.equals(key) ? key : name;
        if (source == null || source.isBlank()) return "Statistique";
        String spaced = source.replaceAll("([a-z0-9])([A-Z])", "$1 $2").replaceAll("[_-]+", " ").trim();
        if (spaced.isEmpty()) return source;
        return spaced.substring(0, 1).toUpperCase(Locale.ROOT) + spaced.substring(1);
    }

    private String statKey(String value) {
        return value == null ? "" : value.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "");
    }

    private int parseInt(String s) { try { return Integer.parseInt(s.trim()); } catch (Exception e) { return 0; } }

    private boolean sameTeam(String api, String ours) {
        String a = norm(api), b = norm(ours);
        return a.equals(b) || a.contains(b) || b.contains(a) || tokens(a).equals(tokens(b));
    }

    private String tokens(String s) {
        return String.join(" ", java.util.Arrays.stream(s.split(" "))
                .filter(t -> t.length() > 2 && !STOP.contains(t)).sorted().toList());
    }

    private String norm(String s) {
        String n = Normalizer.normalize(s == null ? "" : s, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        return n.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9 ]", " ").replaceAll("\\s+", " ").trim();
    }

    private JsonNode get(String path) {
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create("https://worldcup26.ir" + path))
                    .timeout(Duration.ofSeconds(20))
                    .header("Accept", "application/json")
                    .GET().build();
            HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() >= 400) throw new DashboardQueryException("worldcup26.ir a répondu " + res.statusCode() + ".");
            return json.readTree(res.body());
        } catch (DashboardQueryException | DashboardNotFoundException e) { throw e; }
        catch (Exception e) { throw new DashboardQueryException("Impossible de récupérer les compositions."); }
    }

    private JsonNode read(String raw) {
        try { return json.readTree(raw); } catch (Exception e) { throw new DashboardQueryException("Composition invalide en cache."); }
    }

    private String enc(String v) { return URLEncoder.encode(v, StandardCharsets.UTF_8); }

    private record MatchRow(long id, String league, String day, long homeClubId, long awayClubId, String home, String away) {}
}
