package com.scouthub.players.imports;

/** Raised when a players/exports CSV cannot be imported. The message is shown at startup/logs. */
public class PlayerImportException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    public PlayerImportException(String message) {
        super(message);
    }

    public PlayerImportException(String message, Throwable cause) {
        super(message, cause);
    }
}
