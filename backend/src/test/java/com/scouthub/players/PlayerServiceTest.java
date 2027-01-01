package com.scouthub.players;

import com.scouthub.players.dto.PagedPlayers;
import com.scouthub.players.dto.PlayerDto;
import com.scouthub.players.value.FairValueService;
import com.scouthub.players.value.ValueAssessment;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PlayerServiceTest {

    @Mock
    private PlayerRepository repository;

    @Mock
    private FairValueService fairValueService;

    @Mock
    private PlayerSeasonLookup seasonLookup;

    @InjectMocks
    private PlayerService service;

    @Test
    void mapsClubLeagueAndAge() {
        Club club = new Club(1L, "Paris Saint-Germain", "Ligue 1", "France");
        Player player = new Player(42L, "Achraf Hakimi", "Defender",
                LocalDate.now(ZoneOffset.UTC).minusYears(27), "Morocco", null, 60_000_000L, club);

        PlayerDto dto = PlayerService.toDto(player);

        assertEquals(42L, dto.id());
        assertEquals("Paris Saint-Germain", dto.club());
        assertEquals("Ligue 1", dto.league(), "falls back to the club league when the player league is empty");
        assertEquals(27, dto.age());
        assertEquals(60_000_000L, dto.marketValue());
        assertNull(dto.fairValue());
        assertNull(dto.signal());
    }

    @Test
    void toleratesMissingClubAndBirthDate() {
        Player player = new Player(7L, "Sans Club", null, null, null, "Botola", null, null);

        PlayerDto dto = PlayerService.toDto(player);

        assertNull(dto.club());
        assertEquals("Botola", dto.league());
        assertNull(dto.age());
        assertNull(PlayerService.age(null));
    }

    @Test
    void searchesWithTrimmedFiltersAndPageRequest() {
        Club club = new Club(1L, "PSG", "Ligue 1", "France");
        Player player = new Player(42L, "Achraf Hakimi", "Defender", null, "Morocco", "Ligue 1", null, club);
        PageRequest expectedPage = PageRequest.of(0, 20,
                Sort.by(Sort.Direction.ASC, "name").and(Sort.by(Sort.Direction.ASC, "id")));
        when(repository.search(eq("hakimi"), eq("Defender"), eq("Ligue 1"), eq(1L), eq(expectedPage)))
                .thenReturn(new PageImpl<>(List.of(player)));

        PagedPlayers result = service.search("  hakimi ", " Defender ", " Ligue 1 ", 1L, 0, 20, null, null);

        ArgumentCaptor<Pageable> pageable = ArgumentCaptor.forClass(Pageable.class);
        verify(repository).search(eq("hakimi"), eq("Defender"), eq("Ligue 1"), eq(1L), pageable.capture());
        assertEquals(0, pageable.getValue().getPageNumber());
        assertEquals(20, pageable.getValue().getPageSize());
        assertEquals("name: ASC,id: ASC", pageable.getValue().getSort().toString());
        assertEquals(1, result.totalItems());
        assertEquals(1, result.content().size());
        assertEquals("Achraf Hakimi", result.content().get(0).name());
    }

    @Test
    void blankFiltersBecomeEmptyAndDefaultSortIsNameAsc() {
        PageRequest expectedPage = PageRequest.of(0, 20,
                Sort.by(Sort.Direction.ASC, "name").and(Sort.by(Sort.Direction.ASC, "id")));
        when(repository.search("", "", "", null, expectedPage)).thenReturn(new PageImpl<>(List.of()));

        PagedPlayers result = service.search("   ", null, null, null, 0, 20, "  ", "");

        assertEquals(0, result.totalItems());
        assertTrue(result.content().isEmpty());
    }

    @Test
    void sortsByMarketValueDescendingAndAgeAscending() {
        PageRequest marketValue = PageRequest.of(0, 20,
                Sort.by(Sort.Direction.DESC, "marketValueEur").and(Sort.by(Sort.Direction.ASC, "id")));
        when(repository.search("", "", "", null, marketValue)).thenReturn(new PageImpl<>(List.of()));

        service.search(null, null, null, null, 0, 20, "marketValue", "desc");
        verify(repository).search(eq(""), eq(""), eq(""), isNull(), eq(marketValue));

        PageRequest youngest = PageRequest.of(0, 20,
                Sort.by(Sort.Direction.DESC, "birthYear").and(Sort.by(Sort.Direction.DESC, "birthDate"))
                        .and(Sort.by(Sort.Direction.ASC, "id")));
        when(repository.search("", "", "", null, youngest)).thenReturn(new PageImpl<>(List.of()));

        service.search(null, null, null, null, 0, 20, "age", "asc");
        verify(repository).search(eq(""), eq(""), eq(""), isNull(), eq(youngest));
    }

    @Test
    void rejectsUnknownSortFieldAndDirection() {
        PlayerQueryException sortError = assertThrows(PlayerQueryException.class,
                () -> service.search(null, null, null, null, 0, 20, "salary", "asc"));
        assertTrue(sortError.getMessage().contains("salary"), sortError.getMessage());

        PlayerQueryException directionError = assertThrows(PlayerQueryException.class,
                () -> service.search(null, null, null, null, 0, 20, "name", "sideways"));
        assertTrue(directionError.getMessage().contains("sideways"), directionError.getMessage());
    }

    @Test
    void escapesLikeWildcardsInSearchText() {
        assertEquals("100!%!_x!!", PlayerService.escapeLike("100%_x!"));
    }

    @Test
    void rejectsInvalidPagingAndClubId() {
        assertThrows(PlayerQueryException.class, () -> service.search(null, null, null, null, -1, 20, null, null));
        assertThrows(PlayerQueryException.class, () -> service.search(null, null, null, null, 0, 0, null, null));
        assertThrows(PlayerQueryException.class,
                () -> service.search(null, null, null, null, 0, PlayerService.MAX_PAGE_SIZE + 1, null, null));
        assertThrows(PlayerQueryException.class, () -> service.search(null, null, null, 0L, 0, 20, null, null));
    }

    @Test
    void enrichesSearchResultsWithFairValueAndSignal() {
        Club club = new Club(1L, "PSG", "Ligue 1", "France");
        Player first = new Player(1L, "First", "Defender", null, "Morocco", "Ligue 1", 60_000_000L, club);
        Player second = new Player(2L, "Second", "Forward", null, "France", "Ligue 1", null, club);
        PageRequest expectedPage = PageRequest.of(0, 20,
                Sort.by(Sort.Direction.ASC, "name").and(Sort.by(Sort.Direction.ASC, "id")));
        when(repository.search("", "", "", null, expectedPage))
                .thenReturn(new PageImpl<>(List.of(first, second)));
        when(fairValueService.assess(List.of(first, second)))
                .thenReturn(Map.of(1L, new ValueAssessment(80_000_000.0, "UNDERVALUED")));

        PagedPlayers result = service.search(null, null, null, null, 0, 20, null, null);

        assertEquals(80_000_000.0, result.content().get(0).fairValue());
        assertEquals("UNDERVALUED", result.content().get(0).signal());
        assertNull(result.content().get(1).fairValue(), "players without a prediction stay unenriched");
        assertNull(result.content().get(1).signal());
    }

    @Test
    void playerDetailIsEnrichedWhenAssessmentExists() {
        Player player = new Player(42L, "Achraf Hakimi", "Defender", null, "Morocco", "Ligue 1",
                60_000_000L, new Club(1L, "PSG", "Ligue 1", "France"));
        when(repository.findById(42L)).thenReturn(Optional.of(player));
        when(fairValueService.assess(List.of(player)))
                .thenReturn(Map.of(42L, new ValueAssessment(45_000_000.0, "OVERVALUED")));

        PlayerDto dto = service.get(42L);

        assertEquals(45_000_000.0, dto.fairValue());
        assertEquals("OVERVALUED", dto.signal());
        verify(fairValueService).assess(List.of(player));
    }

    @Test
    void throwsWhenPlayerIsMissing() {
        when(repository.findById(99L)).thenReturn(Optional.empty());

        PlayerNotFoundException error = assertThrows(PlayerNotFoundException.class, () -> service.get(99L));
        assertEquals("Joueur 99 introuvable.", error.getMessage());
    }
}
