package com.scouthub.players;

import com.scouthub.common.ApiExceptionHandler;
import com.scouthub.players.dto.PagedPlayers;
import com.scouthub.players.dto.PlayerDto;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDate;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(PlayerController.class)
@Import(ApiExceptionHandler.class)
class PlayerControllerTest {

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private PlayerService service;

    private static PlayerDto player() {
        return player(null, null);
    }

    private static PlayerDto player(Double fairValue, String signal) {
        return new PlayerDto(42L, "Achraf Hakimi", "Defender", "Paris Saint-Germain", "Ligue 1",
                "Morocco", 27, 60_000_000L, fairValue, signal,
                "Right-Back", "right", 181, LocalDate.of(1998, 11, 4), "Morocco", 1L,
                LocalDate.of(2026, 6, 30), 2740, 0.16, 0.20, 0.12,
                5.8, 4.1,0.0, 0.0, 0.0);
    }

    @Test
    @WithMockUser
    void searchesPlayersWithDefaultPaging() throws Exception {
        when(service.search(null, null, null, null, null, null, null, null, null, null, 0, 20, "name", "asc"))
                .thenReturn(new PagedPlayers(List.of(player()), 1, 0, 20));

        mvc.perform(get("/players"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value(42))
                .andExpect(jsonPath("$.content[0].name").value("Achraf Hakimi"))
                .andExpect(jsonPath("$.content[0].club").value("Paris Saint-Germain"))
                .andExpect(jsonPath("$.content[0].marketValue").value(60_000_000L))
                .andExpect(jsonPath("$.content[0].heightCm").value(181))
                .andExpect(jsonPath("$.content[0].goalsP90").value(0.16))
                .andExpect(jsonPath("$.content[0].fairValue").doesNotExist())
                .andExpect(jsonPath("$.content[0].signal").doesNotExist())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.pageSize").value(20));
    }

    @Test
    @WithMockUser
    void passesSearchFiltersPagingAndSortToService() throws Exception {
        when(service.search("hakimi", "Defender", "Ligue 1", 1L, null, null, null, null, null, null, 1, 10, "marketValue", "desc"))
                .thenReturn(new PagedPlayers(List.of(player()), 11, 1, 10));

        mvc.perform(get("/players").param("q", "hakimi").param("position", "Defender")
                        .param("league", "Ligue 1").param("clubId", "1")
                        .param("page", "1").param("size", "10")
                        .param("sort", "marketValue").param("direction", "desc"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.pageSize").value(10))
                .andExpect(jsonPath("$.totalItems").value(11));
    }

    @Test
    @WithMockUser
    void passesRichFiltersToService() throws Exception {
        when(service.search("hakimi", null, null, null, 10_000_000L, 80_000_000L, "right", "Maroc",
                LocalDate.of(2026, 6, 30), LocalDate.of(2025, 1, 1), 0, 20, "contract", "asc"))
                .thenReturn(new PagedPlayers(List.of(player()), 1, 0, 20));

        mvc.perform(get("/players").param("q", "hakimi")
                        .param("minValue", "10000000").param("maxValue", "80000000")
                        .param("foot", "right").param("nationality", "Maroc")
                        .param("contractBefore", "2026-06-30").param("contractAfter", "2025-01-01")
                        .param("sort", "contract").param("direction", "asc"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1));
    }

    @Test
    @WithMockUser
    void returnsPlayerDetailWithStats() throws Exception {
        when(service.get(42L)).thenReturn(player());

        mvc.perform(get("/players/42"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(42))
                .andExpect(jsonPath("$.league").value("Ligue 1"))
                .andExpect(jsonPath("$.nationality").value("Morocco"))
                .andExpect(jsonPath("$.age").value(27))
                .andExpect(jsonPath("$.heightCm").value(181))
                .andExpect(jsonPath("$.minutes").value(2740))
                .andExpect(jsonPath("$.progPassesP90").value(5.8))
                .andExpect(jsonPath("$.fairValue").doesNotExist())
                .andExpect(jsonPath("$.signal").doesNotExist());
    }

    @Test
    @WithMockUser
    void returnsFairValueAndSignalWhenModelPredictedThem() throws Exception {
        when(service.get(42L)).thenReturn(player(80_000_000.0, "UNDERVALUED"));

        mvc.perform(get("/players/42"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fairValue").value(80_000_000.0))
                .andExpect(jsonPath("$.signal").value("UNDERVALUED"));
    }

    @Test
    @WithMockUser
    void unknownPlayerReturnsProblem404() throws Exception {
        when(service.get(99L)).thenThrow(new PlayerNotFoundException(99));

        mvc.perform(get("/players/99"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("Joueur 99 introuvable."));
    }

    @Test
    @WithMockUser
    void invalidPageSizeReturnsProblem400() throws Exception {
        when(service.search(any(), any(), any(), any(), any(), any(), any(), any(), any(), any(), eq(0), eq(0), eq("name"), eq("asc")))
                .thenThrow(new PlayerQueryException("La taille de page doit être comprise entre 1 et 100."));

        mvc.perform(get("/players").param("size", "0"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("La taille de page doit être comprise entre 1 et 100."));
    }

    @Test
    @WithMockUser
    void nonNumericPlayerIdReturnsProblem400() throws Exception {
        mvc.perform(get("/players/abc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Paramètre invalide"));
    }

    @Test
    @WithMockUser
    void nonNumericClubIdReturnsProblem400() throws Exception {
        mvc.perform(get("/players").param("clubId", "psg"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Paramètre invalide"));
    }
}
