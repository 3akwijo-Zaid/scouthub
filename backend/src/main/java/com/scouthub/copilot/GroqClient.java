package com.scouthub.copilot;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.time.Duration;
import java.util.List;

/**
 * Chat completions through Groq's OpenAI-compatible API ({@code /chat/completions}).
 * Only the chat half of the Copilot: embeddings stay on Ollama. Built by
 * {@link CopilotConfiguration} when {@code scouthub.copilot.provider=groq}.
 */
public class GroqClient implements ChatClient {

    private final RestClient http;
    private final String model;

    public GroqClient(String baseUrl, String apiKey, String model) {
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalStateException(
                    "scouthub.copilot.provider=groq exige une clé API : définissez GROQ_API_KEY.");
        }
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(5));
        requestFactory.setReadTimeout(Duration.ofSeconds(120));
        this.http = RestClient.builder()
                .baseUrl(baseUrl)
                .requestFactory(requestFactory)
                .defaultHeader("Authorization", "Bearer " + apiKey)
                .build();
        this.model = model;
    }

    @Override
    public String chat(String systemPrompt, String userPrompt) {
        try {
            ChatResponse response = http.post().uri("/chat/completions")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(new ChatRequest(model, List.of(
                            new ChatMessage("system", systemPrompt),
                            new ChatMessage("user", userPrompt))))
                    .retrieve().body(ChatResponse.class);
            if (response == null || response.choices() == null || response.choices().isEmpty()
                    || response.choices().get(0).message() == null
                    || response.choices().get(0).message().content() == null
                    || response.choices().get(0).message().content().isBlank()) {
                throw new LlmUnavailableException("Groq n'a pas renvoyé de réponse.");
            }
            return response.choices().get(0).message().content().trim();
        } catch (RestClientException e) {
            throw new LlmUnavailableException("Groq est indisponible pour la génération de réponse.", e);
        }
    }

    record ChatRequest(String model, List<ChatMessage> messages) {
    }

    record ChatMessage(String role, String content) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record ChatResponse(List<Choice> choices) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Choice(Message message) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Message(String content) {
    }
}
