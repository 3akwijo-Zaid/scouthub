package com.scouthub.copilot.dto;

import java.util.List;

/** Answer of the Scout Copilot with the report excerpts it was given as context. */
public record CopilotAnswer(String answer, List<CopilotSource> sources) {
}
