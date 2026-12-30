package com.scouthub.reports;

/** The LaTeX toolchain is missing or failed: the report cannot be produced right now. */
public class ReportUnavailableException extends RuntimeException {

    public ReportUnavailableException(String message) {
        super(message);
    }

    public ReportUnavailableException(String message, Throwable cause) {
        super(message, cause);
    }
}
