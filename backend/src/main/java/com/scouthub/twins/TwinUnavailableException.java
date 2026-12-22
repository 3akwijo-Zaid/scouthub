package com.scouthub.twins;

/** The twin search cannot run for this player or profile (goalkeeper, too few stats, empty pool). */
public class TwinUnavailableException extends RuntimeException {

    public TwinUnavailableException(String message) {
        super(message);
    }
}
