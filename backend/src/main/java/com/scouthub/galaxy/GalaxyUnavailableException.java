package com.scouthub.galaxy;

/** The Galaxy projection cannot be served (ML service down, artifact missing/invalid, or no matching players). */
public class GalaxyUnavailableException extends RuntimeException {

    public GalaxyUnavailableException(String message) {
        super(message);
    }
}
