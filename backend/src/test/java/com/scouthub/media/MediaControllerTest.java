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
    private final MediaController controller = new MediaController(photos, "https://crests.example/");

    private static String location(ResponseEntity<Void> response) {
        assertEquals(HttpStatus.FOUND, response.getStatusCode());
        return response.getHeaders().getLocation().toString();
    }

    @Test
    void redirectsToTheCommonsThumbnailAndItsPage() {
        when(photos.findFile(58358L)).thenReturn(Optional.of("Thomas Müller (2026)?.jpg"));

        assertEquals("https://commons.wikimedia.org/wiki/Special:FilePath/Thomas%20M%C3%BCller%20%282026%29%3F.jpg?width=120",
                location(controller.photo(58358L, false)));
        assertEquals("https://commons.wikimedia.org/wiki/File:Thomas%20M%C3%BCller%20%282026%29%3F.jpg",
                location(controller.credit(58358L)));
    }

    @Test
    void answersNoContentWithoutAPicture() {
        when(photos.findFile(1L)).thenReturn(Optional.empty());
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
}
