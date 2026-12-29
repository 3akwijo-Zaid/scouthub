package com.scouthub.alerts;

/** Invalid paging on /alerts. */
public class AlertQueryException extends RuntimeException {

    public AlertQueryException(String message) {
        super(message);
    }
}
