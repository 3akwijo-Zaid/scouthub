import pandas as pd

from src.stints import aggregate_player_seasons, resolve_season_stints


def _fixtures():
    tm_players = pd.DataFrame(
        [
            {
                "player_id": 1,
                "name": "Alex Smith",
                "birth_year": 2000,
                "club_id": 10,
                "league": "GB1",
            }
        ]
    )
    fbref_rows = pd.DataFrame(
        [
            {
                "Player": "Alex Smith",
                "Born": 2000,
                "Squad": "Club A",
                "Comp": "eng Premier League",
                "Pos": "MF",
                "Min": 300,
                "90s": 3.3,
                "Gls": 1,
                "Ast": 0,
                "xG": 0.3,
                "PrgP": 10,
                "PrgC": 5,
                "Tkl": 4,
                "Int": 2,
                "Succ": 3,
            },
            {
                "Player": "Alex Smith",
                "Born": 2000,
                "Squad": "Club B",
                "Comp": "eng Premier League",
                "Pos": "MF",
                "Min": 300,
                "90s": 3.3,
                "Gls": 1,
                "Ast": 1,
                "xG": 0.4,
                "PrgP": 12,
                "PrgC": 6,
                "Tkl": 3,
                "Int": 1,
                "Succ": 4,
            },
        ]
    )
    appearances = pd.DataFrame(
        [
            {"player_id": 1, "game_id": 100, "player_club_id": 10},
            {"player_id": 1, "game_id": 101, "player_club_id": 11},
        ]
    )
    games = pd.DataFrame(
        [
            {
                "game_id": 100,
                "season": 2024,
                "competition_id": "GB1",
                "home_club_id": 10,
                "away_club_id": 11,
            },
            {
                "game_id": 101,
                "season": 2024,
                "competition_id": "GB1",
                "home_club_id": 11,
                "away_club_id": 10,
            },
        ]
    )
    club_mapping = pd.DataFrame(
        [
            {"club_id": 10, "club": "Club A Ltd", "squad": "Club A"},
            {"club_id": 11, "club": "Club B Ltd", "squad": "Club B"},
        ]
    )
    return tm_players, fbref_rows, appearances, games, club_mapping


def test_stints_include_transferred_clubs_and_aggregate_before_exposure_filter():
    args = _fixtures()
    stints, review = resolve_season_stints(
        *args,
        competition_to_league={"eng Premier League": "GB1"},
        competition_codes=["GB1"],
        season_year=2024,
    )

    seasons, eligible = aggregate_player_seasons(stints, minimum_minutes=450)

    assert len(stints) == 2
    assert stints["stint_is_transfer"].tolist() == [False, True]
    assert review.empty
    assert seasons.loc[0, "minutes"] == 600
    assert seasons.loc[0, "goals"] == 2
    assert seasons.loc[0, "goals_p90"] == 2 / 6.6
    assert seasons.loc[0, "exposure_eligible"]
    assert len(eligible) == 1


def test_shared_fbref_row_is_held_for_review_instead_of_assigned_twice():
    tm_players, fbref_rows, appearances, games, club_mapping = _fixtures()
    tm_players = pd.concat(
        [
            tm_players,
            tm_players.assign(player_id=2, club_id=10),
        ],
        ignore_index=True,
    )
    appearances = pd.concat(
        [
            appearances,
            pd.DataFrame([{"player_id": 2, "game_id": 100, "player_club_id": 10}]),
        ],
        ignore_index=True,
    )
    fbref_rows = fbref_rows.loc[fbref_rows["Squad"].eq("Club A")].copy()
    appearances = appearances.loc[appearances["player_club_id"].eq(10)].copy()
    club_mapping = club_mapping.loc[club_mapping["club_id"].eq(10)].copy()

    stints, review = resolve_season_stints(
        tm_players,
        fbref_rows,
        appearances,
        games,
        club_mapping,
        {"eng Premier League": "GB1"},
        ["GB1"],
        2024,
    )

    assert stints.empty
    assert set(review["status"]) == {"ambiguous"}
    assert review["review_reason"].str.contains("claimed by multiple").all()


def test_aggregation_preserves_missing_metrics_and_zero_denominators():
    args = _fixtures()
    stints, _ = resolve_season_stints(
        *args,
        competition_to_league={"eng Premier League": "GB1"},
        competition_codes=["GB1"],
        season_year=2024,
    )
    stints = stints.loc[stints["squad"].eq("Club A")].copy()
    stints["goals_total"] = pd.NA
    stints["nineties"] = 0

    seasons, eligible = aggregate_player_seasons(stints, minimum_minutes=450)

    assert pd.isna(seasons.loc[0, "goals"])
    assert pd.isna(seasons.loc[0, "goals_p90"])
    assert not seasons.loc[0, "exposure_eligible"]
    assert eligible.empty


def test_nominal_match_is_labelled_simulated_and_requires_unique_appearance_evidence():
    tm_players, fbref_rows, appearances, games, club_mapping = _fixtures()
    tm_players.loc[0, "name"] = "Sergio González"
    fbref_rows = fbref_rows.loc[fbref_rows["Squad"].eq("Club A")].copy()
    fbref_rows.loc[fbref_rows.index[0], "Player"] = "Sergi"
    appearances = appearances.loc[appearances["player_club_id"].eq(10)].copy()
    club_mapping = club_mapping.loc[club_mapping["club_id"].eq(10)].copy()

    stints, _ = resolve_season_stints(
        tm_players,
        fbref_rows,
        appearances,
        games,
        club_mapping,
        {"eng Premier League": "GB1"},
        ["GB1"],
        2024,
        nominal_manual_accept=[("Sergio González", "Sergi")],
    )

    assert len(stints) == 1
    assert stints.loc[0, "match_method"] == "nominal"
    assert stints.loc[0, "review_mode"] == "simulated_rule_review"
    assert "not human-verified" in stints.loc[0, "review_evidence"]


def test_missing_birth_year_does_not_create_a_link():
    tm_players, fbref_rows, appearances, games, club_mapping = _fixtures()
    fbref_rows.loc[fbref_rows["Squad"].eq("Club A"), "Born"] = pd.NA
    fbref_rows = fbref_rows.loc[fbref_rows["Squad"].eq("Club A")].copy()
    appearances = appearances.loc[appearances["player_club_id"].eq(10)].copy()
    club_mapping = club_mapping.loc[club_mapping["club_id"].eq(10)].copy()

    stints, review = resolve_season_stints(
        tm_players,
        fbref_rows,
        appearances,
        games,
        club_mapping,
        {"eng Premier League": "GB1"},
        ["GB1"],
        2024,
    )

    assert stints.empty
    assert set(review["status"]) == {"unmatched"}


def test_string_club_ids_are_normalized_before_appearance_joins():
    args = list(_fixtures())
    args[4]["club_id"] = args[4]["club_id"].astype(str)

    stints, _ = resolve_season_stints(
        *args,
        competition_to_league={"eng Premier League": "GB1"},
        competition_codes=["GB1"],
        season_year=2024,
    )

    assert len(stints) == 2


def test_unmatched_review_keeps_nearest_candidate_without_linking_it():
    tm_players, fbref_rows, appearances, games, club_mapping = _fixtures()
    fbref_rows = fbref_rows.loc[fbref_rows["Squad"].eq("Club A")].copy()
    fbref_rows.loc[fbref_rows.index[0], "Player"] = "Zach Brown"
    appearances = appearances.loc[appearances["player_club_id"].eq(10)].copy()
    club_mapping = club_mapping.loc[club_mapping["club_id"].eq(10)].copy()

    stints, review = resolve_season_stints(
        tm_players,
        fbref_rows,
        appearances,
        games,
        club_mapping,
        {"eng Premier League": "GB1"},
        ["GB1"],
        2024,
    )

    assert stints.empty
    assert review.loc[0, "status"] == "unmatched"
    assert review.loc[0, "fbref_player"] == "Zach Brown"
    assert pd.notna(review.loc[0, "match_score"])
