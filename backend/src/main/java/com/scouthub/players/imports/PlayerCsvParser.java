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
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Reads Saad's two export files into typed rows.
 * <p>
 * {@code players_clean.csv} has the 25 columns produced by {@code ml/notebooks/01_preparation.ipynb};
 * {@code age} is ignored (the API computes it from {@code birth_date}) and only the columns that
 * map to the {@code players} table are imported. {@code players_audit.csv} is optional and maps
 * to the {@code player_audit} table. All format errors are collected with their line number so
 * one run reports every problem instead of stopping at the first.
 */
final class PlayerCsvParser {

    static final Set<String> REQUIRED_PLAYER_COLUMNS = Set.of(
            "player_id", "name", "club_id", "club", "league", "minutes");
    static final Set<String> REQUIRED_AUDIT_COLUMNS = Set.of("player_id", "match_status");
    private static final Set<String> MISSING = Set.of("", "na", "n/a", "null", "none", "nan", "-", "?");
    private static final int MAX_REPORTED_ERRORS = 20;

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
            String clubName,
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

    record ClubRow(long id, String name, String league) {
    }

    record AuditRow(
            long playerId,
            String matchStatus,
            Double matchScore,
            String fbrefPlayer,
            String fbrefSquad,
            Boolean isGoalkeeper) {
    }

    record ParsedPlayers(List<PlayerRow> players, List<ClubRow> clubs) {
    }

    private PlayerCsvParser() {
    }

    static ParsedPlayers parsePlayers(Reader reader) {
        ParsedCsv csv = parseCsv(reader, "Fichier joueurs");
        Map<String, Integer> columns = columns(csv);
        requireColumns(columns, REQUIRED_PLAYER_COLUMNS, "Fichier joueurs");

        List<PlayerRow> players = new ArrayList<>(csv.rows().size());
        Map<Long, ClubRow> clubs = new LinkedHashMap<>();
        Set<Long> seenPlayerIds = new HashSet<>();
        ErrorCollector errors = new ErrorCollector();

        for (int i = 0; i < csv.rows().size(); i++) {
            List<String> row = csv.rows().get(i);
            int line = i + 2; // header is line 1
            try {
                PlayerRow player = parsePlayer(row, columns);
                if (player.playerId() <= 0) {
                    throw new IllegalArgumentException("player_id doit être strictement positif.");
                }
                if (!seenPlayerIds.add(player.playerId())) {
                    throw new IllegalArgumentException("player_id en double : " + player.playerId() + ".");
                }
                if (player.clubId() != null) {
                    ClubRow existing = clubs.get(player.clubId());
                    if (existing == null) {
                        clubs.put(player.clubId(), new ClubRow(player.clubId(), player.clubName(), player.league()));
                    } else {
                        if (!existing.name().equals(player.clubName())) {
                            throw new IllegalArgumentException("club_id " + player.clubId() + " a deux noms : « "
                                    + existing.name() + " » et « " + player.clubName() + " ».");
                        }
                        if (existing.league() != null && player.league() != null
                                && !existing.league().equalsIgnoreCase(player.league())) {
                            throw new IllegalArgumentException("club_id " + player.clubId() + " a deux ligues : « "
                                    + existing.league() + " » et « " + player.league() + " ».");
                        }
                        if (existing.league() == null && player.league() != null) {
                            clubs.put(player.clubId(), new ClubRow(player.clubId(), existing.name(), player.league()));
                        }
                    }
                }
                players.add(player);
            } catch (IllegalArgumentException e) {
                errors.add("ligne " + line + " : " + e.getMessage());
            }
        }
        errors.throwIfAny("Fichier joueurs invalide");
        return new ParsedPlayers(List.copyOf(players), List.copyOf(clubs.values()));
    }

    static List<AuditRow> parseAudit(Reader reader) {
        ParsedCsv csv = parseCsv(reader, "Fichier audit");
        Map<String, Integer> columns = columns(csv);
        requireColumns(columns, REQUIRED_AUDIT_COLUMNS, "Fichier audit");

        List<AuditRow> rows = new ArrayList<>(csv.rows().size());
        Set<Long> seenIds = new HashSet<>();
        ErrorCollector errors = new ErrorCollector();
        for (int i = 0; i < csv.rows().size(); i++) {
            List<String> row = csv.rows().get(i);
            int line = i + 2;
            try {
                long playerId = requiredLong(row, columns, "player_id", "player_id");
                if (playerId <= 0) {
                    throw new IllegalArgumentException("player_id doit être strictement positif.");
                }
                if (!seenIds.add(playerId)) {
                    throw new IllegalArgumentException("player_id en double : " + playerId + ".");
                }
                String status = requiredText(row, columns, "match_status", 30);
                Double score = optionalDouble(row, columns, "match_score", "match_score");
                String fbrefPlayer = optionalText(row, columns, "Player FBref", 200);
                String fbrefSquad = optionalText(row, columns, "Squad FBref", 200);
                Boolean goalkeeper = optionalBoolean(row, columns, "is_goalkeeper", "is_goalkeeper");
                rows.add(new AuditRow(playerId, status, score, fbrefPlayer, fbrefSquad, goalkeeper));
            } catch (IllegalArgumentException e) {
                errors.add("ligne " + line + " : " + e.getMessage());
            }
        }
        errors.throwIfAny("Fichier audit invalide");
        return List.copyOf(rows);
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
        long playerId = requiredLong(row, columns, "player_id", "player_id");
        String name = requiredText(row, columns, "name", 150);
        Long clubId = optionalLong(row, columns, "club_id", "club_id");
        String clubName = optionalText(row, columns, "club", 150);
        if (clubId != null && clubId <= 0) {
            throw new IllegalArgumentException("club_id doit être strictement positif.");
        }
        if (clubId != null && clubName == null) {
            throw new IllegalArgumentException("club manquant pour club_id " + clubId + ".");
        }
        if (clubId == null && clubName != null) {
            throw new IllegalArgumentException("club_id manquant pour le club « " + clubName + " ».");
        }
        String league = optionalText(row, columns, "league", 100);
        Integer minutes = optionalInteger(row, columns, "minutes", "minutes");
        if (minutes != null && minutes < 0) {
            throw new IllegalArgumentException("minutes ne peut pas être négatif.");
        }
        Long marketValue = optionalLong(row, columns, "market_value_eur", "market_value_eur");
        if (marketValue != null && marketValue < 0) {
            throw new IllegalArgumentException("market_value_eur ne peut pas être négatif.");
        }
        Integer heightCm = optionalInteger(row, columns, "height", "height");
        if (heightCm != null && (heightCm <= 0 || heightCm > 300)) {
            throw new IllegalArgumentException("height hors limites : " + heightCm + ".");
        }
        return new PlayerRow(
                playerId,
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
                clubName,
                league,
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

    // ── cell readers ─────────────────────────────────────────────────────────────

    private static String cell(List<String> row, Map<String, Integer> columns, String column) {
        Integer index = columns.get(column);
        if (index == null || index >= row.size()) {
            return "";
        }
        return row.get(index);
    }

    /** Blank/NA-like cells become {@code null}; other values are trimmed and length-checked. */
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

    private static Boolean optionalBoolean(List<String> row, Map<String, Integer> columns, String column, String label) {
        String value = clean(cell(row, columns, column));
        if (value == null) {
            return null;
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
