package com.scouthub.players.value;

/**
 * Fair value predicted by the ML service and the resulting market signal.
 * {@code signal} is null when the player has no positive market value to compare with.
 */
public record ValueAssessment(double fairValue, String signal) {
}
