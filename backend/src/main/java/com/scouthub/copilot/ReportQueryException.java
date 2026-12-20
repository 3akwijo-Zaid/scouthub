package com.scouthub.copilot;

/** Raised when report listing parameters are invalid (page, size, playerId). */
public class ReportQueryException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    public ReportQueryException(String message) {
        super(message);
    }
}
