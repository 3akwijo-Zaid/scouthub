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
        return new PlayerDto(42L, "Achraf Hakimi", "Defender", "Paris Saint-Germain", "Ligue 1",
                "Morocco", 27, 60_000_000L, null, null);
    }

    @Test
    @WithMockUser
    void searchesPlayersWithDefaultPaging() throws Exception {
        when(service.search(null, null, 0, 20)).thenReturn(new PagedPlayers(List.of(player()), 1, 0, 20));

        mvc.perform(get("/players"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value(42))
                .andExpect(jsonPath("$.content[0].name").value("Achraf Hakimi"))
                .andExpect(jsonPath("$.content[0].club").value("Paris Saint-Germain"))
                .andExpect(jsonPath("$.content[0].marketValue").value(60_000_000L))
                .andExpect(jsonPath("$.content[0].fairValue").doesNotExist())
                .andExpect(jsonPath("$.content[0].signal").doesNotExist())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.pageSize").value(20));
    }

    @Test
    @WithMockUser
    void passesSearchFiltersAndPagingToService() throws Exception {
        when(service.search("hakimi", "Defender", 1, 10))
                .thenReturn(new PagedPlayers(List.of(player()), 11, 1, 10));

        mvc.perform(get("/players").param("q", "hakimi").param("position", "Defender")
                        .param("page", "1").param("size", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.pageSize").value(10))
                .andExpect(jsonPath("$.totalItems").value(11));
    }

    @Test
    @WithMockUser
    void returnsPlayerDetail() throws Exception {
        when(service.get(42L)).thenReturn(player());

        mvc.perform(get("/players/42"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(42))
                .andExpect(jsonPath("$.league").value("Ligue 1"))
                .andExpect(jsonPath("$.nationality").value("Morocco"))
                .andExpect(jsonPath("$.age").value(27));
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
        when(service.search(any(), any(), eq(0), eq(0)))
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
}
