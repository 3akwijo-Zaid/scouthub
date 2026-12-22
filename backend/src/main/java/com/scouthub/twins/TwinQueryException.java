package com.scouthub.twins;

/** Invalid filter on /twins (limit, metrics, age, budget). */
public class TwinQueryException extends RuntimeException {

    public TwinQueryException(String message) {
        super(message);
    }
}
