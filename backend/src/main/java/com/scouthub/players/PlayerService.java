package com.scouthub.players;

import com.scouthub.players.dto.PagedPlayers;
import com.scouthub.players.dto.PlayerDto;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.Period;
import java.time.ZoneOffset;
import java.util.Locale;

/**
 * Player search and detail (CdC §5.4). The response shape follows the
 * {@code Player} and {@code PagedPlayers} schemas of docs/api/openapi.yaml.
 */
@Service
public class PlayerService {

    static final int MAX_PAGE_SIZE = 100;

    private final PlayerRepository repository;

    public PlayerService(PlayerRepository repository) {
        this.repository = repository;
    }

    @Transactional(readOnly = true)
    public PagedPlayers search(String q, String position, String league, Long clubId,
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
        Pageable pageable = PageRequest.of(page, size, sortFor(sort, direction));
        Page<Player> result = repository.search(
                escapeLike(trimToEmpty(q)), trimToEmpty(position), trimToEmpty(league), clubId, pageable);
        return new PagedPlayers(
                result.getContent().stream().map(PlayerService::toDto).toList(),
                result.getTotalElements(),
                page,
                size);
    }

    @Transactional(readOnly = true)
    public PlayerDto get(long id) {
        return repository.findById(id)
                .map(PlayerService::toDto)
                .orElseThrow(() -> new PlayerNotFoundException(id));
    }

    static PlayerDto toDto(Player p) {
        Club club = p.getClub();
        return new PlayerDto(
                p.getId(),
                p.getName(),
                p.getPosition(),
                club == null ? null : club.getName(),
                p.getLeague() != null ? p.getLeague() : (club == null ? null : club.getLeague()),
                p.getNationality(),
                age(p.getBirthDate()),
                p.getMarketValueEur(),
                null,   // fairValue: filled in when the value model is served by the ML service
                null,   // signal: UNDER/OVER/FAIR, derived from fairValue vs marketValue
                p.getSubPosition(),
                p.getFoot(),
                p.getHeightCm(),
                p.getBirthDate(),
                p.getCountryOfBirth(),
                club == null ? null : club.getId(),
                p.getContractExpiration(),
                p.getMinutes(),
                p.getGoalsP90(),
                p.getAssistsP90(),
                p.getXgP90(),
                p.getProgPassesP90(),
                p.getProgCarriesP90(),
                p.getTacklesP90(),
                p.getInterceptionsP90(),
                p.getDribblesP90());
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
            return Sort.by(birthOrder, "birthDate").and(Sort.by(Sort.Direction.ASC, "id"));
        }
        String property = switch (field.toLowerCase(Locale.ROOT)) {
            case "name" -> "name";
            case "marketvalue" -> "marketValueEur";
            case "minutes" -> "minutes";
            case "goalsp90" -> "goalsP90";
            case "assistsp90" -> "assistsP90";
            case "xgp90" -> "xgP90";
            default -> throw new PlayerQueryException("Tri inconnu : « " + field
                    + " » (name, age, marketValue, minutes, goalsP90, assistsP90 ou xgP90).");
        };
        return Sort.by(order, property).and(Sort.by(Sort.Direction.ASC, "id"));
    }

    static Integer age(LocalDate birthDate) {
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
