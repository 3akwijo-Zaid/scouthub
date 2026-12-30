package com.scouthub.observations;

import org.springframework.http.HttpStatus;

/** Business error of the observations; turned into an RFC 7807 problem by {@code ApiExceptionHandler}. */
public class ObservationException extends RuntimeException {

    private final HttpStatus status;

    private ObservationException(HttpStatus status, String detail) {
        super(detail);
        this.status = status;
    }

    public HttpStatus status() { return status; }

    public static ObservationException notFound() {
        return new ObservationException(HttpStatus.NOT_FOUND, "Observation introuvable.");
    }

    public static ObservationException requestNotFound() {
        return new ObservationException(HttpStatus.NOT_FOUND, "Cette demande n'existe plus ou a déjà une réponse.");
    }

    public static ObservationException alreadyAsked() {
        return new ObservationException(HttpStatus.CONFLICT, "Ce scout a déjà une demande en cours pour ce joueur.");
    }

    public static ObservationException noPhoto() {
        return new ObservationException(HttpStatus.NOT_FOUND, "Cette observation n'a pas de photo.");
    }

    public static ObservationException badPhoto() {
        return new ObservationException(HttpStatus.BAD_REQUEST, "La photo doit être une image JPEG ou PNG de 3 Mo maximum.");
    }

    public static ObservationException badQuery(String detail) {
        return new ObservationException(HttpStatus.BAD_REQUEST, detail);
    }
}
