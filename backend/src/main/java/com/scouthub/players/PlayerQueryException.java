package com.scouthub.players;

/** Invalid search parameters on /players (page, size). */
public class PlayerQueryException extends RuntimeException {

    public PlayerQueryException(String message) {
        super(message);
    }
}
