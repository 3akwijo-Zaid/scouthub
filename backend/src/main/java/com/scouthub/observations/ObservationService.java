package com.scouthub.observations;

import com.scouthub.auth.AuthException;
import com.scouthub.observations.ObservationRepository.Photo;
import com.scouthub.observations.dto.ObservationDtos.CreateObservation;
import com.scouthub.observations.dto.ObservationDtos.Observation;
import com.scouthub.observations.dto.ObservationDtos.ObservationPage;
import com.scouthub.observations.dto.ObservationDtos.PlayerMarks;
import com.scouthub.players.PlayerNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Base64;
import java.util.UUID;

/** What scouts saw at the ground. Everybody reads, only the author deletes. */
@Service
public class ObservationService {

    static final int MAX_PHOTO_BYTES = 3 * 1024 * 1024;
    static final int MAX_PAGE_SIZE = 100;

    /** {@code created} is false when the phone had already sent this observation. */
    public record Saved(Observation observation, boolean created) {
    }

    private final ObservationRepository repository;
    private final ObservationRequestRepository requests;

    public ObservationService(ObservationRepository repository, ObservationRequestRepository requests) {
        this.repository = repository;
        this.requests = requests;
    }

    @Transactional
    public Saved create(CreateObservation request, String email) {
        UUID author = userId(email);
        if (request.playerId() != null && !repository.playerExists(request.playerId())) {
            throw new PlayerNotFoundException(request.playerId());
        }
        boolean created = repository.insert(author, request, decode(request.photo()));
        Observation saved = repository.findByClientId(request.clientId(), author)
                .orElseThrow(ObservationException::notFound); // the id belongs to somebody else
        if (created && saved.playerId() != null) {
            requests.answer(author, saved.playerId(), saved.id(), saved.seenAt()); // a recruiter may be waiting for it
        }
        return new Saved(saved, created);
    }

    @Transactional(readOnly = true)
    public ObservationPage list(String email, Long playerId, boolean mine, int page, int size) {
        if (page < 0 || size < 1 || size > MAX_PAGE_SIZE) {
            throw ObservationException.badQuery("page doit être positif ou nul et size entre 1 et " + MAX_PAGE_SIZE + ".");
        }
        UUID reader = userId(email);
        return new ObservationPage(repository.find(reader, playerId, mine, size, (long) page * size),
                repository.count(reader, playerId, mine), page, size);
    }

    @Transactional(readOnly = true)
    public PlayerMarks marks(String email, long playerId) {
        if (!repository.playerExists(playerId)) {
            throw new PlayerNotFoundException(playerId);
        }
        return repository.marks(userId(email), playerId);
    }

    @Transactional(readOnly = true)
    public Photo photo(long id) {
        return repository.photo(id).orElseThrow(ObservationException::noPhoto);
    }

    @Transactional
    public void delete(long id, String email) {
        if (!repository.delete(id, userId(email))) {
            throw ObservationException.notFound();
        }
    }

    private UUID userId(String email) {
        return repository.userId(email).orElseThrow(AuthException::userNotFound);
    }

    /** The type comes from the bytes, never from what the phone says: the file is served back to browsers. */
    static Photo decode(String base64) {
        if (base64 == null || base64.isBlank()) {
            return null;
        }
        byte[] bytes;
        try {
            bytes = Base64.getDecoder().decode(base64);
        } catch (IllegalArgumentException e) {
            throw ObservationException.badPhoto();
        }
        boolean jpeg = bytes.length > 3 && (bytes[0] & 0xFF) == 0xFF && (bytes[1] & 0xFF) == 0xD8 && (bytes[2] & 0xFF) == 0xFF;
        boolean png = bytes.length > 8 && (bytes[0] & 0xFF) == 0x89 && bytes[1] == 'P' && bytes[2] == 'N' && bytes[3] == 'G';
        if (bytes.length > MAX_PHOTO_BYTES || !(jpeg || png)) {
            throw ObservationException.badPhoto();
        }
        return new Photo(bytes, jpeg ? "image/jpeg" : "image/png");
    }
}
