package com.scouthub.copilot;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.Locale;
import java.util.function.Supplier;

/**
 * The chat provider behind the Copilot, switchable at runtime: answers go to the local
 * Ollama model or to Groq depending on {@link #provider()}. The choice lives in memory
 * only — a restart falls back to {@code scouthub.copilot.provider}. Groq is built lazily
 * on first use so a missing {@code GROQ_API_KEY} only hurts when Groq is actually called.
 */
@Component
public class SwitchableChatClient implements ChatClient {

    private final ChatClient ollama;
    private final Supplier<ChatClient> groqFactory;
    private final boolean groqConfigured;
    private volatile String provider;
    private volatile ChatClient groq;

    @Autowired
    public SwitchableChatClient(OllamaClient ollama,
                                @Value("${scouthub.copilot.provider:ollama}") String provider,
                                @Value("${scouthub.groq.url:https://api.groq.com/openai/v1}") String groqUrl,
                                @Value("${scouthub.groq.api-key:}") String groqApiKey,
                                @Value("${scouthub.groq.model:llama-3.3-70b-versatile}") String groqModel) {
        this(ollama::chat, provider, groqApiKey != null && !groqApiKey.isBlank(),
                () -> new GroqClient(groqUrl, groqApiKey, groqModel));
    }

    /** Test constructor: both delegates are given, Groq is built eagerly by the supplier. */
    SwitchableChatClient(ChatClient ollama, String provider, boolean groqConfigured, Supplier<ChatClient> groqFactory) {
        this.ollama = ollama;
        this.provider = normalize(provider);
        this.groqConfigured = groqConfigured;
        this.groqFactory = groqFactory;
    }

    @Override
    public String chat(String systemPrompt, String userPrompt) {
        return "groq".equals(provider)
                ? groq().chat(systemPrompt, userPrompt)
                : ollama.chat(systemPrompt, userPrompt);
    }

    public String provider() {
        return provider;
    }

    /** Whether a Groq API key is configured, i.e. whether the toggle can be turned on. */
    public boolean groqAvailable() {
        return groqConfigured;
    }

    /** Switches the provider for the current run; "groq" requires {@code GROQ_API_KEY}. */
    public void setProvider(String choice) {
        String p = normalize(choice);
        if (!"ollama".equals(p) && !"groq".equals(p)) {
            throw new IllegalArgumentException("Fournisseur de chat inconnu : " + choice);
        }
        if ("groq".equals(p) && !groqConfigured) {
            throw new IllegalArgumentException("Groq n'est pas configuré : définissez GROQ_API_KEY.");
        }
        provider = p;
    }

    private ChatClient groq() {
        if (!groqConfigured) {
            throw new LlmUnavailableException("Groq n'est pas configuré : définissez GROQ_API_KEY.");
        }
        ChatClient g = groq;
        if (g == null) {
            synchronized (this) {
                g = groq;
                if (g == null) {
                    g = groqFactory.get();
                    groq = g;
                }
            }
        }
        return g;
    }

    private static String normalize(String p) {
        String v = p == null ? "" : p.trim().toLowerCase(Locale.ROOT);
        return v.isEmpty() ? "ollama" : v;
    }
}
