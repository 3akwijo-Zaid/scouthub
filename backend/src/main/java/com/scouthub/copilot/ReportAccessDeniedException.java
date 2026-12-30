package com.scouthub.copilot;

/** Raised when a user who is neither the author nor an admin tries to edit or delete a report. */
public class ReportAccessDeniedException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    public ReportAccessDeniedException(long id) {
        super("Vous ne pouvez modifier que vos propres rapports (rapport " + id + ").");
    }
}
