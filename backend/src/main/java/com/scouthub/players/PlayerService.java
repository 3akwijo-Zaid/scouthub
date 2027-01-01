package com.scouthub.players;

import com.scouthub.players.dto.PagedPlayers;
import com.scouthub.players.dto.PlayerDto;
import com.scouthub.players.value.FairValueService;
import com.scouthub.players.value.ValueAssessment;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.Period;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Player search and detail (CdC §5.4). The response shape follows the
 * {@code Player} and {@code PagedPlayers} schemas of docs/api/openapi.yaml.
 */
@Service
public class PlayerService {

    static final int MAX_PAGE_SIZE = 100;

    private final PlayerRepository repository;
    private final FairValueService fairValueService;
    private final PlayerSeasonLookup seasonLookup;

    public PlayerService(PlayerRepository repository, FairValueService fairValueService, PlayerSeasonLookup seasonLookup) {
        this.repository = repository;
        this.fairValueService = fairValueService;
        this.seasonLookup = seasonLookup;
    }

    @Transactional(readOnly = true)
    public PagedPlayers search(String q, String position, String league, Long clubId,
                               int page, int size, String sort, String direction) {
        return search(q, position, league, clubId, null, null, null, null, null, null,
                page, size, sort, direction);
    }

    @Transactional(readOnly = true)
    public PagedPlayers search(String q, String position, String league, Long clubId,
                               Long minValue, Long maxValue, String foot, String nationality,
                               LocalDate contractBefore, LocalDate contractAfter,
                               int page, int size, String sort, String direction) {
        if (page < 0) {
            throw new PlayerQueryException("Le numéro de page doit être positif ou nul.");
        }
        if (size < 1 || size > MAX_PAGE_SIZE) {
            throw new PlayerQueryException("La taille de page doit être comprise entre 1 et " + MAX_PAGE_SIZE + ".");
        }
        if (clubId != null && clubId <= 0) {
            throw new PlayerQueryException("L'identifiant de club doit être strictement positif.");
        }
        if (minValue != null && minValue < 0) {
            throw new PlayerQueryException("La valeur minimale doit être positive ou nulle.");
        }
        if (maxValue != null && maxValue < 0) {
            throw new PlayerQueryException("La valeur maximale doit être positive ou nulle.");
        }
        if (minValue != null && maxValue != null && minValue > maxValue) {
            throw new PlayerQueryException("La valeur minimale ne peut pas dépasser la valeur maximale.");
        }
        String normalizedFoot = trimToEmpty(foot).toLowerCase(Locale.ROOT);
        if (!normalizedFoot.isEmpty() && !normalizedFoot.equals("right") && !normalizedFoot.equals("left")
                && !normalizedFoot.equals("both")) {
            throw new PlayerQueryException("Pied fort inconnu : « " + foot + " » (right, left ou both).");
        }
        if (contractBefore != null && contractAfter != null && contractBefore.isBefore(contractAfter)) {
            throw new PlayerQueryException("La fin de contrat au plus tard doit suivre la fin de contrat au plus tôt.");
        }
        String normalizedNationality = trimToEmpty(nationality);
        Pageable pageable = PageRequest.of(page, size, sortFor(sort, direction));
        String searchQ = escapeLike(PlayerRepository.plain(trimToEmpty(q)));
        String searchPosition = trimToEmpty(position);
        String searchLeague = trimToEmpty(league);
        Page<Player> result;
        if (minValue == null && maxValue == null && normalizedFoot.isEmpty() && normalizedNationality.isEmpty()
                && contractBefore == null && contractAfter == null) {
            result = repository.search(searchQ, searchPosition, searchLeague, clubId, pageable);
        } else {
            result = repository.searchFiltered(searchQ, searchPosition, searchLeague, clubId,
                    minValue, maxValue, normalizedFoot, escapeLike(normalizedNationality),
                    contractBefore, contractAfter, pageable);
        }
        return new PagedPlayers(toDtos(result.getContent()), result.getTotalElements(), page, size);
    }

    @Transactional(readOnly = true)
    public PlayerDto get(long id) {
        Player player = repository.findById(id)
                .orElseThrow(() -> new PlayerNotFoundException(id));
        Map<Long, ValueAssessment> assessments = fairValueService.assess(List.of(player));
        Map<Long, PlayerSeasonLookup.SeasonClub> seasons = seasonLookup.latestByPlayerIds(List.of(id));
        return toDto(player, assessments.get(player.getId()), seasons.get(id));
    }

    private List<PlayerDto> toDtos(List<Player> players) {
        Map<Long, ValueAssessment> assessments = fairValueService.assess(players);
        List<Long> ids = players.stream().map(Player::getId).toList();
        Map<Long, PlayerSeasonLookup.SeasonClub> seasons = seasonLookup.latestByPlayerIds(ids);
        return players.stream()
                .map(player -> toDto(player, assessments.get(player.getId()), seasons.get(player.getId())))
                .toList();
    }

    static PlayerDto toDto(Player p) {
        return toDto(p, null, null);
    }

    static PlayerDto toDto(Player p, ValueAssessment assessment) {
        return toDto(p, assessment, null);
    }

    static PlayerDto toDto(Player p, ValueAssessment assessment, PlayerSeasonLookup.SeasonClub season) {
        Club club = p.getClub();
        Long clubId = club == null ? null : club.getId();
        String clubName = club == null ? null : club.getName();
        String league = p.getLeague() != null ? p.getLeague() : (club == null ? null : club.getLeague());

        // Point to latest season: if player has season history, trust latest season over stale players.club/league.
        if (season != null) {
            if (season.isCurrentSeason()) {
                clubId = season.clubId();
                clubName = season.clubName();
                league = season.league();
            } else {
                // Has season history but not in global latest season => left top-5 / not tracked this season.
                clubId = null;
                clubName = null;
                league = season.league(); // keep last known league context (may be null)
            }
        }

        return new PlayerDto(
                p.getId(),
                p.getName(),
                p.getPosition(),
                clubName,
                league,
                p.getNationality(),
                age(p.getBirthDate() != null || p.getBirthYear() == null
                        ? p.getBirthDate() : LocalDate.of(p.getBirthYear(), 7, 1)),
                p.getMarketValueEur(),
                assessment == null ? null : assessment.fairValue(),
                assessment == null ? null : assessment.signal(),
                p.getSubPosition(),
                p.getFoot(),
                p.getHeightCm(),
                p.getBirthDate(),
                p.getCountryOfBirth(),
                clubId,
                p.getContractExpiration(),
                p.getMinutes(),
                p.getGoalsP90(),
                p.getAssistsP90(),
                p.getXgP90(),
                p.getProgPassesP90(),
                p.getProgCarriesP90(),
                p.getTacklesP90(),
                p.getInterceptionsP90(),
                p.getDribblesP90(),
                p.getStatsSeason(),
                p.getShirtNumber() == null ? null : p.getShirtNumber().intValue(),
                p.getEstimatedValueEur());
    }

    static Sort sortFor(String sortField, String direction) {
        String field = trimToEmpty(sortField);
        if (field.isEmpty()) {
            field = "name";
        }
        String dir = trimToEmpty(direction);
        if (dir.isEmpty()) {
            dir = "asc";
        }
        Sort.Direction order = switch (dir.toLowerCase(Locale.ROOT)) {
            case "asc" -> Sort.Direction.ASC;
            case "desc" -> Sort.Direction.DESC;
            default -> throw new PlayerQueryException("Sens de tri invalide : « " + dir + " » (asc ou desc).");
        };
        if (field.equalsIgnoreCase("age")) {
            // young first = most recent birth dates first
            Sort.Direction birthOrder = order == Sort.Direction.ASC ? Sort.Direction.DESC : Sort.Direction.ASC;
            return Sort.by(birthOrder, "birthYear").and(Sort.by(birthOrder, "birthDate")).and(Sort.by(Sort.Direction.ASC, "id"));
        }
        String property = switch (field.toLowerCase(Locale.ROOT)) {
            case "name" -> "name";
            case "marketvalue" -> "marketValueEur";
            case "minutes" -> "minutes";
            case "goalsp90" -> "goalsP90";
            case "assistsp90" -> "assistsP90";
            case "xgp90" -> "xgP90";
            case "contract" -> "contractExpiration";
            case "height" -> "heightCm";
            case "tacklesp90" -> "tacklesP90";
            case "interceptionsp90" -> "interceptionsP90";
            case "dribblesp90" -> "dribblesP90";
            case "progpassesp90" -> "progPassesP90";
            case "progcarriesp90" -> "progCarriesP90";
            default -> throw new PlayerQueryException("Tri inconnu : « " + field
                    + " » (name, age, marketValue, minutes, goalsP90, assistsP90, xgP90, contract, height, "
                    + "tacklesP90, interceptionsP90, dribblesP90, progPassesP90 ou progCarriesP90).");
        };
        return Sort.by(order, property).and(Sort.by(Sort.Direction.ASC, "id"));
    }

    public static Integer age(LocalDate birthDate) {
        if (birthDate == null) {
            return null;
        }
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        return Period.between(birthDate, today).getYears();
    }

    /** Empty string means "no filter" in {@link PlayerRepository#search}. */
    private static String trimToEmpty(String value) {
        return value == null ? "" : value.trim();
    }

    /** Escapes LIKE wildcards so a user typing {@code %} or {@code _} searches for those characters. */
    static String escapeLike(String value) {
        return value.replace("!", "!!").replace("%", "!%").replace("_", "!_");
    }
}
