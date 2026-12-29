package com.scouthub.media;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

import java.io.IOException;
import java.util.List;
import java.util.Map;

/**
 * Resolves the headshots of players that have none yet, 100 at a time. Runs shortly after startup,
 * then every hour (a no-op once everyone was checked). A failure is only logged: the app shows
 * initials instead and the next run tries again. {@code scouthub.media.photos-enabled=false} turns it off.
 */
@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "scouthub.media.photos-enabled", havingValue = "true", matchIfMissing = true)
public class PhotoSync {

    static final int BATCH = 100;
    private static final long PAUSE_MS = 500; // be polite with FotMob's public search
    private static final Logger log = LoggerFactory.getLogger(PhotoSync.class);

    private final PlayerPhotoRepository photos;
    private final FotMobPhotoClient fotmob;

    public PhotoSync(PlayerPhotoRepository photos, FotMobPhotoClient fotmob) {
        this.photos = photos;
        this.fotmob = fotmob;
    }

    @Scheduled(initialDelayString = "${scouthub.media.initial-delay:PT20S}", fixedDelayString = "${scouthub.media.interval:PT1H}")
    public void run() {
        int checked = 0;
        int found = 0;
        try {
            List<PlayerPhotoRepository.PlayerRef> players = photos.playersToCheck(BATCH);
            while (!players.isEmpty()) {
                Map<Long, Long> result = fotmob.findPhotos(players);
                photos.save(players.stream().map(PlayerPhotoRepository.PlayerRef::id).toList(), result);
                checked += players.size();
                found += result.size();
                Thread.sleep(PAUSE_MS);
                players = photos.playersToCheck(BATCH);
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (IOException | RuntimeException e) {
            log.warn("Photos des joueurs : recherche interrompue, nouvel essai plus tard ({})", e.getMessage());
        }
        if (checked > 0) {
            log.info("Photos des joueurs : {} trouvée(s) pour {} joueur(s) vérifié(s)", found, checked);
        }
    }
}
