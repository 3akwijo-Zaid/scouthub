package com.scouthub.copilot;

import java.util.ArrayList;
import java.util.List;

/**
 * Splits a scouting report into overlapping chunks sized for one embedding call.
 * Boundaries prefer a newline, then a space, so words are not cut in half.
 */
public final class ReportChunker {

    static final int MAX_CHARS = 900;
    static final int OVERLAP = 150;

    private ReportChunker() {
    }

    public static List<String> chunk(String text) {
        if (text == null) {
            return List.of();
        }
        String normalized = text.replace("\r\n", "\n").replace('\r', '\n').strip();
        if (normalized.isEmpty()) {
            return List.of();
        }
        List<String> chunks = new ArrayList<>();
        int start = 0;
        while (start < normalized.length()) {
            int end = Math.min(normalized.length(), start + MAX_CHARS);
            if (end < normalized.length()) {
                int boundary = boundary(normalized, start, end);
                if (boundary > start) {
                    end = boundary;
                }
            }
            String piece = normalized.substring(start, end).strip();
            if (!piece.isEmpty()) {
                chunks.add(piece);
            }
            if (end >= normalized.length()) {
                break;
            }
            // Step back by OVERLAP but always advance, even if the boundary is close to start.
            start = Math.max(end - OVERLAP, start + 1);
        }
        return chunks;
    }

    private static int boundary(String text, int start, int end) {
        int minUseful = start + MAX_CHARS / 2;
        int newline = text.lastIndexOf('\n', end - 1);
        if (newline > minUseful) {
            return newline;
        }
        int space = text.lastIndexOf(' ', end - 1);
        if (space > minUseful) {
            return space;
        }
        return end;
    }
}
