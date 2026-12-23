package com.scouthub.alerts;

/** Unknown alert (or one belonging to another user), or unknown user. */
public class AlertNotFoundException extends RuntimeException {

    public AlertNotFoundException(long alertId) {
        super("Alerte " + alertId + " introuvable.");
    }

    public AlertNotFoundException(String message) {
        super(message);
    }
}
