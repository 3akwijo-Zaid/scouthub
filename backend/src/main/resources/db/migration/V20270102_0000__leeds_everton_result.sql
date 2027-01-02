-- Résultat de Leeds United 3-1 Everton (Premier League, journée 19, 1er janvier 2027).
-- Sans les clubs dans la base, rien n'est écrit. ml/scripts/update_matches.py ne remplace jamais un score connu par du vide.
INSERT INTO matches (season, league, matchday, day, kickoff, home_club_id, away_club_id, home_goals, away_goals)
SELECT '2026-27', 'GB1', 19, DATE '2027-01-01', TIMESTAMPTZ '2027-01-01 20:00:00+00', h.id, a.id, 3, 1
FROM clubs h, clubs a
WHERE h.id = 399 AND a.id = 29
ON CONFLICT (season, home_club_id, away_club_id)
    DO UPDATE SET home_goals = excluded.home_goals, away_goals = excluded.away_goals;
