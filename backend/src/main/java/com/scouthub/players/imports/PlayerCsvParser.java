package com.scouthub.players.imports;

import com.scouthub.datasets.analysis.CsvParser;
import com.scouthub.datasets.analysis.DatasetProfiler;
import com.scouthub.datasets.analysis.ParsedCsv;

import java.io.IOException;
import java.io.Reader;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Parses the canonical players.csv, clubs.csv, and player_fbref_matches.csv exports.
 * Format errors include their CSV line number and are collected before the import is rejected.
 */
final class PlayerCsvParser {

    static final Set<String> REQUIRED_PLAYER_COLUMNS = Set.of(
            "id", "name", "club_id", "league", "minutes");
    static final Set<String> REQUIRED_CLUB_COLUMNS = Set.of("id", "name", "league", "country");
    static final Set<String> REQUIRED_MATCH_COLUMNS = Set.of(
            "player_id", "fbref_row_index", "source_sha256", "fbref_player", "fbref_squad",
            "fbref_birth_year", "match_status", "match_score", "is_goalkeeper", "minutes",
            "goals_p90", "assists_p90", "xg_p90", "prog_passes_p90", "prog_carries_p90",
            "tackles_p90", "interceptions_p90", "dribbles_p90");
    private static final Set<String> MATCH_STATUSES = Set.of("exact", "fuzzy", "nominal", "autre_club");
    private static final Set<String> MISSING = Set.of("", "na", "n/a", "null", "none", "nan", "-", "?");
    private static final int MAX_REPORTED_ERRORS = 20;
    private static final Pattern SHA256 = Pattern.compile("[0-9a-f]{64}");

    record PlayerRow(
            long playerId,
            String fbrefId,
            String name,
            LocalDate birthDate,
            String position,
            String subPosition,
            String foot,
            Integer heightCm,
            String nationality,
            String countryOfBirth,
            Long clubId,
            String league,
            LocalDate contractExpiration,
            Long marketValueEur,
            Integer minutes,
            Double goalsP90,
            Double assistsP90,
            Double xgP90,
            Double progPassesP90,
            Double progCarriesP90,
            Double tacklesP90,
            Double interceptionsP90,
            Double dribblesP90) {
    }

    record ClubRow(long id, String name, String league, String country) {
    }

    record AuditRow(
            long playerId,
            int fbrefRowIndex,
            String sourceSha256,
            String fbrefPlayer,
            String fbrefSquad,
            int fbrefBirthYear,
            String matchStatus,
            Double matchScore,
            boolean isGoalkeeper,
            Integer minutes,
            Double goalsP90,
            Double assistsP90,
            Double xgP90,
            Double progPassesP90,
            Double progCarriesP90,
            Double tacklesP90,
            Double interceptionsP90,
            Double dribblesP90) {
    }

    record ParsedExports(List<PlayerRow> players, List<ClubRow> clubs, List<AuditRow> matches) {
    }

    private PlayerCsvParser() {
    }

    static List<PlayerRow> parsePlayers(Reader reader) {
        ParsedCsv csv = parseCsv(reader, "Fichier players.csv");
        Map<String, Integer> columns = columns(csv);
        requireColumns(columns, REQUIRED_PLAYER_COLUMNS, "Fichier players.csv");

        List<PlayerRow> players = new ArrayList<>(csv.rows().size());
        Set<Long> seenPlayerIds = new HashSet<>();
        ErrorCollector errors = new ErrorCollector();
        for (int i = 0; i < csv.rows().size(); i++) {
            try {
                PlayerRow player = parsePlayer(csv.rows().get(i), columns);
                if (player.playerId() <= 0) {
                    throw new IllegalArgumentException("id doit être strictement positif.");
                }
                if (!seenPlayerIds.add(player.playerId())) {
                    throw new IllegalArgumentException("id en double : " + player.playerId() + ".");
                }
                if (player.clubId() <= 0) {
                    throw new IllegalArgumentException("club_id doit être strictement positif.");
                }
                players.add(player);
            } catch (IllegalArgumentException e) {
                errors.add("ligne " + (i + 2) + " : " + e.getMessage());
            }
        }
        errors.throwIfAny("Fichier players.csv invalide");
        return List.copyOf(players);
    }

    static List<ClubRow> parseClubs(Reader reader) {
        ParsedCsv csv = parseCsv(reader, "Fichier clubs.csv");
        Map<String, Integer> columns = columns(csv);
        requireColumns(columns, REQUIRED_CLUB_COLUMNS, "Fichier clubs.csv");

        List<ClubRow> clubs = new ArrayList<>(csv.rows().size());
        Set<Long> seenIds = new HashSet<>();
        ErrorCollector errors = new ErrorCollector();
        for (int i = 0; i < csv.rows().size(); i++) {
            List<String> row = csv.rows().get(i);
            try {
                long id = requiredLong(row, columns, "id", "id");
                if (id <= 0) {
                    throw new IllegalArgumentException("id doit être strictement positif.");
                }
                if (!seenIds.add(id)) {
                    throw new IllegalArgumentException("id de club en double : " + id + ".");
                }
                clubs.add(new ClubRow(
                        id,
                        requiredText(row, columns, "name", 150),
                        requiredText(row, columns, "league", 100),
                        requiredText(row, columns, "country", 100)));
            } catch (IllegalArgumentException e) {
                errors.add("ligne " + (i + 2) + " : " + e.getMessage());
            }
        }
        errors.throwIfAny("Fichier clubs.csv invalide");
        return List.copyOf(clubs);
    }

    static List<AuditRow> parseMatches(Reader reader) {
        ParsedCsv csv = parseCsv(reader, "Fichier player_fbref_matches.csv");
        Map<String, Integer> columns = columns(csv);
        requireColumns(columns, REQUIRED_MATCH_COLUMNS, "Fichier player_fbref_matches.csv");

        List<AuditRow> matches = new ArrayList<>(csv.rows().size());
        Set<Long> seenPlayerIds = new HashSet<>();
        Set<String> seenSourceRows = new HashSet<>();
        ErrorCollector errors = new ErrorCollector();
        for (int i = 0; i < csv.rows().size(); i++) {
            List<String> row = csv.rows().get(i);
            try {
                long playerId = requiredLong(row, columns, "player_id", "player_id");
                int rowIndex = requiredInteger(row, columns, "fbref_row_index", "fbref_row_index");
                String sourceSha = requiredText(row, columns, "source_sha256", 64);
                String status = requiredText(row, columns, "match_status", 20);
                if (playerId <= 0 || rowIndex < 0) {
                    throw new IllegalArgumentException("player_id doit être positif et fbref_row_index non négatif.");
                }
                if (!SHA256.matcher(sourceSha).matches()) {
                    throw new IllegalArgumentException("source_sha256 doit être un SHA-256 hexadécimal.");
                }
                if (!MATCH_STATUSES.contains(status)) {
                    throw new IllegalArgumentException("match_status non pris en charge : « " + status + " ».");
                }
                if (!seenPlayerIds.add(playerId)) {
                    throw new IllegalArgumentException("player_id en double : " + playerId + ".");
                }
                if (!seenSourceRows.add(sourceSha + ":" + rowIndex)) {
                    throw new IllegalArgumentException("ligne source FBref déjà utilisée.");
                }
                matches.add(new AuditRow(
                        playerId,
                        rowIndex,
                        sourceSha,
                        requiredText(row, columns, "fbref_player", 150),
                        requiredText(row, columns, "fbref_squad", 150),
                        requiredInteger(row, columns, "fbref_birth_year", "fbref_birth_year"),
                        status,
                        optionalDouble(row, columns, "match_score", "match_score"),
                        requiredBoolean(row, columns, "is_goalkeeper", "is_goalkeeper"),
                        optionalInteger(row, columns, "minutes", "minutes"),
                        p90(row, columns, "goals_p90"),
                        p90(row, columns, "assists_p90"),
                        p90(row, columns, "xg_p90"),
                        p90(row, columns, "prog_passes_p90"),
                        p90(row, columns, "prog_carries_p90"),
                        p90(row, columns, "tackles_p90"),
                        p90(row, columns, "interceptions_p90"),
                        p90(row, columns, "dribbles_p90")));
            } catch (IllegalArgumentException e) {
                errors.add("ligne " + (i + 2) + " : " + e.getMessage());
            }
        }
        errors.throwIfAny("Fichier player_fbref_matches.csv invalide");
        return List.copyOf(matches);
    }

    static ParsedExports parseExports(Reader playersReader, Reader clubsReader, Reader matchesReader) {
        List<PlayerRow> players = parsePlayers(playersReader);
        List<ClubRow> clubs = parseClubs(clubsReader);
        List<AuditRow> matches = parseMatches(matchesReader);
        validateReferences(players, clubs, matches);
        return new ParsedExports(players, clubs, matches);
    }

    private static void validateReferences(List<PlayerRow> players, List<ClubRow> clubs, List<AuditRow> matches) {
        Set<Long> playerIds = new HashSet<>();
        Map<Long, ClubRow> clubsById = new HashMap<>();
        for (PlayerRow player : players) {
            playerIds.add(player.playerId());
        }
        for (ClubRow club : clubs) {
            clubsById.put(club.id(), club);
        }
        for (PlayerRow player : players) {
            ClubRow club = clubsById.get(player.clubId());
            if (club == null) {
                throw new PlayerImportException("club_id " + player.clubId()
                        + " du joueur " + player.playerId() + " est absent de clubs.csv.");
            }
            if (!club.league().equals(player.league())) {
                throw new PlayerImportException("Ligue incohérente pour le joueur " + player.playerId()
                        + " et le club " + player.clubId() + ".");
            }
        }
        Set<Long> matchedPlayerIds = new HashSet<>();
        for (AuditRow match : matches) {
            matchedPlayerIds.add(match.playerId());
            if (!playerIds.contains(match.playerId())) {
                throw new PlayerImportException("player_id " + match.playerId()
                        + " du fichier d'audit est absent de players.csv.");
            }
        }
        if (!matchedPlayerIds.equals(playerIds)) {
            Set<Long> missing = new HashSet<>(playerIds);
            missing.removeAll(matchedPlayerIds);
            throw new PlayerImportException("Fichier d'audit incomplet : joueurs sans lien FBref : "
                    + missing.stream().limit(10).toList() + ".");
        }
    }

    private static ParsedCsv parseCsv(Reader reader, String label) {
        try {
            return new CsvParser(50_000, 200).parse(reader);
        } catch (IOException e) {
            throw new PlayerImportException(label + " illisible : " + e.getMessage(), e);
        } catch (CsvParser.CsvFormatException e) {
            throw new PlayerImportException(label + " illisible : " + e.getMessage());
        }
    }

    private static Map<String, Integer> columns(ParsedCsv csv) {
        Map<String, Integer> index = new HashMap<>();
        for (int i = 0; i < csv.header().size(); i++) {
            index.putIfAbsent(csv.header().get(i), i);
        }
        return index;
    }

    private static void requireColumns(Map<String, Integer> columns, Set<String> required, String label) {
        List<String> missing = required.stream().filter(c -> !columns.containsKey(c)).sorted().toList();
        if (!missing.isEmpty()) {
            throw new PlayerImportException(label + " : colonnes manquantes : " + String.join(", ", missing) + ".");
        }
    }

    private static PlayerRow parsePlayer(List<String> row, Map<String, Integer> columns) {
        long id = requiredLong(row, columns, "id", "id");
        String name = requiredText(row, columns, "name", 150);
        long clubId = requiredLong(row, columns, "club_id", "club_id");
        Integer minutes = optionalInteger(row, columns, "minutes", "minutes");
        if (minutes != null && minutes < 0) {
            throw new IllegalArgumentException("minutes ne peut pas être négatif.");
        }
        Long marketValue = optionalLong(row, columns, "market_value_eur", "market_value_eur");
        if (marketValue != null && marketValue < 0) {
            throw new IllegalArgumentException("market_value_eur ne peut pas être négatif.");
        }
        Integer heightCm = optionalInteger(row, columns, "height_cm", "height_cm");
        if (heightCm != null && (heightCm <= 0 || heightCm > 300)) {
            throw new IllegalArgumentException("height_cm hors limites : " + heightCm + ".");
        }
        return new PlayerRow(
                id,
                optionalText(row, columns, "fbref_id", 20),
                name,
                optionalDate(row, columns, "birth_date", "birth_date"),
                optionalText(row, columns, "position", 30),
                optionalText(row, columns, "sub_position", 50),
                optionalText(row, columns, "foot", 10),
                heightCm,
                optionalText(row, columns, "nationality", 100),
                optionalText(row, columns, "country_of_birth", 100),
                clubId,
                requiredText(row, columns, "league", 100),
                optionalDate(row, columns, "contract_expiration", "contract_expiration"),
                marketValue,
                minutes,
                p90(row, columns, "goals_p90"),
                p90(row, columns, "assists_p90"),
                p90(row, columns, "xg_p90"),
                p90(row, columns, "prog_passes_p90"),
                p90(row, columns, "prog_carries_p90"),
                p90(row, columns, "tackles_p90"),
                p90(row, columns, "interceptions_p90"),
                p90(row, columns, "dribbles_p90"));
    }

    private static Double p90(List<String> row, Map<String, Integer> columns, String column) {
        Double value = optionalDouble(row, columns, column, column);
        if (value != null && value < 0) {
            throw new IllegalArgumentException(column + " ne peut pas être négatif.");
        }
        return value;
    }

    private static String cell(List<String> row, Map<String, Integer> columns, String column) {
        Integer index = columns.get(column);
        return index == null || index >= row.size() ? "" : row.get(index);
    }

    private static String clean(String raw) {
        if (raw == null) {
            return null;
        }
        String value = raw.trim();
        return MISSING.contains(value.toLowerCase(Locale.ROOT)) ? null : value;
    }

    private static String requiredText(List<String> row, Map<String, Integer> columns, String column, int maxLength) {
        String value = clean(cell(row, columns, column));
        if (value == null) {
            throw new IllegalArgumentException(column + " est obligatoire.");
        }
        return checkLength(value, column, maxLength);
    }

    private static String optionalText(List<String> row, Map<String, Integer> columns, String column, int maxLength) {
        String value = clean(cell(row, columns, column));
        return value == null ? null : checkLength(value, column, maxLength);
    }

    private static String checkLength(String value, String column, int maxLength) {
        if (value.length() > maxLength) {
            throw new IllegalArgumentException(column + " dépasse " + maxLength + " caractères.");
        }
        return value;
    }

    private static Long requiredLong(List<String> row, Map<String, Integer> columns, String column, String label) {
        Long value = optionalLong(row, columns, column, label);
        if (value == null) {
            throw new IllegalArgumentException(label + " est obligatoire.");
        }
        return value;
    }

    private static Long optionalLong(List<String> row, Map<String, Integer> columns, String column, String label) {
        String value = clean(cell(row, columns, column));
        if (value == null) {
            return null;
        }
        try {
            return new BigDecimal(value.replace(',', '.')).longValueExact();
        } catch (NumberFormatException | ArithmeticException e) {
            throw new IllegalArgumentException(label + " doit être un entier : « " + value + " ».");
        }
    }

    private static int requiredInteger(List<String> row, Map<String, Integer> columns, String column, String label) {
        Integer value = optionalInteger(row, columns, column, label);
        if (value == null) {
            throw new IllegalArgumentException(label + " est obligatoire.");
        }
        return value;
    }

    private static Integer optionalInteger(List<String> row, Map<String, Integer> columns, String column, String label) {
        Long value = optionalLong(row, columns, column, label);
        if (value == null) {
            return null;
        }
        if (value < Integer.MIN_VALUE || value > Integer.MAX_VALUE) {
            throw new IllegalArgumentException(label + " hors limites : " + value + ".");
        }
        return value.intValue();
    }

    private static Double optionalDouble(List<String> row, Map<String, Integer> columns, String column, String label) {
        String value = clean(cell(row, columns, column));
        if (value == null) {
            return null;
        }
        try {
            double parsed = Double.parseDouble(value.replace(',', '.'));
            if (!Double.isFinite(parsed)) {
                throw new IllegalArgumentException(label + " n'est pas un nombre fini : « " + value + " ».");
            }
            return parsed;
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException(label + " doit être un nombre : « " + value + " ».");
        }
    }

    private static boolean requiredBoolean(List<String> row, Map<String, Integer> columns, String column, String label) {
        String value = clean(cell(row, columns, column));
        if (value == null) {
            throw new IllegalArgumentException(label + " est obligatoire.");
        }
        Boolean parsed = DatasetProfiler.parseBoolean(value);
        if (parsed == null) {
            throw new IllegalArgumentException(label + " doit être un booléen : « " + value + " ».");
        }
        return parsed;
    }

    private static LocalDate optionalDate(List<String> row, Map<String, Integer> columns, String column, String label) {
        String value = clean(cell(row, columns, column));
        if (value == null) {
            return null;
        }
        LocalDate parsed = DatasetProfiler.parseDate(value);
        if (parsed == null) {
            throw new IllegalArgumentException(label + " est une date invalide : « " + value + " ».");
        }
        return parsed;
    }

    private static final class ErrorCollector {
        private final List<String> messages = new ArrayList<>();
        private int count;

        void add(String message) {
            count++;
            if (messages.size() < MAX_REPORTED_ERRORS) {
                messages.add(message);
            }
        }

        void throwIfAny(String label) {
            if (count == 0) {
                return;
            }
            StringBuilder text = new StringBuilder(label).append(" : ").append(count).append(" erreur(s).");
            for (String message : messages) {
                text.append("\n  - ").append(message);
            }
            if (count > messages.size()) {
                text.append("\n  - … et ").append(count - messages.size()).append(" autre(s).");
            }
            throw new PlayerImportException(text.toString());
        }
    }
}
