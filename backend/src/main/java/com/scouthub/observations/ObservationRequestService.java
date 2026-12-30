package com.scouthub.observations;

import com.scouthub.auth.AuthException;
import com.scouthub.observations.dto.ObservationRequestDtos.AvailableScout;
import com.scouthub.observations.dto.ObservationRequestDtos.CreateObservationRequest;
import com.scouthub.observations.dto.ObservationRequestDtos.ObservationRequest;
import com.scouthub.players.PlayerNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** A recruiter asks, a scout goes, the observation comes back. */
@Service
public class ObservationRequestService {

    private final ObservationRequestRepository requests;
    private final ObservationRepository observations;

    public ObservationRequestService(ObservationRequestRepository requests, ObservationRepository observations) {
        this.requests = requests;
        this.observations = observations;
    }

    @Transactional(readOnly = true)
    public List<AvailableScout> scouts() {
        return requests.scouts();
    }

    @Transactional
    public ObservationRequest create(CreateObservationRequest request, String email) {
        UUID requester = userId(email);
        if (!observations.playerExists(request.playerId())) {
            throw new PlayerNotFoundException(request.playerId());
        }
        if (!requests.isScout(request.scoutId())) {
            throw ObservationException.badQuery("Ce scout n'existe pas ou son compte est suspendu.");
        }
        if (request.dueOn() != null && request.dueOn().isBefore(LocalDate.now())) {
            throw ObservationException.badQuery("La date est déjà passée.");
        }
        long id = requests.insert(requester, request).orElseThrow(ObservationException::alreadyAsked);
        return requests.find(id, requester).orElseThrow(ObservationException::requestNotFound);
    }

    @Transactional(readOnly = true)
    public List<ObservationRequest> list(String email, Long playerId) {
        return requests.find(userId(email), playerId);
    }

    @Transactional
    public ObservationRequest decline(long id, String reason, String email) {
        UUID scout = userId(email);
        if (!requests.decline(id, scout, reason)) {
            throw ObservationException.requestNotFound();
        }
        return requests.find(id, scout).orElseThrow(ObservationException::requestNotFound);
    }

    @Transactional
    public void delete(long id, String email) {
        if (!requests.delete(id, userId(email))) {
            throw ObservationException.requestNotFound();
        }
    }

    private UUID userId(String email) {
        return observations.userId(email).orElseThrow(AuthException::userNotFound);
    }
}
