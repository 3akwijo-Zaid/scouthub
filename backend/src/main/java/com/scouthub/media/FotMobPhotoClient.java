package com.scouthub.media;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Resolves our players to FotMob player ids so the media route can redirect to their formal
 * headshot on FotMob's image CDN. FotMob ids differ from our Transfermarkt ids, so players are
 * matched by name through FotMob's public search endpoint; when several players share a name, the
 * option from the same club wins.
 */
@Component
public class FotMobPhotoClient {

    private static final Set<String> GENERIC_CLUB_WORDS = Set.of(
            "football", "club", "sporting", "sport", "calcio", "soccer", "team", "the");

    private record Candidate(long id, String name, String team, double score, int order) {
    }

    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    private final ObjectMapper mapper;
    private final URI searchEndpoint;
    private final String userAgent;

    public FotMobPhotoClient(ObjectMapper mapper,
                             @Value("${scouthub.media.fotmob-search-url:https://apigw.fotmob.com/searchapi/suggest}") String endpoint,
                             @Value("${scouthub.media.user-agent:ScoutHub/1.0 (https://github.com/3akwijo-Zaid/scouthub)}") String userAgent) {
        this.mapper = mapper;
        this.searchEndpoint = URI.create(endpoint);
        this.userAgent = userAgent;
    }

    /** FotMob player id per player id; players without a confident match are absent from the map. */
    public Map<Long, Long> findPhotos(List<PlayerPhotoRepository.PlayerRef> players)
            throws IOException, InterruptedException {
        Map<Long, Long> photos = new HashMap<>();
        for (PlayerPhotoRepository.PlayerRef player : players) {
            Long fotmobId = findPhoto(player);
            if (fotmobId != null) {
                photos.put(player.id(), fotmobId);
            }
        }
        return photos;
    }

    Long findPhoto(PlayerPhotoRepository.PlayerRef player) throws IOException, InterruptedException {
        Long found = bestMatch(search(player.name()), player.name(), player.club());
        if (found != null) {
            return found;
        }
        // FotMob often stores the full civil name while our data has a short/nickname form
        // ("Dani Vivian" → "Daniel Vivian", "Victor Boniface" → "Victor Okoh Boniface").
        // Try the surname alone before giving up, so those players still get a headshot.
        List<String> tokens = tokens(normalize(player.name()));
        if (tokens.size() > 1) {
            String surname = tokens.getLast();
            Long bySurname = bestMatch(search(surname), player.name(), player.club());
            if (bySurname != null) {
                return bySurname;
            }
            // Some footballers are known by their first name on FotMob: "Gabriel Magalhães" is
            // simply "Gabriel", "Rodrigo Hernández" is "Rodri". Search the given name too and
            // only accept a mononym from the same club.
            String given = tokens.getFirst();
            if (!given.equals(surname)) {
                return bestMatch(search(given), player.name(), player.club());
            }
        }
        return null;
    }

    private JsonNode search(String term) throws IOException, InterruptedException {
        String separator = searchEndpoint.toString().contains("?") ? "&" : "?";
        URI uri = URI.create(searchEndpoint + separator
                + "term=" + URLEncoder.encode(term, StandardCharsets.UTF_8));
        HttpRequest request = HttpRequest.newBuilder(uri)
                .timeout(Duration.ofSeconds(15))
                .header("User-Agent", userAgent)
                .header("Accept", "application/json")
                .GET()
                .build();
        HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (response.statusCode() != 200) {
            throw new IOException("FotMob a répondu " + response.statusCode());
        }
        return mapper.readTree(response.body());
    }

    static Long bestMatch(JsonNode root, String playerName, String club) {
        List<Candidate> candidates = new ArrayList<>();
        int order = 0;
        for (JsonNode section : root.path("squadMemberSuggest")) {
            for (JsonNode option : section.path("options")) {
                JsonNode payload = option.path("payload");
                if (payload.path("isCoach").asBoolean(false)) {
                    continue;
                }
                String idText = payload.path("id").asText("");
                if (!idText.matches("\\d+")) {
                    continue;
                }
                String text = option.path("text").asText("");
                int bar = text.lastIndexOf('|');
                String name = bar >= 0 ? text.substring(0, bar) : text;
                candidates.add(new Candidate(Long.parseLong(idText), name,
                        payload.path("teamName").asText(""), option.path("score").asDouble(0), order++));
            }
        }

        String wanted = normalize(playerName);
        if (wanted.isEmpty()) {
            return null;
        }
        List<Candidate> exact = candidates.stream().filter(c -> normalize(c.name).equals(wanted)).toList();
        if (!exact.isEmpty()) {
            Long pick = choose(exact, club);
            if (pick != null && exact.stream().anyMatch(c -> c.id() == pick && sameClub(c.team, club))) {
                return pick;
            }
            // A same-club candidate with a slightly different name beats a wrong-club exact name.
            Long better = chooseFromAlternatives(candidates, wanted, club);
            if (better != null && candidates.stream().anyMatch(c -> c.id() == better && sameClub(c.team, club))) {
                return better;
            }
            return pick;
        }

        return chooseFromAlternatives(candidates, wanted, club);
    }

    private static Long chooseFromAlternatives(List<Candidate> candidates, String wanted, String club) {
        Long fallback = null;

        // Same tokens in another order: "Hee-chan Hwang" / "Hwang Hee-Chan".
        List<Candidate> permuted = candidates.stream().filter(c -> permutedName(normalize(c.name), wanted)).toList();
        Long pick = pickOrFallback(permuted, club);
        if (isSameClubPick(permuted, pick, club)) return pick;
        if (fallback == null) fallback = pick;

        // Same person with extra civil names or a mononym: "Alisson" / "Alisson Becker",
        // "Bremer" / "Gleison Bremer", "Victor Boniface" / "Victor Okoh Boniface",
        // "Fiete Arp" / "Jann-Fiete Arp".
        List<Candidate> expanded = candidates.stream().filter(c -> expandedName(normalize(c.name), wanted)).toList();
        pick = pickOrFallback(expanded, club);
        if (isSameClubPick(expanded, pick, club)) return pick;
        if (fallback == null) fallback = pick;

        List<Candidate> close = candidates.stream().filter(c -> closeName(normalize(c.name), wanted)).toList();
        pick = pickOrFallback(close, club);
        if (isSameClubPick(close, pick, club)) return pick;
        if (fallback == null) fallback = pick;

        // Nickname or shorter form, used on the surname-only fallback query:
        // "Dani Vivian" / "Daniel Vivian", "Tino Livramento" / "Valentino Livramento",
        // "Joe Willock" / "Joseph Willock" (the club confirms the surname match).
        List<Candidate> nickname = candidates.stream().filter(c -> {
            String candidateName = normalize(c.name);
            return sameSurname(candidateName, wanted)
                    && (compatibleFirstName(candidateName, wanted) || sameClub(c.team, club));
        }).toList();
        pick = pickOrFallback(nickname, club);
        if (isSameClubPick(nickname, pick, club)) return pick;
        if (fallback == null) fallback = pick;

        // Our data has the civil name, FotMob keeps the mononym: "Dakonam Djené" / "Djené".
        List<Candidate> shortened = candidates.stream().filter(c -> {
            String candidateName = normalize(c.name);
            return shortenedName(candidateName, wanted) && sameClub(c.team, club);
        }).toList();
        pick = pickOrFallback(shortened, club);
        if (isSameClubPick(shortened, pick, club)) return pick;
        if (fallback == null) fallback = pick;

        // FotMob uses the first name alone: "Gabriel Magalhães" / "Gabriel", "Rodrigo Hernández" / "Rodri".
        List<Candidate> givenMononym = candidates.stream().filter(c -> {
            String candidateName = normalize(c.name);
            return mononymName(candidateName, wanted) && sameClub(c.team, club);
        }).toList();
        pick = pickOrFallback(givenMononym, club);
        if (isSameClubPick(givenMononym, pick, club)) return pick;
        if (fallback == null) fallback = pick;

        return fallback;
    }

    private static Long pickOrFallback(List<Candidate> matches, String club) {
        return matches.isEmpty() ? null : choose(matches, club);
    }

    private static boolean isSameClubPick(List<Candidate> matches, Long pick, String club) {
        return pick != null && matches.stream().anyMatch(c -> c.id() == pick && sameClub(c.team, club));
    }

    private static boolean permutedName(String candidate, String wanted) {
        List<String> c = new ArrayList<>(tokens(candidate));
        List<String> w = new ArrayList<>(tokens(wanted));
        if (c.size() != w.size() || w.size() < 2) {
            return false;
        }
        Collections.sort(c);
        Collections.sort(w);
        return c.equals(w);
    }

    private static boolean expandedName(String candidate, String wanted) {
        List<String> c = tokens(candidate);
        List<String> w = tokens(wanted);
        if (c.isEmpty() || w.isEmpty()) {
            return false;
        }
        if (w.size() == 1) {
            String token = w.getFirst();
            return token.length() >= 4
                    && (c.getFirst().equals(token) || c.getLast().equals(token));
        }
        if (!c.getFirst().equals(w.getFirst()) && !c.getLast().equals(w.getLast())) {
            return false;
        }
        int index = 0;
        for (String token : c) {
            if (index < w.size() && token.equals(w.get(index))) {
                index++;
            }
        }
        return index == w.size();
    }

    private static boolean mononymName(String candidate, String wanted) {
        List<String> c = tokens(candidate);
        List<String> w = tokens(wanted);
        return c.size() == 1 && w.size() >= 2 && c.getFirst().equals(w.getFirst());
    }

    private static boolean shortenedName(String candidate, String wanted) {
        List<String> c = tokens(candidate);
        List<String> w = tokens(wanted);
        if (c.isEmpty() || c.size() >= w.size() || w.size() < 2 || !c.getLast().equals(w.getLast())) {
            return false;
        }
        int index = 0;
        for (String token : w) {
            if (index < c.size() && token.equals(c.get(index))) {
                index++;
            }
        }
        return index == c.size();
    }

    private static boolean sameSurname(String candidate, String wanted) {
        List<String> c = tokens(candidate);
        List<String> w = tokens(wanted);
        return c.size() >= 2 && w.size() >= 2 && c.getLast().equals(w.getLast());
    }

    private static boolean compatibleFirstName(String candidate, String wanted) {
        List<String> c = tokens(candidate);
        List<String> w = tokens(wanted);
        if (c.isEmpty() || w.isEmpty()) {
            return false;
        }
        String firstName = w.getFirst();
        String candidateFirstName = c.getFirst();
        if (firstName.equals(candidateFirstName)) {
            return true;
        }
        if (firstName.length() < 3 || candidateFirstName.length() < 3) {
            return false;
        }
        return candidateFirstName.startsWith(firstName) || firstName.startsWith(candidateFirstName)
                || candidateFirstName.endsWith(firstName) || firstName.endsWith(candidateFirstName);
    }

    private static List<String> tokens(String normalized) {
        return normalized.isEmpty() ? List.of() : List.of(normalized.split(" "));
    }

    private static Long choose(List<Candidate> matches, String club) {
        List<Candidate> sameClub = matches.stream().filter(c -> sameClub(c.team, club)).toList();
        List<Candidate> pool = sameClub.isEmpty() ? matches : sameClub;
        return pool.stream()
                .max((a, b) -> {
                    int byScore = Double.compare(a.score, b.score);
                    return byScore != 0 ? byScore : Integer.compare(b.order, a.order);
                })
                .map(Candidate::id)
                .orElse(null);
    }

    private static boolean sameClub(String team, String club) {
        String a = normalize(team);
        String b = normalize(club);
        if (a.isEmpty() || b.isEmpty()) {
            return false;
        }
        if (a.equals(b) || a.contains(b) || b.contains(a)) {
            return true;
        }
        List<String> ta = words(a);
        List<String> tb = words(b);
        long shared = ta.stream().filter(tb::contains).distinct().count();
        return shared >= 2;
    }

    private static List<String> words(String normalized) {
        return List.of(normalized.split(" ")).stream()
                .filter(w -> w.length() >= 3 && !GENERIC_CLUB_WORDS.contains(w))
                .toList();
    }

    private static boolean closeName(String candidate, String wanted) {
        if (candidate.equals(wanted)) {
            return true;
        }
        if (Math.min(candidate.length(), wanted.length()) < 6
                || Math.abs(candidate.length() - wanted.length()) > 1) {
            return false;
        }
        return distance(candidate, wanted) <= 1;
    }

    /** Levenshtein distance, only used on short names for one-letter spelling differences. */
    private static int distance(String a, String b) {
        int[] previous = new int[b.length() + 1];
        int[] current = new int[b.length() + 1];
        for (int j = 0; j <= b.length(); j++) {
            previous[j] = j;
        }
        for (int i = 1; i <= a.length(); i++) {
            current[0] = i;
            for (int j = 1; j <= b.length(); j++) {
                int cost = a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1;
                current[j] = Math.min(Math.min(current[j - 1] + 1, previous[j] + 1), previous[j - 1] + cost);
            }
            int[] swap = previous;
            previous = current;
            current = swap;
        }
        return previous[b.length()];
    }

    /** ASCII-folded lower-case name, so "Luka Modrić" and "Luka Modric" compare equal. */
    static String normalize(String value) {
        if (value == null) {
            return "";
        }
        String folded = value
                .replace("ß", "ss").replace("æ", "ae").replace("Æ", "AE")
                .replace("œ", "oe").replace("Œ", "OE")
                .replace("ø", "o").replace("Ø", "O")
                .replace("ł", "l").replace("Ł", "L")
                .replace("đ", "d").replace("Đ", "D")
                .replace("ð", "d").replace("Ð", "D")
                .replace("þ", "th").replace("Þ", "Th")
                .replace("ı", "i").replace("İ", "I");
        String ascii = Normalizer.normalize(folded, Normalizer.Form.NFD).replaceAll("\\p{M}+", "");
        return ascii.toLowerCase(Locale.ROOT)
                .replace("&", " and ")
                .replaceAll("[^a-z0-9]+", " ")
                .trim();
    }
}
