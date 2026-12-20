# Preparation and matching summary

Generated from `ml/notebooks/01_preparation.ipynb`; player-level datasets are not exported.

## FBref preparation
- Raw rows: 2,854
- Rows retained at >= 450 minutes: 1,982
- Rows filtered out: 872
- Distinct clubs: 96

## Final FBref coverage by league
| League | FBref rows | Matched rows | Coverage |
|---|---:|---:|---:|
| ES1 | 432.0 | 377.0 | 87.3% |
| FR1 | 370.0 | 317.0 | 85.7% |
| GB1 | 400.0 | 379.0 | 94.8% |
| IT1 | 430.0 | 391.0 | 90.9% |
| L1 | 350.0 | 333.0 | 95.1% |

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
