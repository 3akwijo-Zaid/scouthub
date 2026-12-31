import json
from pathlib import Path

from scripts.update_season import PitchApi, read_kept
from src import matches as M

DATA = Path(__file__).parents[1] / "data" / "season"
KNOWN = {11: "Arsenal FC", 281: "Manchester City"}
MATCH = {"id": "m_1", "home_team": {"id": "t_a", "name": "Arsenal"}, "away_team": {"id": "t_c", "name": "Manchester City"}}
CLUBS = {"t_a": 11, "t_c": 281}


def shot(ref: str, team: str, player: str, minute: int, **more) -> dict:
    return {"id": ref, "team_id": team, "player": {"id": player}, "minute": minute, "event_type": "Goal"} | more


SHOTS = {"periods": [{"shots": [
    shot("s1", "t_c", "p_1", 34), shot("s2", "t_c", "p_1", 50, event_type="Miss"), shot("s3", "t_a", "p_2", 60, is_own_goal=True)]}]}


def test_the_calendar_is_complete():
    calendar = M.read_calendar(DATA / "calendar_2026_27.csv")
    past = M.read_calendar(DATA / "calendar_2025_26.csv")

    assert len(calendar) == len(past) == 3 * 380 + 2 * 306
    assert len({(m["home_id"], m["away_id"]) for m in calendar}) == len(calendar)
    assert calendar[0]["kickoff"] == "2026-08-21T19:00Z"
    assert any(m["kickoff"] is None for m in calendar)


def test_a_result_goes_to_the_meeting_already_played():
    first, second = ({"home_id": 281, "away_id": 11, "day": "2026-10-10"}, {"home_id": 11, "away_id": 281, "day": "2027-03-01"})

    assert M.clubs_of(MATCH, KNOWN) == CLUBS
    assert M.find([second, first], CLUBS, "2026-12-31") is first
    assert M.find([second, first | {"home_goals": 1}], CLUBS, "2026-12-31") is None
    assert M.clubs_of(MATCH, {11: "Arsenal FC"}) == {}


def test_an_own_goal_counts_for_the_other_side_and_for_nobody():
    assert M.score(SHOTS, CLUBS, 281) == (2, 0)
    assert M.score(SHOTS, CLUBS, 11) == (0, 2)
    assert [e["ref"] for e in M.events(SHOTS, None, CLUBS, {"p_1": 7, "p_2": 8})] == ["s1"]


def test_cards_come_from_the_timeline_and_only_for_known_players():
    timeline = {"events": [
        {"event_type": "yellowcard", "minute": 20, "team_id": "t_a", "player": {"id": "p_2"}},
        {"event_type": "redcard", "minute": 70, "team_id": "t_a", "player": {"id": "p_9"}},
        {"event_type": "goal", "minute": 34, "team_id": "t_c", "player": {"id": "p_1"}}]}

    assert M.events({}, timeline, CLUBS, {"p_1": 7, "p_2": 8}) == [
        {"ref": "yellowcard-p_2-20", "kind": "YELLOW", "player_id": 8, "club_id": 11, "minute": 20}]


def test_last_season_is_dated_by_its_score():
    legs = [{"home_id": 281, "away_id": 11, "day": "2025-10-01", "home_goals": 2, "away_goals": 0, "home_half": 1, "away_half": 0},
            {"home_id": 11, "away_id": 281, "day": "2026-03-01", "home_goals": 0, "away_goals": 0, "home_half": 0, "away_half": 0}]
    twin = legs[1] | {"home_goals": 0, "away_goals": 2, "home_half": 0, "away_half": 2}
    first_half = {"periods": [SHOTS["periods"][0] | {"period": "FirstHalf"}]}

    assert M.find_past(legs, CLUBS, SHOTS) is legs[0]
    assert M.find_past([legs[0], twin], CLUBS, first_half) is twin  # same score, told apart at half time
    assert M.find_past([legs[0], twin | {"away_half": 1}], CLUBS, first_half) is None


def test_a_line_per_player_who_came_on():
    advanced = {"players": [{"player": {"id": "p_1"}, "team_id": "t_c", "minutes_played": 90, "passing": {"assists": 1}},
                            {"player": {"id": "p_2"}, "team_id": "t_a", "minutes_played": 0}]}

    assert M.lines(advanced, SHOTS, CLUBS, {"p_1": 7, "p_2": 8}) == [
        {"player_id": 7, "club_id": 281, "minutes": 90, "goals": 1, "xg": 0.0, "assists": 1}]


def test_a_kept_file_is_read_back(tmp_path):
    PitchApi("", tmp_path).keep(tmp_path / "x.json.gz", {"a": 1})

    assert read_kept(tmp_path / "x.json.gz") == json.loads('{"a": 1}')
