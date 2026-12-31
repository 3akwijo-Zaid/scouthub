import httpx
import pandas as pd
import pytest

from scripts.update_season import PitchApi, QuotaReached
from src import season as S


def fbref(**changes) -> dict:
    row = {"Player": "Lennart Karl", "Nation": "de GER", "Pos": "MF,FW", "Squad": "Bayern Munich", "Comp": "de Bundesliga",
           "Born": 2008.0, "MP": 10, "Starts": 6, "Min": 600, "Gls": 2, "Ast": 1, "Sh": 9, "TklW": 3, "Int": 2}
    return row | changes


def base(*rows: tuple) -> pd.DataFrame:
    return pd.DataFrame(rows, columns=["id", "name", "birth_year", "position", "club_id", "nationality"])


def test_a_player_with_two_clubs_is_one_player_at_the_club_where_he_played_most():
    table = S.read_fbref(pd.DataFrame([fbref(Squad="Köln", Min=90), fbref()]))

    assert len(table) == 1
    assert table.loc[0, ["squad", "minutes", "goals", "line", "league", "nation"]].tolist() == ["Bayern Munich", 690, 4, "Midfield", "L1", "GER"]


def test_refuses_a_file_without_the_columns_we_need():
    with pytest.raises(ValueError, match="TklW"):
        S.read_fbref(pd.DataFrame([fbref()]).drop(columns="TklW"))


def test_an_unknown_club_is_an_error_not_a_guess():
    known = {27: "Bayern Munich", 46: "Inter Milan", 5: "AC Milan"}

    assert S.match_clubs(["Bayern Munich", "Inter", "Milan"], known) == {
        "Bayern Munich": (27, "Bayern Munich"), "Inter": (46, "Inter Milan"), "Milan": (5, "AC Milan")}
    with pytest.raises(ValueError, match="Wrexham"):
        S.match_clubs(["Wrexham"], known)


@pytest.mark.parametrize(
    ("in_fbref", "in_base", "found"),
    [
        ("Lee Kang-in", "Kang-in Lee", True),
        ("Đorđe Petrović", "Djordje Petrovic", True),
        ("Álex Grimaldo", "Alejandro Grimaldo", True),
        ("Nathan N'Goumou", "Nathan Ngoumou", True),
        ("Abdoul Koné", "Amadou Koné", False),
        ("Fisnik Asllani", "Kristjan Asllani", False),
    ],
)
def test_spellings_of_one_name(in_fbref, in_base, found):
    table = S.read_fbref(pd.DataFrame([fbref(Player=in_fbref, Born=2001)])).assign(club_id=1)

    ids = S.match_players(table, base((7, in_base, 2001, "Midfield", 99, "x")))

    assert ids.notna().tolist() == [found]


def test_same_name_born_another_year_is_someone_else():
    table = S.read_fbref(pd.DataFrame([fbref()])).assign(club_id=27)

    assert S.match_players(table, base((7, "Lennart Karl", 1990, "Midfield", 27, "x"))).isna().all()


def advanced(minutes=90, **passing) -> dict:
    return {"players": [{"player": {"id": "p1", "name": "L. Karl"}, "team_id": "t1", "actions": 50, "minutes_played": minutes,
                         "passing": {"assists": 1, "progressive_passes": 4} | passing,
                         "carrying": {"progressive_carries": 3, "take_ons_won": 2}, "defending": {"tackles": 1, "interceptions": 2}}]}


def test_matches_add_up_and_land_on_the_right_player():
    totals: dict = {}
    goal = {"player": {"id": "p1"}, "expected_goals": 0.4, "event_type": "Goal", "is_own_goal": False}
    own_goal = goal | {"is_own_goal": True}
    S.add_match(totals, advanced(), {"shots": [goal, own_goal]})
    S.add_match(totals, advanced(minutes=60), {"shots": [goal | {"event_type": "Miss", "expected_goals": 0.1}]})
    S.add_match(totals, advanced(minutes=None), {"shots": []})
    table = S.read_fbref(pd.DataFrame([fbref(Min=150)])).assign(player_id=7)

    found = S.match_events(totals, table, {"t1": "Bayern Munich"})

    assert found[7] == {"minutes": 150, "goals": 1, "assists": 2, "xg": pytest.approx(0.5), "prog_passes": 8, "prog_carries": 6,
                        "tackles": 2, "interceptions": 4, "dribbles": 4}
    assert S.match_events(totals, table.assign(minutes=900), {"t1": "Bayern Munich"}) == {}


def test_shots_nested_by_period_are_counted():
    totals: dict = {}
    shot = {"player": {"id": "p1"}, "expected_goals": 0.3, "event_type": "Goal", "is_own_goal": False}
    S.add_match(totals, advanced(), {"match_id": "m1", "periods": [{"period": "FirstHalf", "shots": [shot]}]})

    assert totals["p1"]["xg"] == pytest.approx(0.3)
    assert totals["p1"]["goals"] == 1


def test_client_keeps_finished_matches_waits_and_stops_at_the_quota(tmp_path, monkeypatch):
    waits = []
    monkeypatch.setattr("scripts.update_season.time.sleep", waits.append)
    answers = iter([
        httpx.Response(429, headers={"Retry-After": "3"}, json={"error": {"code": "RATE_LIMIT_EXCEEDED", "message": "slow"}}),
        httpx.Response(200, json={"data": {"players": []}}),
        httpx.Response(404, json={"error": {"code": "ANALYTICS_UNAVAILABLE", "message": "none"}}),
        httpx.Response(429, json={"error": {"code": "DAILY_QUOTA_EXCEEDED", "message": "tomorrow"}}),
    ])
    api = PitchApi("k", tmp_path, httpx.MockTransport(lambda request: next(answers)))

    assert api.get("/matches/m1/shots", keep=True) == {"players": []}
    assert api.get("/matches/m1/shots", keep=True) == {"players": []}
    assert waits == [3.0] and api.calls == 2
    assert api.get("/matches/m2/shots", keep=True) is None
    with pytest.raises(QuotaReached):
        api.get("/matches/m3/shots")
