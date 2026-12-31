package com.scouthub.copilot;

/**
 * The chat half of the Copilot: answers a question from the retrieved report excerpts.
 * Implemented by the local Ollama server or by Groq, selected with
 * {@code scouthub.copilot.provider}. Any transport or empty-response failure becomes
 * {@link LlmUnavailableException} so the API answers 503.
 */
public interface ChatClient {

    /** Non-streaming chat completion; returns the assistant message. */
    String chat(String systemPrompt, String userPrompt);
}
