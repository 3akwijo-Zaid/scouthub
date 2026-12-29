# Web app: design rules and vocabulary

One look and one vocabulary for every page. A page is built from `@/ui`; it does not define its own colours, cards or headers.

## Look

- **Night navy, one green.** Bright green: selection, links, focus, the player being studied. Darker green: buttons. Blue: the players he is compared with. Red only means down, always with a sign or a word.
- **Besley** for titles, names and headline numbers. **Libre Franklin** for everything else.
- **The pitch** (`Pitch`, `Shirt`) is the only loud element. Use it when position matters: the shortlist, the role filter, the player page, the public pages. Not as decoration.
- Space separates sections, not boxes. `sh-panel` is for one object to look at as a whole (two players face to face).

Tokens are in `web/src/styles/index.css`; chart colours are in `web/src/features/datasets/chartStyle.ts`.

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
| Joueurs similaires (menu: Jumeaux) | jumeau statistique, twin | Players with the same profile per 90 minutes |
| Player Galaxy | carte UMAP, projection | The map of playing styles; its groups are "groupes", never "clusters" |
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
