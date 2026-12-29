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
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Optional;

/**
 * Pictures for {@code <img>} tags: redirects to the player's photo on Wikimedia Commons or to the
 * club crest. No picture = 204, so the page shows its fallback. Public, because an image tag cannot
 * send the token; it only reveals public pictures.
 */
@RestController
@Tag(name = "Media", description = "Photos des joueurs et logos des clubs")
public class MediaController {

    private static final String COMMONS = "https://commons.wikimedia.org/wiki/";

    private final PlayerPhotoRepository photos;
    private final String crestUrl;

    public MediaController(PlayerPhotoRepository photos,
                           @Value("${scouthub.media.club-crest-url:https://tmssl.akamaized.net/images/wappen/head/}") String crestUrl) {
        this.photos = photos;
        this.crestUrl = crestUrl;
    }

    @GetMapping("/media/players/{id}")
    @Operation(summary = "Photo d'un joueur (redirection), 204 s'il n'en a pas")
    public ResponseEntity<Void> photo(@PathVariable("id") long id,
                                      @RequestParam(value = "large", defaultValue = "false") boolean large) {
        // 120 and 250 are thumbnail sizes Commons keeps ready
        return redirect(photos.findFile(id).map(f -> COMMONS + "Special:FilePath/" + encode(f) + "?width=" + (large ? 250 : 120)));
    }

    @GetMapping("/media/players/{id}/credit")
    @Operation(summary = "Page de la photo sur Wikimedia Commons (auteur et licence), 204 s'il n'y a pas de photo")
    public ResponseEntity<Void> credit(@PathVariable("id") long id) {
        return redirect(photos.findFile(id).map(f -> COMMONS + "File:" + encode(f)));
    }

    @GetMapping("/media/players/{id}/club")
    @Operation(summary = "Logo du club d'un joueur (redirection)")
    public ResponseEntity<Void> playerClub(@PathVariable("id") long id) {
        return redirect(photos.findClubId(id).flatMap(this::crest));
    }

    @GetMapping("/media/clubs/{id}")
    @Operation(summary = "Logo d'un club (redirection)")
    public ResponseEntity<Void> club(@PathVariable("id") long id) {
        return redirect(crest(id));
    }

    private Optional<String> crest(long clubId) {
        return crestUrl.isBlank() ? Optional.empty() : Optional.of(crestUrl + clubId + ".png");
    }

    private static ResponseEntity<Void> redirect(Optional<String> target) {
        // a missing photo may be found by the next lookup: do not remember "none" for long
        return target
                .map(url -> ResponseEntity.status(HttpStatus.FOUND).location(URI.create(url))
                        .cacheControl(CacheControl.maxAge(Duration.ofDays(1)).cachePublic()).<Void>build())
                .orElseGet(() -> ResponseEntity.noContent()
                        .cacheControl(CacheControl.maxAge(Duration.ofMinutes(5)).cachePublic()).build());
    }

    private static String encode(String fileName) {
        return URLEncoder.encode(fileName, StandardCharsets.UTF_8).replace("+", "%20");
    }
}
