package com.scouthub.copilot;

/** Raised by {@code GET /reports/{id}} when no report has this id. */
public class ReportNotFoundException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    public ReportNotFoundException(long id) {
        super("Rapport " + id + " introuvable.");
    }
}
