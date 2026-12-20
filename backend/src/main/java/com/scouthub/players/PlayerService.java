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

/**
 * Player search and detail (CdC §5.4). The response shape follows the
 * {@code Player} and {@code PagedPlayers} schemas of docs/api/openapi.yaml.
 */
@Service
public class PlayerService {

    static final int MAX_PAGE_SIZE = 100;
    private static final Sort DEFAULT_SORT = Sort.by("name").ascending().and(Sort.by("id").ascending());

    private final PlayerRepository repository;

    public PlayerService(PlayerRepository repository) {
        this.repository = repository;
    }

    @Transactional(readOnly = true)
    public PagedPlayers search(String q, String position, int page, int size) {
        if (page < 0) {
            throw new PlayerQueryException("Le numéro de page doit être positif ou nul.");
        }
        if (size < 1 || size > MAX_PAGE_SIZE) {
            throw new PlayerQueryException("La taille de page doit être comprise entre 1 et " + MAX_PAGE_SIZE + ".");
        }
        Pageable pageable = PageRequest.of(page, size, DEFAULT_SORT);
        Page<Player> result = repository.search(escapeLike(trimToEmpty(q)), trimToEmpty(position), pageable);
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
                null);  // signal: UNDER/OVER/FAIR, derived from fairValue vs marketValue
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
