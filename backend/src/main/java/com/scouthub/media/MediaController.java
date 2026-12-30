package com.scouthub.media;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.net.URI;
import java.time.Duration;
import java.util.Optional;

/**
 * Pictures for {@code <img>} tags: redirects to the player's formal headshot on FotMob or to the
 * club crest. No picture = 204, so the page shows its fallback. Public, because an image tag cannot
 * send the token; it only reveals public pictures.
 */
@RestController
@Tag(name = "Media", description = "Photos des joueurs et logos des clubs")
public class MediaController {

    private static final Duration SHORT = Duration.ofMinutes(5);

    private final PlayerPhotoRepository photos;
    private final String playerImageUrl;
    private final String crestUrl;

    public MediaController(PlayerPhotoRepository photos,
                           @Value("${scouthub.media.fotmob-image-url:https://images.fotmob.com/image_resources/playerimages/}") String playerImageUrl,
                           @Value("${scouthub.media.club-crest-url:https://tmssl.akamaized.net/images/wappen/head/}") String crestUrl) {
        this.photos = photos;
        this.playerImageUrl = playerImageUrl;
        this.crestUrl = crestUrl;
    }

    @GetMapping("/media/players/{id}")
    @Operation(summary = "Photo d'un joueur (redirection vers FotMob), 204 s'il n'en a pas")
    public ResponseEntity<Void> photo(@PathVariable("id") long id,
                                      @RequestParam(value = "large", defaultValue = "false") boolean large) {
        return redirect(Duration.ofDays(1), playerImageUrl.isBlank()
                ? Optional.empty()
                : photos.findPhotoId(id).map(fotmobId -> playerImageUrl + fotmobId + ".png"));
    }

    @GetMapping("/media/players/{id}/club")
    @Operation(summary = "Logo du club d'un joueur (redirection)")
    public ResponseEntity<Void> playerClub(@PathVariable("id") long id) {
        // not for a day: a transferred player would keep the crest of his old club
        return redirect(SHORT, photos.findClubId(id).flatMap(this::crest));
    }

    @GetMapping("/media/clubs/{id}")
    @Operation(summary = "Logo d'un club (redirection)")
    public ResponseEntity<Void> club(@PathVariable("id") long id) {
        return redirect(Duration.ofDays(1), crest(id));
    }

    private Optional<String> crest(long clubId) {
        return crestUrl.isBlank() ? Optional.empty() : Optional.of(crestUrl + clubId + ".png");
    }

    private static ResponseEntity<Void> redirect(Duration keep, Optional<String> target) {
        // a missing photo may be found by the next lookup: do not remember "none" for long
        return target
                .map(url -> ResponseEntity.status(HttpStatus.FOUND).location(URI.create(url))
                        .cacheControl(CacheControl.maxAge(keep).cachePublic()).<Void>build())
                .orElseGet(() -> ResponseEntity.noContent()
                        .cacheControl(CacheControl.maxAge(SHORT).cachePublic()).build());
    }
}
