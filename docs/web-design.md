# Web app: design rules and vocabulary

One look and one vocabulary for every page. A page is built from `@/ui`; it does not define its own colours, cards or headers.

## Look

- **Night navy, one green.** The green is for actions, selection, links, focus and the player being studied; text on it is navy. Blue: the players he is compared with. In a face-to-face the answer is green: the player who leaves is blue, his Statistical Twin green. Red only means down, always with a sign or a word.
- **One typeface, Archivo**, used at its two extremes: wide and black for what the page is about, narrow and black for the answer. Regular width for everything else.
- **Faces first.** A player is shown by his photo, large. Without a photo, his initials take its place.
- **Posters.** Photos are 192 px heads. In a card they stay in colour (`Portrait`); larger, they are printed in one ink with a dot screen (`Poster`), which keeps them sharp at any size: blue for who leaves, green for who replaces him.
- **The pitch** (`Pitch`, `Shirt`) is used when position matters: the shortlist, the role filter, the player page. Not as decoration.
- Space separates sections, not boxes. `sh-panel` is for one object to look at as a whole (two players face to face).

Tokens are in `web/src/styles/index.css`; chart colours are in `web/src/features/datasets/chartStyle.ts`.

## Purpose

The app starts from a player everybody knows and leads to the young one who plays like him. `/releve` is the main path: pick a star, meet a player of 21 or less, under 40 M€ and from another club, follow him, go and see him. Nobody is invited to "observe" or "recruit" a star.

Clubs have a second question: a player leaves, who replaces him, and at what price? `/mission` answers it (player, budget, priorities, ranked candidates, decision note) and is only shown to recruiters, analysts and admins. The home page and the menu follow the role.

## Motion

The page answers the mouse. The pieces are in `@/ui` (`motion.tsx`, `FaceReveal.tsx`); a page does not write its own.

| Piece | What it does | Where |
| --- | --- | --- |
| `FaceReveal` | The cursor uncovers the Statistical Twin under the player | Landing, login, mission, player page |
| `Scene` + `depth(n)` | Layers slide with the mouse, each at its own depth | Behind portraits, the map |
| `Ground` | The navy ground is a pitch at night: faint stripes and markings, lit in green around the mouse | Behind every page |
| `CursorHalo` | A ring that follows the cursor and grows on what can be clicked | Everywhere, mouse only |
| `Tilt` | A card leans towards the cursor | Player cards |
| `WipeLines`, `Reveal` | A title or a block uncovered once, when it is first seen | Titles, landing |
| `SearchStory` | The base sorts itself by style while the user scrolls | Landing |
| `Stadium` | A pitch in perspective, players on foot, crowd and floodlights; everything is drawn from one projection | Shortlist, real squads |
| `Ticket` | A request to see a player is a match ticket; its stub is torn off | Demandes, home |
| `useFlip` | Rows travel to their new rank | Mission board |

Rules: nothing depends on motion to be understood or used; touch and keyboard get the same content; with "reduce motion" on, everything is shown in its final state (`useCalm`).

## Building a page

| Need | Use |
| --- | --- |
| Title, help line, actions, way back | `PageHeader`: the title says what the user can do |
| A part of the page | `Section` |
| Search and filters | `FilterBar` (a sheet on phones), `Select`, `Segmented`, `Switch` |
| Any list | `DataTable` (cards on phones) |
| Headline numbers, facts | `StatRow`, `Facts` |
| A player or a club | `PlayerName`, `PlayerPhoto`, `Crest`: they handle missing pictures |
| Loading | `LoadingRows` |
| Nothing to show | `EmptyState`: why, and what to do |
| Failure | `ErrorState` with a retry |
| Done, with a way back | `showToast(text, { label: 'Annuler', run })` |
| Dialog | `Dialog` (focus, Escape and phone sheet included) |

Filters and tabs that matter go in the URL, so a view can be shared and taken up again from the home page (`remember` in `@/lib/recent`).

Numbers, money, roles and leagues are written by `@/lib/format`, nowhere else.

## Vocabulary

One word per idea in the interface. The API and the code keep their own names.

| Say | Not | Meaning |
| --- | --- | --- |
| Cohorte | dataset, fichier, jeu de données | An imported player file. "Fichier" only for the CSV itself |
| Shortlist | épinglés, watchlist, suivis | The players a user keeps an eye on |
| Alerte | notification | A value or output change in the shortlist |
| Statistical Twin | jumeau, joueur similaire, sosie | A player of the same role with the same strengths and the same profile per 90 minutes. Never translated |
| Force | point fort, atout | A statistic where a player stands out in his role |
| Mission | recherche, projet | Finding the replacement of one player |
| Note de décision | rapport | The summary at the end of a mission |
| Player Galaxy | carte UMAP, projection | The map of playing styles; its groups are "zones" with a name, never "clusters" |
| Joueur observé | joueur scouté | Someone seen live who is not in the base |
| Valeur | valorisation, valeur marchande | Market value |
| Juste valeur | fair value, prédiction | The value our model estimates |
| Poste | rôle | Position on the pitch. "Rôle" is for user accounts |
| Championnat | ligue | "Clubs et ligues" is the only exception, in the menu |
| Rapport | note, observation indexée | What a scout wrote |
| Minutes, temps de jeu | exposition | Minutes played |
| Devant 80 % | P80, 80e percentile | Rank among players of the same position |

Buttons say what happens: "Ajouter à la shortlist", "Supprimer la cohorte". Errors say what failed and how to go on.

## Pictures

- Player photos are formal headshots served by FotMob's image CDN. Our ids are Transfermarkt ids, so each player is matched by name through FotMob's public search once and cached as a FotMob id (same club preferred when names collide); a player without a confident match keeps his initials. No credit link is needed.
- Club crests are trademarks of the clubs, loaded from Transfermarkt by club id. Fine to show in a class project; ask before any public or commercial use. An empty `MEDIA_CLUB_CREST_URL` hides them.
- Nothing is copied into the repo or the database, only the external ids.
