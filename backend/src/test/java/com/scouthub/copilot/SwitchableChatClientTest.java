package com.scouthub.copilot;

import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SwitchableChatClientTest {

    private static ChatClient tag(String name, List<String> calls) {
        return (system, user) -> {
            calls.add(name);
            return name;
        };
    }

    @Test
    void defaultsToOllamaAndRoutesByProvider() {
        List<String> calls = new ArrayList<>();
        SwitchableChatClient chat = new SwitchableChatClient(
                tag("ollama", calls), "ollama", true, () -> tag("groq", calls));

        assertEquals("ollama", chat.chat("s", "u"));
        chat.setProvider("groq");
        assertEquals("groq", chat.chat("s", "u"));
        chat.setProvider("ollama");
        assertEquals("ollama", chat.chat("s", "u"));
        assertEquals(List.of("ollama", "groq", "ollama"), calls);
    }

    @Test
    void providerIsCaseInsensitive() {
        SwitchableChatClient chat = new SwitchableChatClient(
                (s, u) -> "o", "OLLAMA", true, () -> (s, u) -> "g");
        assertEquals("ollama", chat.provider());
        chat.setProvider(" Groq ");
        assertEquals("groq", chat.provider());
    }

    @Test
    void unknownProviderIsRejected() {
        SwitchableChatClient chat = new SwitchableChatClient(
                (s, u) -> "o", "ollama", true, () -> (s, u) -> "g");
        assertThrows(IllegalArgumentException.class, () -> chat.setProvider("openai"));
        assertThrows(IllegalArgumentException.class, () -> chat.setProvider("gpt-4"));
        assertEquals("ollama", chat.provider());
    }

    @Test
    void groqCannotBeChosenWithoutAKey() {
        List<String> calls = new ArrayList<>();
        SwitchableChatClient chat = new SwitchableChatClient(
                tag("ollama", calls), "ollama", false, () -> tag("groq", calls));

        assertFalse(chat.groqAvailable());
        assertThrows(IllegalArgumentException.class, () -> chat.setProvider("groq"));
        assertEquals("ollama", chat.provider());
    }

    @Test
    void groqIsBuiltLazilyOnlyWhenUsed() {
        AtomicInteger builds = new AtomicInteger();
        SwitchableChatClient chat = new SwitchableChatClient(
                (s, u) -> "o", "ollama", true, () -> {
                    builds.incrementAndGet();
                    return (s, u) -> "g";
                });

        chat.chat("s", "u");
        assertEquals(0, builds.get());
        chat.setProvider("groq");
        assertEquals("g", chat.chat("s", "u"));
        assertEquals("g", chat.chat("s", "u"));
        assertEquals(1, builds.get());
    }

    @Test
    void initialProviderCanBeGroq() {
        SwitchableChatClient chat = new SwitchableChatClient(
                (s, u) -> "o", "groq", true, () -> (s, u) -> "g");
        assertEquals("groq", chat.provider());
        assertEquals("g", chat.chat("s", "u"));
    }
}
