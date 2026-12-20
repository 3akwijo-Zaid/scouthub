package com.scouthub.copilot;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.time.Duration;
import java.util.List;
import java.util.Map;

/**
 * Minimal client for the local Ollama server: embeddings ({@code /api/embed})
 * and chat ({@code /api/chat}, non-streaming). Any transport or empty-response
 * failure becomes {@link OllamaUnavailableException} so the API answers 503.
 */
@Service
public class OllamaClient {

    private final RestClient http;
    private final String chatModel;
    private final String embedModel;

    public OllamaClient(
            @Value("${scouthub.ollama.url:http://localhost:11434}") String baseUrl,
            @Value("${scouthub.ollama.chat-model:qwen2.5:3b}") String chatModel,
            @Value("${scouthub.ollama.embed-model:nomic-embed-text}") String embedModel) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(5));
        requestFactory.setReadTimeout(Duration.ofSeconds(120));
        this.http = RestClient.builder().baseUrl(baseUrl).requestFactory(requestFactory).build();
        this.chatModel = chatModel;
        this.embedModel = embedModel;
    }

    /** One embedding vector for {@code text} ({@code nomic-embed-text} → 768 dimensions). */
    public float[] embed(String text) {
        try {
            EmbedResponse response = http.post().uri("/api/embed")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("model", embedModel, "input", text))
                    .retrieve().body(EmbedResponse.class);
            if (response == null || response.embeddings() == null || response.embeddings().length == 0
                    || response.embeddings()[0] == null) {
                throw new OllamaUnavailableException("Ollama n'a pas renvoyé d'embedding.");
            }
            return response.embeddings()[0];
        } catch (RestClientException e) {
            throw new OllamaUnavailableException("Ollama est indisponible pour le calcul d'embedding.", e);
        }
    }

    /** Non-streaming chat completion; returns the assistant message. */
    public String chat(String systemPrompt, String userPrompt) {
        try {
            ChatResponse response = http.post().uri("/api/chat")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(new ChatRequest(chatModel, List.of(
                            new ChatMessage("system", systemPrompt),
                            new ChatMessage("user", userPrompt)), false))
                    .retrieve().body(ChatResponse.class);
            if (response == null || response.message() == null || response.message().content() == null
                    || response.message().content().isBlank()) {
                throw new OllamaUnavailableException("Ollama n'a pas renvoyé de réponse.");
            }
            return response.message().content().trim();
        } catch (RestClientException e) {
            throw new OllamaUnavailableException("Ollama est indisponible pour la génération de réponse.", e);
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record EmbedResponse(float[][] embeddings) {
    }

    record ChatRequest(String model, List<ChatMessage> messages, boolean stream) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record ChatMessage(String role, String content) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record ChatResponse(ChatMessage message) {
    }
}
