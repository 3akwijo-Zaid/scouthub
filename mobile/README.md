# ScoutHub mobile

L'application du scout au stade. Elle ne recopie pas le site : elle sert à repérer un jeune, ouvrir une fiche et noter ce qu'on voit.

| Écran | Ce qu'on y fait |
|---|---|
| **One to watch** | Les jeunes de la saison, une affiche à la fois. À droite on le suit, à gauche on passe. Le doigt découvre le joueur confirmé auquel il ressemble. |
| **Joueurs** | Recherche dans toute la base, puis la fiche : saison en cours, profil, Statistical Twin. |
| **Observer** | Cinq notes en tirant les coins d'une forme, ses zones sur un terrain, un avis, une photo, la position GPS. |
| **Statistical Twin** | Les deux visages sur une affiche, une ligne à déplacer entre eux, chaque chiffre face à face. Une image au format story à partager. |
| **Suivis** | La shortlist et les alertes de valeur ou de forme. Une carte glissée à droite avance d'une étape, à gauche elle est écartée ; priorité et note dans son menu. |
| **La relève** | À qui faire confiance avant la star : on choisit un joueur établi, on voit le jeune de 21 ans ou moins qui joue comme lui, et les enfants du vivier qui le copient. |
| **Player Galaxy** | Chaque joueur est une étoile ; deux voisins font la même chose sur le terrain. Un nom de groupe ouvre sa fiche, « Comparer les joueurs » le range en matrice : la progression du ballon à l'horizontale, sa spécialité à la verticale. |
| **Copilot** | Une question, une réponse puisée uniquement dans les rapports des scouts, avec les passages cités. Les conversations et les questions favorites restent dans le téléphone. |
| **Rapports** | La bibliothèque des rapports de scouting : recherche, lecture avec sommaire, écriture zone par zone ou d'un PDF importé, et le rapport PDF du joueur à partager. |
| **Votre onze** | Les joueurs suivis sur un terrain : on les porte au doigt du banc à leur poste, la formation se tourne comme une molette. |
| **Transfert virtuel** | Tirer le joueur vers le bas, viser un championnat, lâcher : son rang là-bas s'affiche. |
| **Carnet** | Ses observations, celles qui attendent le réseau, et les demandes reçues : un billet dont on déchire le talon pour y aller. |

La barre du téléphone reprend les six entrées du site : **Matchs · La relève · Talents · Shortlist · IA · Menu**. Le menu plein écran rassemble aussi les Joueurs, le Carnet, les Rapports, la Player Galaxy, le onze, les clubs et le profil, avec l’action **Observer un joueur** mise en avant.

Chaque geste a un bouton qui fait la même chose.

Une observation est d'abord gardée dans le téléphone, puis envoyée. Sans réseau, elle part toute seule quand il revient ;
envoyée deux fois, elle n'est enregistrée qu'une fois. Elle apparaît sur la fiche du joueur dans l'application web (« Vu au stade »).

Les joueurs suivis et les fiches déjà ouvertes restent dans le téléphone : sans réseau, on les relit et on les retrouve par leur nom.
Un bandeau dit alors que ces données viennent du téléphone. Elles sont effacées à la déconnexion.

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

## Notifications push

Deux chemins coexistent :

- **Notifs locales** : dès que l'application charge les alertes (connexion, retour au premier plan, page Suivis), elle affiche les nouvelles alertes non lues. Ça marche sans aucun réglage.
- **Push à distance (FCM HTTP v1)** : le serveur envoie une notification au téléphone dès qu'une alerte est créée (but, carton, valeur, match), même application fermée.

Pour activer le push à distance :

1. Créer un projet Firebase, puis y ajouter deux applications : Android `com.scouthub.scouthub_mobile` et iOS `com.scouthub.scouthubMobile`.
2. Côté serveur, coller la clé du compte de service Firebase (Paramètres du projet > Comptes de service > Générer une nouvelle clé privée) dans `FIREBASE_SERVICE_ACCOUNT_JSON`
   (une seule ligne, ou dans les variables Railway/Render). Sans cette clé, le serveur ne fait rien et l'application garde les notifs locales.
3. Côté CI (GitHub > Settings > Secrets and variables > Actions > Variables), renseigner :
   `FIREBASE_API_KEY`, `FIREBASE_MESSAGING_SENDER_ID`, `FIREBASE_PROJECT_ID`, `FIREBASE_ANDROID_APP_ID` et `FIREBASE_IOS_APP_ID`.
   Sans ces variables, l'APK et l'IPA se construisent normalement et utilisent seulement les notifs locales.
4. **iPhone** : le push à distance exige un compte Apple Developer payant, la capacité *Push Notifications* (déjà déclarée dans
   `Runner.entitlements`) et une clé APNs (.p8) téléversée dans Firebase (Paramètres du projet > Cloud Messaging > Configuration Apple).
   Avec un compte Apple gratuit (Sideloadly), les notifs locales continuent de fonctionner.

Les alertes déjà présentes avant l'activation ne sont pas poussées ; seules les nouvelles le sont. À la déconnexion, le jeton du téléphone est supprimé côté serveur.

## Adresse du serveur

L'API tourne sur un ordinateur (`docker compose up -d`). L'adresse se change en bas de l'écran de connexion.

- **Émulateur Android** ou **simulateur iPhone** : rien à faire, l'application vise déjà l'ordinateur.
- **Téléphone** : même Wi-Fi que l'ordinateur, puis son adresse, par exemple `192.168.1.20:8080` (`ipconfig` sous Windows,
  ligne *Adresse IPv4*). Si rien ne répond, autoriser le port 8080 dans le pare-feu Windows.

## Connexion avec Google

Les identifiants viennent du serveur : voir le README à la racine. Il n'y a rien à changer dans l'application.

**iPhone** : `GOOGLE_IOS_CLIENT_ID`. La connexion s'ouvre dans une fenêtre Safari, l'application ne voit jamais le mot de passe.

**Android** : `GOOGLE_CLIENT_ID`, plus un client OAuth de type **Android** dans le même projet Google Cloud :

- nom du package : `com.scouthub.scouthub_mobile`
- empreinte SHA-1 : `EE:32:18:D4:BD:2A:77:DC:49:8B:10:58:DA:57:7B:8C:E4:EB:10:C3`

C'est la clé de test `android/app/debug.keystore`, commune à toute l'équipe et à la CI. Elle ne protège rien et ne doit pas servir
à publier l'application. Le client Android n'est à copier nulle part : l'application utilise toujours l'identifiant **web**.

## Organisation

```
lib/
├── main.dart, app.dart     # démarrage, navigation (go_router), barre du bas
├── core/                   # API (dio), session, observations en attente, modèles
├── shared/                 # thème, terrain, affiches en trame, composants
└── features/               # auth, talents, players, observations, watchlist, galaxy, heirs, reports, profile
```

## Tests

```bash
flutter analyze
flutter test --exclude-tags screens
flutter test --tags screens --update-goldens   # dessine chaque écran dans test/screens
```
