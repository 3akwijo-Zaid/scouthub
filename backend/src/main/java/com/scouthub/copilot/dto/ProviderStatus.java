package com.scouthub.copilot.dto;

/** Current chat provider of the Copilot and whether Groq can be switched on. */
public record ProviderStatus(String provider, boolean groqAvailable) {
}
