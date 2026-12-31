package com.scouthub.alerts;

/** What changed for a followed player. Same values as the CHECK constraint on alerts.kind. */
public enum AlertKind {
    VALUE_UP,
    VALUE_DOWN,
    FORM_UP,
    FORM_DOWN,
    /** Raised from the matches: he scored, he was booked, he was sent off, he plays soon. */
    GOAL,
    YELLOW,
    RED,
    MATCH,
    /** Final score of a followed team. */
    RESULT
}
