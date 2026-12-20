import pandas as pd

from src.matching import (
    filter_min_minutes,
    has_near_tie,
    has_nominal_name_evidence,
    mutually_unique_candidates,
    normalize_player_name,
)


def test_normalize_player_name_removes_accents_punctuation_and_extra_spaces():
    assert normalize_player_name("  Isi Palazón-Camacho  ") == "isi palazoncamacho"


def test_minute_filter_keeps_threshold_and_excludes_invalid_rows():
    frame = pd.DataFrame({"Min": [449, 450, None], "Player": ["A", "B", "C"]})

    filtered = filter_min_minutes(frame, minimum=450)

    assert filtered["Player"].tolist() == ["B"]
    assert len(frame) == 3


def test_candidate_bijection_keeps_only_mutually_unique_pairs():
    candidates = pd.DataFrame(
        {
            "_tm_row_id": [1, 2, 3],
            "_fbref_row_id": [10, 10, 30],
        }
    )

    accepted, ambiguous = mutually_unique_candidates(candidates)

    assert accepted[["_tm_row_id", "_fbref_row_id"]].values.tolist() == [[3, 30]]
    assert ambiguous[["_tm_row_id", "_fbref_row_id"]].values.tolist() == [[1, 10], [2, 10]]


def test_near_score_tie_is_ambiguous_within_configured_margin():
    assert has_near_tie([94, 92], margin=2)
    assert not has_near_tie([94, 91], margin=2)


def test_nominal_name_rule_accepts_and_rejects_reviewed_pairs():
    rejected = [
        ("Ibrahima Wadji", "Ibrahim Sissoko"),
        ("Carlos Protesoni", "Carlos Benavídez"),
        ("Peter Federico", "Peter González"),
        ("Peter", "Peter González"),
    ]
    accepted = [
        ("Enrico Delprato", "Enrico Del Prato"),
        ("Isi Palazón", "Isaac Palazón Camacho"),
        ("Nathan Wood", "Nathan Wood-Gordon"),
    ]

    assert all(not has_nominal_name_evidence(*pair) for pair in rejected)
    assert all(has_nominal_name_evidence(*pair) for pair in accepted)
