package com.scouthub.media;

import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.when;

class MediaControllerTest {

    private final PlayerPhotoRepository photos = Mockito.mock(PlayerPhotoRepository.class);
    private final MediaController controller = new MediaController(photos,
            "https://images.fotmob.example/", "https://crests.example/");

    private static String location(ResponseEntity<Void> response) {
        assertEquals(HttpStatus.FOUND, response.getStatusCode());
        return response.getHeaders().getLocation().toString();
    }

    @Test
    void redirectsToTheFotmobHeadshot() {
        when(photos.findPhotoId(58358L)).thenReturn(Optional.of(116772L));

        assertEquals("https://images.fotmob.example/116772.png", location(controller.photo(58358L, false)));
    }

    @Test
    void answersNoContentWithoutAPicture() {
        when(photos.findPhotoId(1L)).thenReturn(Optional.empty());
        when(photos.findClubId(1L)).thenReturn(Optional.empty());

        assertEquals(HttpStatus.NO_CONTENT, controller.photo(1L, true).getStatusCode());
        assertEquals(HttpStatus.NO_CONTENT, controller.playerClub(1L).getStatusCode());
    }

    @Test
    void findsTheCrestByClubOrByPlayer() {
        when(photos.findClubId(9L)).thenReturn(Optional.of(583L));

        assertEquals("https://crests.example/583.png", location(controller.club(583L)));
        assertEquals("https://crests.example/583.png", location(controller.playerClub(9L)));
    }

    @Test
    void theCrestOfAPlayerFollowsHisTransfer() {
        when(photos.findClubId(9L)).thenReturn(Optional.of(762L), Optional.of(131L));

        ResponseEntity<Void> before = controller.playerClub(9L);
        assertEquals("https://crests.example/762.png", location(before));
        assertEquals("max-age=300, public", before.getHeaders().getCacheControl());
        assertEquals("https://crests.example/131.png", location(controller.playerClub(9L)));
    }
}
