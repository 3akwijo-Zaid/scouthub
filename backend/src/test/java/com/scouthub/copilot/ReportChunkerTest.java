package com.scouthub.copilot;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ReportChunkerTest {

    @Test
    void emptyOrBlankTextHasNoChunks() {
        assertEquals(List.of(), ReportChunker.chunk(null));
        assertEquals(List.of(), ReportChunker.chunk("   \n\n "));
    }

    @Test
    void shortReportIsOneChunk() {
        assertEquals(List.of("Bon tacle, bonne relance."), ReportChunker.chunk("  Bon tacle, bonne relance.\n"));
    }

    @Test
    void splitsLongTextWithOverlapAndNeverCutsWords() {
        String sentence = "Il presse haut, gagne ses duels et relance proprement vers l'avant. ";
        String report = sentence.repeat(40);

        List<String> chunks = ReportChunker.chunk(report);

        assertTrue(chunks.size() > 1);
        for (String chunk : chunks) {
            assertTrue(chunk.length() <= ReportChunker.MAX_CHARS, "chunk too long: " + chunk.length());
            assertFalse(chunk.startsWith(" ") || chunk.endsWith(" "), "chunk has stray spaces");
            assertFalse(chunk.startsWith("resse"), "a word was cut at the start of a chunk");
        }
        // Consecutive chunks share some text because of the overlap.
        assertTrue(chunks.get(0).contains(chunks.get(1).substring(0, 20)));
        // The whole report is covered: the last chunk ends with the last sentence.
        assertTrue(chunks.get(chunks.size() - 1).endsWith("l'avant."));
    }

    @Test
    void prefersNewlineBoundaries() {
        String paragraph = "Ligne courte.\n";
        String report = paragraph.repeat(100);

        List<String> chunks = ReportChunker.chunk(report);

        assertTrue(chunks.size() > 1);
        for (String chunk : chunks) {
            assertFalse(chunk.startsWith("\n"));
        }
    }

    @Test
    void handlesTextWithoutSpaces() {
        List<String> chunks = ReportChunker.chunk("a".repeat(ReportChunker.MAX_CHARS * 2));

        assertTrue(chunks.size() >= 2);
        assertTrue(chunks.stream().allMatch(c -> c.length() <= ReportChunker.MAX_CHARS));
    }

    @Test
    void vectorLiteralFormatsFloatArrayAndRejectsBadValues() {
        assertEquals("[0.5,-1.25,2.0]", RagRepository.vectorLiteral(new float[]{0.5f, -1.25f, 2f}));
        assertThrows(IllegalArgumentException.class, () -> RagRepository.vectorLiteral(new float[0]));
        assertThrows(IllegalArgumentException.class, () -> RagRepository.vectorLiteral(null));
        assertThrows(IllegalArgumentException.class, () -> RagRepository.vectorLiteral(new float[]{Float.NaN}));
        assertThrows(IllegalArgumentException.class, () -> RagRepository.vectorLiteral(new float[]{Float.POSITIVE_INFINITY}));
    }
}
