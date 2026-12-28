# Preparation and matching summary

Generated from `ml/notebooks/01_preparation.ipynb`. Player-level CSV exports are regenerated locally and ignored by Git.

## Source snapshot
- Machine-readable manifest: `ml/reports/source_manifest.json`.
- File hashes and input/output row counts are recorded; acquisition URLs, retrieval dates, source versions, and terms remain unknown until verified.

## FBref preparation
- Raw rows: 2,854
- Rows retained at >= 450 minutes: 1,982
- Rows filtered out: 872
- Distinct clubs: 96

## Persisted exports
- `ml/data/processed/players.csv` (database-shaped; unreviewed FBref statistics withheld)
- `ml/data/processed/clubs.csv` (all player-referenced clubs; 96 in the current dataset)
- `ml/data/processed/player_fbref_matches.csv` (hashed source row locator and match/statistics audit)
- `ml/data/processed/market_value_observations.csv` (valuation date/age audit sidecar; not an input to the Java importer)
- `players.fbref_id` remains NULL: FBref does not provide an official player ID.
- Players: 1,797; clubs: 96; one-to-one audit links: 1,797.
- `nominal` and `autre_club` rows withheld from API statistics pending manual verification: 95.

## Market-value observation snapshot
- Selected observations: 2,411 for 2,411 unique players.
- Valuation dates: 2024-12-20 to 2025-06-30.
- Observation age: 0 to 192 days; configured maximum: 365 days.

## Final FBref coverage by league
| League | FBref rows | Matched rows | Coverage |
|---|---:|---:|---:|
| ES1 | 432 | 377 | 87.3% |
| FR1 | 370 | 317 | 85.7% |
| GB1 | 400 | 379 | 94.8% |
| IT1 | 430 | 391 | 90.9% |
| L1 | 350 | 333 | 95.1% |

- Final row coverage: 1797/1982 = 90.7%.
- Final unique-player coverage (valid birth year only): 1796/1946 = 92.3%.
- Distinct FBref identities without a birth year, excluded from unique-player coverage: 2.

## Transfermarkt statuses after D3
| Status | Players |
|---|---:|
| autre_club | 25 |
| exact | 1,664 |
| fuzzy | 38 |
| nominal | 70 |
| non_rapproche | 614 |

- Nominal removed by the strict D3 rule: 23
- Nominal accepted: 70
- Other-club accepted for review: 25
- Bijection violations: 0

## Unreviewed nominal matches with different first tokens
These are flagged for manual identity review; the namesakes/variants are not asserted to be the same person.
| Transfermarkt player | FBref player | Transfermarkt club | FBref squad | Score |
|---|---|---|---|---:|
| Álex Jiménez | Alejandro Jiménez | AC Milan | Milan | 75.9 |
| Ilya Zabarnyi | Illia Zabarnyi | AFC Bournemouth | Bournemouth | 88.9 |
| Evan Ndicka | Obite N'Dicka | Associazione Sportiva Roma | Roma | 69.6 |
| Alejandro Grimaldo | Álex Grimaldo | Bayer 04 Leverkusen | Leverkusen | 77.4 |
| Lukasz Skorupski | Łukasz Skorupski | Bologna Football Club 1909 | Bologna | 96.8 |
| Alejandro Catena | Catena | CA Osasuna | Osasuna | 90.0 |
| Sergio González | Sergi | CD Leganés | Leganés | 90.0 |
| Nico Paz | Nicolás Paz | Como 1907 | Como | 84.2 |
| Adrián Pica | Pica | Deportivo Alavés | Alavés | 90.0 |
| Tino Anjorin | Faustino Anjorin | FC Empoli | Empoli | 85.7 |
| Dakonam Djené | Djené | Getafe CF | Getafe | 90.0 |
| Juan Iglesias | Iglesias | Getafe CF | Getafe | 90.0 |
| Fiete Arp | Jann-Fiete Arp | Holstein Kiel | Holstein Kiel | 81.8 |
| Bremer | Gleison Bremer | Juventus FC | Juventus | 90.0 |
| Nico González | Nicolás González | Juventus FC | Juventus | 89.7 |
| Konstantinos Tsimikas | Kostas Tsimikas | Liverpool FC | Liverpool | 83.3 |
| Nico González | Nicolás González | Manchester City | Manchester City | 89.7 |
| Kiki Kouyaté | Boubakar Kouyaté | Montpellier HSC | Montpellier | 70.0 |
| Tino Livramento | Valentino Livramento | Newcastle United | Newcastle Utd | 85.7 |
| Mohamed-Ali Cho | Mohamed Ali Cho | OGC Nice | Nice | 96.6 |
| Amir Murillo | Michael Amir Murillo | Olympique Marseille | Marseille | 90.0 |
| Jonathan Rowe | Jon Rowe | Olympique Marseille | Marseille | 85.5 |
| Pierre-Emile Højbjerg | Pierre Højbjerg | Olympique Marseille | Marseille | 84.8 |
| Anas Haj Mohamed | Mohamed Haj | Parma Calcio 1913 | Parma | 95.0 |
| Abdoul Ouattara | Guimissongui Ouattara | RC Strasbourg Alsace | Strasbourg | 66.1 |
| Djordje Petrovic | Đorđe Petrović | RC Strasbourg Alsace | Strasbourg | 85.7 |
| Emmanuel Emegha | Emanuel Emegha | RC Strasbourg Alsace | Strasbourg | 96.6 |
| José Copete | Copete | RCD Mallorca | Mallorca | 90.0 |
| Isi Palazón | Isaac Palazón Camacho | Rayo Vallecano | Rayo Vallecano | 85.5 |
| Chimy Ávila | Ezequiel Ávila | Real Betis Balompié | Betis | 59.4 |
| Jon Ander Olasagasti | Olasagasti | Real Sociedad | Real Sociedad | 90.0 |
| Frank Anguissa | Andre-Frank Zambo Anguissa | SSC Napoli | Napoli | 85.5 |
| José Ángel Carmona | Carmona | Sevilla FC | Sevilla | 90.0 |
| Taty Castellanos | Valentín Castellanos | Società Sportiva Lazio S.p.A. | Lazio | 77.8 |
| Kader Meïté | Mohamed Meité | Stade Rennais FC | Rennes | 66.7 |
| Oli McBurnie | Oliver McBurnie | UD Las Palmas | Las Palmas | 88.9 |
| Isaak Touré | Souleymane Touré | Udinese Calcio | Udinese | 59.4 |
| André Almeida | Domingos André Ribeiro Almeida | Valencia CF | Valencia | 85.5 |
| Fran Pérez | Francisco Perez | Valencia CF | Valencia | 85.5 |
| Jeff Chabot | Julian Chabot | VfB Stuttgart | Stuttgart | 67.1 |
| Maximilian Kilman | Max Kilman | West Ham United | West Ham | 85.5 |

## Other-club matches requiring manual review
| Transfermarkt player | FBref player | Transfermarkt club | FBref squad |
|---|---|---|---|
| Arnaud Nordin | Arnaud Nordin | 1.FSV Mainz 05 | Montpellier |
| Lennard Maloney | Lennard Maloney | 1.FSV Mainz 05 | Heidenheim |
| Riccardo Sottil | Riccardo Sottil | AC Milan | Fiorentina |
| Warren Bondo | Warren Bondo | AC Milan | Monza |
| Pierluigi Gollini | Pierluigi Gollini | Associazione Sportiva Roma | Genoa |
| Donyell Malen | Donyell Malen | Aston Villa | Dortmund |
| Marcus Rashford | Marcus Rashford | Aston Villa | Manchester Utd |
| Daniel Maldini | Daniel Maldini | Atalanta BC | Monza |
| Stefan Posch | Stefan Posch | Atalanta BC | Bologna |
| Carlos Martín | Carlos Martín | Atlético de Madrid | Alavés |
| Adam Aznou | Adam Aznou | Bayern Munich | Valladolid |
| Andrey Santos | Andrey Santos | Chelsea FC | Strasbourg |
| Mathis Amougou | Mathis Amougou | Chelsea FC | Saint-Étienne |
| Renato Veiga | Renato Veiga | Chelsea FC | Juventus |
| Elye Wahi | Elye Wahi | Eintracht Frankfurt | Marseille |
| Nicola Zalewski | Nicola Zalewski | Inter Milan | Roma |
| Sebastiano Esposito | Sebastiano Esposito | Inter Milan | Empoli |
| Woyo Coulibaly | Woyo Coulibaly | Leicester City | Parma |
| Tijjani Reijnders | Tijjani Reijnders | Manchester City | Milan |
| Mario Martín | Mario Martín | Real Madrid | Valladolid |
| Simone Scuffet | Simone Scuffet | SSC Napoli | Cagliari |
| Akor Adams | Akor Adams | Sevilla FC | Montpellier |
| Reda Belahyane | Reda Belahyane | Società Sportiva Lazio S.p.A. | Hellas Verona |
| Albert Grønbaek | Albert Grønbaek | Southampton FC | Rennes |
| Mads Roerslev | Mads Roerslev | VfL Wolfsburg | Brentford |

## Top unresolved FBref rows by minutes
| Player | Birth year | Squad | Minutes |
|---|---:|---|---:|
| Carlos Vicente | 1999 | Alavés | 3092 |
| Leif Davis | 2000 | Ipswich Town | 2743 |
| Alexsandro Ribeiro | 1999 | Lille | 2700 |
| Toti Gomes | 1999 | Wolves | 2614 |
| Pierre Ekwah Elimby | 2002 | Saint-Étienne | 2575 |
| Mattia Viti | 2002 | Empoli | 2572 |
| Kiké | 1989 | Alavés | 2542 |
| Sergio Akieme | 1997 | Reims | 2523 |
| Álex Suárez | 1993 | Las Palmas | 2460 |
| Seydouba Cissé | 2001 | Leganés | 2435 |
| Mika Mármol | 2001 | Las Palmas | 2399 |
| Gabriel Magalhães | 1997 | Arsenal | 2363 |
| Téji Savanier | 1991 | Montpellier | 2363 |
| Liam Henderson | 1996 | Empoli | 2337 |
| Douglas | 1997 | Nantes | 2307 |
| Cédric Kipré | 1996 | Reims | 2190 |
| Boubakary Soumaré | 1999 | Leicester City | 2171 |
| Jofre | 2001 | Espanyol | 2165 |
| Kialonda | 1997 | Lecce | 2144 |
| Emerson Palmieri | 1994 | West Ham | 2113 |
| Matija Nastasić | 1993 | Leganés | 2110 |
| Dany Mota | 1998 | Monza | 2104 |
| Abel | 2000 | Osasuna | 2074 |
| Sandro Ramírez | 1995 | Las Palmas | 2034 |
| Viti | 1997 | Las Palmas | 1982 |

## Player-season pilot (separate from Java imports)
- Resolved player-club stints before the exposure filter: 2,327.
- Player-season rows: 2,188; multi-stint players: 139.
- Player-seasons at or above 450 aggregated minutes: 1,807.
- Unresolved player-club pairs: 49; review/candidate rows: 111 ({'unmatched': 111}).
- Nominal stints accepted by simulated rules: 101; this is not human verification and does not change players.csv or the Java import contract.
- Per-90 values are recalculated from summed source totals and summed 90s; missing source totals remain missing.
- Persisted sidecars: `data/processed/player_season_stints.csv`, `players_season_2024_25.csv`, and `player_season_review.csv`.
