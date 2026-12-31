package com.scouthub.copilot;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Picks the chat provider behind the Copilot: the local Ollama server by default,
 * Groq when {@code scouthub.copilot.provider=groq} (needs {@code GROQ_API_KEY}).
 * Exactly one {@link ChatClient} bean exists either way; embeddings always stay on Ollama.
 */
@Configuration
public class CopilotConfiguration {

    @Bean
    @ConditionalOnProperty(prefix = "scouthub.copilot", name = "provider", havingValue = "groq")
    ChatClient groqChatClient(
            @Value("${scouthub.groq.url:https://api.groq.com/openai/v1}") String url,
            @Value("${scouthub.groq.api-key:}") String apiKey,
            @Value("${scouthub.groq.model:llama-3.3-70b-versatile}") String model) {
        return new GroqClient(url, apiKey, model);
    }

    @Bean
    @ConditionalOnProperty(prefix = "scouthub.copilot", name = "provider", havingValue = "ollama", matchIfMissing = true)
    ChatClient ollamaChatClient(OllamaClient ollama) {
        return ollama::chat;
    }
}
