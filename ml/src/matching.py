import re
import unicodedata
from collections.abc import Iterable
from typing import TypeVar

import pandas as pd


Frame = TypeVar("Frame", bound=pd.DataFrame)


def normalize_player_name(name: object) -> str | None:
    if not isinstance(name, str):
        return None
    ascii_name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode("ascii")
    normalized = re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\s]", "", ascii_name.lower())).strip()
    return normalized or None


def filter_min_minutes(
    frame: Frame,
    minimum: int = 450,
    minutes_column: str = "Min",
) -> Frame:
    if minimum < 0:
        raise ValueError("minimum must be non-negative")
    if minutes_column not in frame.columns:
        raise KeyError(f"Missing minutes column: {minutes_column}")
    return frame.loc[frame[minutes_column].ge(minimum)].copy()


def has_near_tie(scores: Iterable[float], margin: float) -> bool:
    if margin < 0:
        raise ValueError("margin must be non-negative")
    ranked_scores = sorted(scores, reverse=True)
    return len(ranked_scores) > 1 and ranked_scores[0] - ranked_scores[1] <= margin


def mutually_unique_candidates(
    candidates: Frame,
    left_id: str = "_tm_row_id",
    right_id: str = "_fbref_row_id",
) -> tuple[Frame, Frame]:
    if candidates.empty:
        return candidates.copy(), candidates.copy()
    if left_id not in candidates.columns or right_id not in candidates.columns:
        raise KeyError(f"Candidates must contain {left_id!r} and {right_id!r}")

    left_degree = candidates.groupby(left_id)[right_id].nunique()
    right_degree = candidates.groupby(right_id)[left_id].nunique()
    unique_mask = (
        candidates[left_id].map(left_degree).eq(1)
        & candidates[right_id].map(right_degree).eq(1)
    )
    return candidates.loc[unique_mask].copy(), candidates.loc[~unique_mask].copy()


def has_nominal_name_evidence(tm_name: object, fbref_name: object) -> bool:
    tm_norm = normalize_player_name(tm_name)
    fbref_norm = normalize_player_name(fbref_name)
    if not tm_norm or not fbref_norm:
        return False

    tm_tokens = tm_norm.split()
    fbref_tokens = fbref_norm.split()
    shorter, longer = (
        (tm_tokens, fbref_tokens)
        if len(tm_norm) <= len(fbref_norm)
        else (fbref_tokens, tm_tokens)
    )

    if "".join(tm_tokens) == "".join(fbref_tokens):
        return True

    if len(shorter) == 1 and len(longer) > 1 and shorter[0] == longer[0]:
        return False

    all_short_words_present = all(token in longer for token in shorter)
    last_short_word_present = shorter[-1] in longer
    last_word_prefix = (
        len(shorter[-1]) >= 4
        and any(word.startswith(shorter[-1]) for word in longer)
        and tm_tokens[0] == fbref_tokens[0]
    )
    return all_short_words_present or last_short_word_present or last_word_prefix
