# ScoutHub mobile

L'application du scout au stade. Elle ne recopie pas le site : elle sert à repérer un jeune, ouvrir une fiche et noter ce qu'on voit.

| Écran | Ce qu'on y fait |
|---|---|
| **One to watch** | Les jeunes de la saison, une affiche à la fois. À droite on le suit, à gauche on passe. Le doigt découvre le joueur confirmé auquel il ressemble. |
| **Joueurs** | Recherche dans toute la base, puis la fiche : saison en cours, profil, Statistical Twin. |
| **Observer** | Cinq notes en tirant les coins d'une forme, ses zones sur un terrain, un avis, une photo, la position GPS. |
| **Suivis** | La shortlist et les alertes de valeur ou de forme. |
| **Carnet** | Ses observations, et celles qui attendent le réseau. |

Une observation est d'abord gardée dans le téléphone, puis envoyée. Sans réseau, elle part toute seule quand il revient ;
envoyée deux fois, elle n'est enregistrée qu'une fois. Elle apparaît sur la fiche du joueur dans l'application web (« Vu au stade »).

Fonctions du téléphone : appareil photo, GPS, accéléromètre (le terrain et les affiches suivent l'inclinaison), vibrations,
trousseau sécurisé pour le jeton. Le réglage « Supprimer les animations » d'Android ou « Réduire les animations » de l'iPhone arrête tous les effets.

## Installer sur un téléphone, sans rien compiler

Sur GitHub : **Actions**, **Mobile CI**, dernière exécution réussie, puis en bas de la page (il faut être connecté à GitHub).

**Android** : télécharger **scouthub-apk**, le décompresser, copier l'APK sur le téléphone et l'ouvrir. Android demande d'autoriser
cette source.

**iPhone, depuis Windows** : Apple n'ouvre que les applications signées pour le propriétaire du téléphone. Un compte Apple gratuit suffit.

1. Télécharger **scouthub-ipa** et le décompresser : on obtient `ScoutHub.ipa`.
2. Installer [Sideloadly](https://sideloadly.io) et brancher l'iPhone en USB.
3. Glisser `ScoutHub.ipa` dans Sideloadly, saisir son compte Apple, puis **Start**.
4. Sur l'iPhone, activer *Réglages > Confidentialité et sécurité > Mode développeur*, puis redémarrer.
5. Approuver son compte dans *Réglages > Général > VPN et gestion de l'appareil*.
6. À la première connexion, accepter l'accès au **réseau local**.

Avec un compte gratuit, l'application s'ouvre pendant 7 jours. Ensuite, refaire l'étape 3 : rien n'est perdu.

## Lancer depuis un ordinateur

Flutter 3.47.7. Dans `mobile/`, avec un émulateur ouvert ou un téléphone branché (un iPhone demande un Mac avec Xcode) :

```bash
flutter pub get
flutter run
```

## Adresse du serveur

L'API tourne sur un ordinateur (`docker compose up -d`). L'adresse se change en bas de l'écran de connexion.

- **Émulateur Android** ou **simulateur iPhone** : rien à faire, l'application vise déjà l'ordinateur.
- **Téléphone** : même Wi-Fi que l'ordinateur, puis son adresse, par exemple `192.168.1.20:8080` (`ipconfig` sous Windows,
  ligne *Adresse IPv4*). Si rien ne répond, autoriser le port 8080 dans le pare-feu Windows.

## Connexion avec Google

Le bouton apparaît sur Android quand l'API a un `GOOGLE_CLIENT_ID` (voir le README à la racine). Ajouter dans le même projet
Google Cloud un deuxième client OAuth de type **Android** :

- nom du package : `com.scouthub.scouthub_mobile`
- empreinte SHA-1 : `EE:32:18:D4:BD:2A:77:DC:49:8B:10:58:DA:57:7B:8C:E4:EB:10:C3`

C'est la clé de test `android/app/debug.keystore`, commune à toute l'équipe et à la CI. Elle ne protège rien et ne doit pas servir
à publier l'application. Le client Android n'est à copier nulle part : l'application utilise toujours l'identifiant **web**.

Sur iPhone, le bouton n'apparaît pas : Google exige une signature fixe, que l'installation avec un compte Apple gratuit n'a pas.
Se connecter avec son e-mail. Un compte créé avec Google peut recevoir un mot de passe dans « Mon profil », sur le site.

## Organisation

```
lib/
├── main.dart, app.dart     # démarrage, navigation (go_router), barre du bas
├── core/                   # API (dio), session, observations en attente, modèles
├── shared/                 # thème, terrain, affiches en trame, composants
└── features/               # auth, talents, players, observations, watchlist, profile
```

## Tests

```bash
flutter analyze
flutter test --exclude-tags screens
flutter test --tags screens --update-goldens   # dessine chaque écran dans test/screens
```
