# Plan d'Implémentation — Application Mobile Multi-Sports Native (Football, Cyclisme, Échecs)

## Objectif du projet

Créer une **application mobile 100 % native cross-platform (Android & iOS)** destinée à votre usage personnel et à un petit cercle d'amis, unifiant vos trois dashboards existants (**Football**, **Cyclisme**, **Échecs**) dans une expérience mobile cohérente, rapide et extensible :

- **Accueil unifié & architecture modulaire par portails** : accès rapide aux 3 sports existants, conçu autour d'un registre de portails permettant d'ajouter facilement d'autres disciplines à l'avenir (tennis, F1, rugby…).
- **Réécriture 100 % native** consommant directement vos fichiers JSON statiques déjà publiés sur GitHub Pages (`coupes-europe`, `donnees-football`, `courses-cyclistes`, `courses-cyclistes-archives`, `Echecs`) sans casser vos pipelines Python actuels, tout en respectant votre règle cardinale (**zéro hallucination, données 100 % fidèles aux sources officielles**).
- **Moteur de notifications personnalisées multi-utilisateurs** : suivi d'une équipe, d'un athlète ou d'une compétition, mais aussi de **règles composées par critères** (ex. *« les équipes françaises en Ligue des champions »*, *« un Français dans le top 10 d'une course WorldTour/ProSeries »*, *« un joueur français ou > 2750 Elo dans un super-tournoi d'échecs »*).
- **Widgets d'écran d'accueil (Android & iOS)** + **Live Activities (iOS Dynamic Island / écran verrouillé)** et **notifications enrichies en direct (Android)** pour suivre les matchs, étapes et rondes de vos favoris.
- **Infrastructure 0 €/mois** : GitHub Actions (collecte existante) + GitHub Pages (données JSON) + **Supabase Free Tier** (authentification simple, profils, favoris, règles de notifications, Edge Functions) + **Expo Push / FCM / APNs**.

---

## Décisions validées

> [!NOTE]
> **1. Priorité Android (100 % gratuit — 0 €/mois)**
> - Toutes les phases de développement, les builds de test (APK signé via EAS Build / GitHub Releases), les notifications push (FCM), les widgets d'écran d'accueil (`react-native-android-widget`) et les notifications enrichies en direct (`Notifee`) sont **ciblés en priorité sur Android**.
> - L'application étant conçue en **React Native / Expo (cross-platform)**, la compatibilité iOS et la structure d'extension SwiftUI (WidgetKit + Live Activities / ActivityKit) restent prévues dans l'architecture afin de pouvoir déployer sur iPhone ultérieurement (via TestFlight / APNs dès qu'un compte Apple Developer à 99 $/an sera disponible).

> [!NOTE]
> **2. Dépôt GitHub dédié créé**
> - Le dépôt [`Camelbaggy/sport-hub-mobile`](https://github.com/Camelbaggy/sport-hub-mobile) a été créé et attaché au projet (branche par défaut `main`). Il hébergera le code de l'application mobile ainsi que le dossier `supabase/` (migrations SQL et Edge Functions).
> - Vos dépôts existants (`coupes-europe`, `courses-cyclistes`, `Echecs`) resteront intacts dans leur fonctionnement actuel et ne recevront (en Phase 2) qu'un ajout minimal, optionnel et non-bloquant pour émettre un webhook JSON vers le moteur de notifications.

---

## Architecture globale

```mermaid
flowchart TB
    subgraph GH["Existant — 0 €/mois (Inchangé)"]
        GHA["GitHub Actions\n(Pipelines Python + direct_clubs.py)"]
        GHP["GitHub Pages (JSON statiques)\n• coupes-europe\n• donnees-football\n• courses-cyclistes + archives\n• Echecs"]
        LIVE["APIs Direct\nUEFA / ESPN / Lichess"]
        GHA -->|Commit JSON| GHP
        GHA -->|Polling direct| LIVE
    end

    subgraph BE["Backend Notifications & Sync — Supabase Free Tier (0 €/mois)"]
        INGEST["Edge Function: ingest-event\n(Évalue les règles utilisateurs)"]
        FEED["Edge Function: live-feed\n(Agrégat léger < 10 Ko pour Widgets)"]
        DB[("Postgres + Auth\n• users / profiles\n• favorites\n• notification_rules\n• sent_events (anti-doublon)\n• push_tokens")]
        INGEST <--> DB
        FEED <--> DB
        FEED -.->|Fetch + cache 30s| GHP
        FEED -.->|Live| LIVE
    end

    subgraph PUSH["Livraison Push — Gratuit"]
        EXPO["Expo Push Service"]
        FCM["Firebase Cloud Messaging\n(Android + Notifs enrichies)"]
        APNS["Apple Push Notification Service\n(iOS + Live Activities)"]
        EXPO --> FCM
        EXPO --> APNS
    end

    subgraph APP["Application Mobile Native — React Native / Expo (Android & iOS)"]
        HOME["Accueil & Ma Journée"]
        PORTALS["Portails Natifs Modulaires\n⚽ Football | 🚴 Cyclisme | ♟️ Échecs"]
        RULES["Éditeur de Règles & Favoris"]
        WIDGETS["Widgets Natifs (Glance / WidgetKit)\n+ Live Activities / Direct"]
        CACHE[("Cache Hors-Ligne\nMMKV + TanStack Query")]
    end

    GHA -->|Webhook JSON sécurisé| INGEST
    INGEST -->|Push ciblés| EXPO
    APP -->|Lecture directe JSON| GHP
    APP -->|Lichess live| LIVE
    APP <-->|Auth, Favoris, Règles| DB
    WIDGETS -->|Refresh léger| FEED
    FCM --> APP
    APNS --> APP
```

### Choix de la stack technique

| Couche | Technologie | Justification |
|---|---|---|
| **App Mobile** | **React Native + Expo (SDK 52+, TypeScript)** | Un seul code natif Android & iOS ; portage facilité de la logique JS existante (`index.html`, couleurs, PGN) ; **EAS Build** gratuit (30 builds/mois dans le cloud, sans Mac requis) ; écosystème mature pour widgets & Live Activities. |
| **Navigation** | **Expo Router** (file-based + Deep Linking) | Liens profonds natifs (`sporthub://football/match/2050132`, `sporthub://cycling/race/uci-79413`, `sporthub://chess/tournament/6PTzCQFL`) utilisables depuis les notifications, widgets et partages entre amis. |
| **Données & Cache** | **TanStack Query + react-native-mmkv** | Consommation directe des JSON GitHub Pages, cache persistant ultra-rapide sur disque (mode hors-ligne immédiat), rafraîchissement en arrière-plan. |
| **UI & Graphiques** | **NativeWind (Tailwind) + React Native Skia / SVG** | Rendu fluide à 60–120 fps pour l'échiquier interactif, les courbes d'évaluation Stockfish, les graphiques de forme et les maillots cyclistes. |
| **Backend & Auth** | **Supabase (Free Tier)** | Auth par lien magique (email) ou code d'invitation, base Postgres (500 Mo) avec Row-Level Security, Edge Functions (500k appels/mois) — largement suffisant pour un petit groupe d'amis. |
| **Widgets & Direct** | **Android** : `react-native-android-widget` + Notifee<br>**iOS** : `@bacons/apple-targets` (SwiftUI WidgetKit + ActivityKit) | Vrais widgets natifs sur l'écran d'accueil + Dynamic Island / écran verrouillé sur iOS + notification de score persistant en direct sur Android. |

---

## Conception des fonctionnalités clés

### 1. Architecture modulaire par portails (extensible à de futurs sports)

Chaque sport est encapsulé dans un module autonome implémentant un contrat unique `SportPortal` :

```ts
// src/portals/types.ts
export interface SportPortal {
  id: 'football' | 'cycling' | 'chess' | string;
  name: string;
  shortName: string;
  icon: string;
  accentColor: string;
  dataSources: Record<string, string>; // URLs GitHub Pages

  // Alimente l'accueil unifié et les widgets
  fetchTodaySummary: (favorites: UserFavorites) => Promise<PortalSummary>;

  // Recherche universelle (équipes, athlètes, compétitions)
  searchEntities: (query: string) => Promise<SearchableEntity[]>;

  // Schéma des critères disponibles dans l'éditeur de règles de notifications
  notificationSchema: SportNotificationSchema;
}
```

Pour ajouter un 4ᵉ sport (ex. Tennis) à l'avenir, il suffira de créer `src/portals/tennis/` et de l'enregistrer dans `src/portals/registry.ts` : l'accueil, la recherche universelle, les favoris, le constructeur de règles de notifications et les widgets l'intégreront automatiquement.

---

### 2. Moteur de notifications personnalisées (Règles composées par critères)

Au lieu d'un simple abonnement binaire, chaque utilisateur définit des **règles structurées (JSON)** synchronisées dans Supabase :

```json
{
  "name": "Clubs français en Ligue des champions",
  "sport": "football",
  "enabled": true,
  "events": ["kickoff", "goal", "goal_cancelled", "fulltime"],
  "spoiler_free": false,
  "match": {
    "all": [
      { "field": "competition", "op": "eq", "value": "ucl" },
      { "field": "teams.country", "op": "includes", "value": "FRA" }
    ]
  }
}
```

**Exemples de règles créables en 3 clics dans l'interface (sans écrire de JSON) :**
- **Football** :
  - *« Les équipes françaises en Ligue des champions »* (`competition = ucl` ET `pays_equipe = FRA`)
  - *« Tous les matchs du PSG (championnat + coupes) »* (`equipe = PSG`)
  - *« Phases finales de Coupe du monde et d'Euro »* (`competition IN [cdm, euro]` ET `phase != poules`)
- **Cyclisme** :
  - *« Un Français dans le top 10 en WorldTour ou ProSeries »* (`categorie IN [WT, Pro]` ET `francais_top <= 10`)
  - *« Résultats de Tadej Pogačar ou Paul Seixas »* (`coureur IN [...]`)
  - *« Victoire française sur n'importe quelle course »* (`vainqueur_pays = FRA`)
- **Échecs** :
  - *« Alireza Firouzja ou Maxime Vachier-Lagrave en tournoi »* (`joueur IN [...]`)
  - *« Joueurs français dans les tournois Tier 1 / FIDE »* (`fed = FRA` ET `categorie IN [fide, super]`)
  - *« Retournement majeur (> 300 cp) dans un super-tournoi »* (`tournant_cp >= 300`)

**Options globales par utilisateur** :
- **Plages « Ne pas déranger »** (ex. 23h–7h, avec option d'exception pour les matchs suivis en direct).
- **Mode « Sans Spoiler »** : la notification indique *« Fin du match : PSG – Arsenal (résumé disponible) »* sans révéler le score, et l'app/le widget masquent les résultats tant qu'on ne touche pas pour révéler.
- **Anti-doublon strict** : chaque événement possède une `event_key` déterministe (ex. `foot:ucl:2050132:goal:2-1`) stockée en base, garantissant qu'une relance de workflow GitHub Actions ne renvoie jamais deux fois la même alerte.

---

### 3. Widgets d'écran d'accueil, Live Activities & Notifications enrichies

- **Endpoint agrégé léger (`GET /live-feed`)** :
  - Renvoie en un seul appel (< 10 Ko) les éléments filtrés selon les favoris de l'utilisateur : matchs/étapes/rondes **en direct**, **du jour à venir**, et **derniers résultats**.
  - Respecte le mode « Sans Spoiler » de l'utilisateur.
- **Widgets d'écran d'accueil (Android & iOS)** :
  - **Taille S (2×2)** : le match / la course / la ronde la plus prioritaire (en direct ou prochain événement suivi).
  - **Taille M (4×2) & L (4×4)** : liste multi-sports (3 à 6 lignes) avec pastille rouge *LIVE*, score/minute ou meilleur Français/leader, et ouverture directe de la fiche au clic.
- **Suivi en direct verrouillé** :
  - **iOS (Live Activities / Dynamic Island)** : affiche les deux écussons/couleurs, le score, la minute et le dernier buteur (Football) ou la position/pendules/évaluation Stockfish (Échecs). Mis à jour par push APNs `liveactivity`.
  - **Android (Notifee — Notification enrichie persistante)** : notification épinglée en haut du tiroir avec mise à jour silencieuse en temps réel à chaque but/événement (sans vibrer deux fois pour le même fait), avec bouton d'action rapide « Ouvrir le match ».

---

### 4. Fonctionnalités additionnelles pertinentes (permises par le passage en app native)

En plus de vos demandes et des deux options déjà retenues (Auth/Sync + Live Activities), voici ce qui s'intègre naturellement dans cette architecture :

1. **Mode « Sans Spoiler » (global ou par sport)** : indispensable quand on regarde une étape de cyclisme ou un match en différé — masque scores, vainqueurs et résumés dans l'accueil, les widgets et les notifications jusqu'au tap.
2. **Vue « Ma Journée Sport » (Agenda unifié)** : regroupe chronologiquement tous les événements du jour de vos favoris (tous sports confondus) avec bouton **« Ajouter au calendrier du téléphone »** (`expo-calendar`).
3. **Recherche universelle instantanée** : une seule barre de recherche sur l'accueil qui interroge localement les index mis en cache (`joueurs/index.json`, `riders-2026.json`, clubs `donnees-football` / `coupes-europe`) pour sauter directement sur n'importe quelle fiche ou l'ajouter en favori.
4. **Mode hors-ligne intelligent** : les index, classements (FIDE, UCI, ligues), fiches encyclopédiques et résumés déjà consultés restent lisibles sans réseau (métro, avion) grâce à MMKV + TanStack Query.
5. **Partage natif entre amis (Deep Links)** : bouton « Partager » sur chaque match, étape ou partie d'échecs générant un lien qui ouvre directement le bon écran dans l'application de vos amis.
6. *(Évolution v2 optionnelle)* **Mini-pronostics / réactions entre amis** : puisque les comptes amis existent déjà dans Supabase, on pourra facilement ajouter un onglet léger de pronostics sur les matchs suivis (LDC, Grands Tours, Candidats) sans infrastructure supplémentaire.

---

## Feuille de route et changements proposés

Compte tenu de l'ampleur d'une réécriture 100 % native des 3 dashboards complets, je propose un découpage en **6 phases incrémentales**, permettant d'avoir une application installable dès la Phase 1–2 et de livrer chaque portail avec un niveau de finition irréprochable.

### Structure du nouveau dépôt (`sport-hub-mobile/`)

```text
sport-hub-mobile/
├── app/                          # Expo Router (écrans & deep links)
│   ├── (auth)/                   # Connexion lien magique / code d'invitation
│   ├── (tabs)/
│   │   ├── index.tsx             # Accueil unifié + Ma Journée + accès portails
│   │   ├── search.tsx            # Recherche universelle multi-sports
│   │   ├── notifications.tsx     # Règles personnalisées & historique d'alertes
│   │   └── settings.tsx          # Profil, Sans Spoiler, Ne pas déranger, Portails
│   ├── football/                 # Routes natives Portail Football
│   ├── cycling/                  # Routes natives Portail Cyclisme
│   └── chess/                    # Routes natives Portail Échecs
├── src/
│   ├── portals/
│   │   ├── registry.ts           # Registre extensible des portails
│   │   ├── football/             # Clients JSON (coupes-europe + donnees-football), types, UI
│   │   ├── cycling/              # Clients JSON (courses-cyclistes + archives), types, UI
│   │   └── chess/                # Clients JSON (Echecs + Lichess live), échiquier natif, PGN
│   ├── notifications/            # Éditeur de règles DSL, gestion push & Notifee
│   ├── widgets/                  # Widget Android (Glance/RN) + Pont App Group iOS
│   ├── store/                    # MMKV, TanStack Query, sync Supabase
│   └── ui/                       # Design system commun (thème sombre/clair, cartes, drapeaux)
├── targets/
│   └── widget-ios/               # Extension SwiftUI WidgetKit + Live Activities (ActivityKit)
└── supabase/
    ├── migrations/               # Schéma Postgres (profiles, favorites, rules, tokens, events)
    └── functions/
        ├── ingest-event/         # Webhook appelé par GitHub Actions → évalue règles → push
        └── live-feed/            # Agrégat léger pour widgets & accueil
```

---

### Phase 1 — Socle applicatif, Authentification, Accueil & Architecture Modulaire
- #### [NEW] Initialisation projet Expo + TypeScript + Expo Router + NativeWind + TanStack Query + MMKV.
- #### [NEW] `supabase/migrations/001_init.sql` : tables `profiles`, `invite_codes`, `favorites`, `notification_rules`, `push_tokens`, `sent_events` avec politiques RLS strictes.
- #### [NEW] `src/portals/registry.ts` & `app/(tabs)/index.tsx` : page d'accueil avec cartes des 3 portails (Football, Cyclisme, Échecs), bandeau « En direct & Aujourd'hui », recherche universelle et mode « Sans Spoiler ».
- #### [NEW] Écran de connexion simple (code d'invitation entre amis + email lien magique) et synchronisation temps réel des favoris.

---

### Phase 2 — Moteur de Notifications Personnalisées & Pont avec vos Pipelines Existants
- #### [NEW] `supabase/functions/ingest-event/index.ts` : évaluateur générique du DSL de règles (AND/OR, égalité, appartenance, seuils numériques, nationalités) + déduplication + envoi Expo Push (FCM/APNs).
- #### [NEW] `app/(tabs)/notifications.tsx` : éditeur visuel de règles par sport avec **modèles pré-remplis** (*« Clubs français en LDC »*, *« Français top 10 WorldTour »*, *« Joueurs français aux échecs »*) + constructeur personnalisé + plages horaires silencieuses.
- #### [MODIFY] Intégration légère et non-bloquante (optionnelle via secret `APP_WEBHOOK_URL` / `APP_WEBHOOK_SECRET`, sans casser `ntfy`) dans :
  - `Camelbaggy/coupes-europe` (`direct_clubs.py`, `notification_jour.py`) : émission des événements live (coup d'envoi, but, but annulé, fin) et soirées terminées.
  - `Camelbaggy/courses-cyclistes` (`notify.py`) : émission des résultats d'étape/course et top 10.
  - `Camelbaggy/Echecs` (`run_pipeline.py`) : émission des nouveaux résultats de rondes/tournois.

---

### Phase 3 — Portail Football (100 % Natif)
Consomme `https://camelbaggy.github.io/coupes-europe/` et `https://camelbaggy.github.io/donnees-football/` :
- #### [NEW] `src/portals/football/api.ts` : lecture `soirees/index.json`, `soirees/<date>.json`, `clubs/`, `etat_championnats.json`, `championnats/<ligue>/`, `internationales/index.json` et historiques.
- #### [NEW] Écrans natifs :
  - **Hub Football** : onglets Coupes d'Europe, Championnats (L1, L2, PL, Liga, Bundesliga…), Internationales (CdM, Euro, LdN, CdM Clubs).
  - **Fiche Match** : score, couleurs d'équipes (portage de la logique `couleurs.py`), timeline des buts/cartons, statistiques & xG Opta, compositions & notes joueurs, résumé IA/déterministe.
  - **Classements & Fiches Clubs / Sélections / Joueurs** avec bouton « Suivre » (favori + règle rapide).

---

### Phase 4 — Portail Cyclisme (100 % Natif)
Consomme `https://camelbaggy.github.io/courses-cyclistes/` et `https://camelbaggy.github.io/courses-cyclistes-archives/` :
- #### [NEW] `src/portals/cycling/api.ts` : lecture `data/seasons.json`, `data/index.json`, `data/races/<id>.json`, `data/ranking.json`, `data/riders-<annee>.json` et archives à la demande.
- #### [NEW] Écrans natifs :
  - **Hub Cyclisme** : dernières étapes (`latest`), calendrier en cours/à venir filtrable (WorldTour, ProSeries, FDJ United Series, .1/.2), victoires françaises.
  - **Fiche Course & Étape** : classements d'étape et général, maillots distinctifs, écarts, meilleur Français, résumé IA, parcours.
  - **Classement UCI & Fiches Coureurs** : palmarès de la saison, meilleurs résultats, historique multi-saisons.

---

### Phase 5 — Portail Échecs (100 % Natif)
Consomme `https://camelbaggy.github.io/Echecs/` + API publique Lichess pour le direct :
- #### [NEW] `src/portals/chess/api.ts` & `src/portals/chess/pgn.ts` : lecture `tournois/index.json`, `tournois/<id>.json`, `fide/classement.json`, `historique/index.json`, `joueurs/index.json` + flux Lichess Broadcasts en direct.
- #### [NEW] Écrans natifs :
  - **Hub Échecs** : circuit OTB en cours/récent + archives filtrables par catégorie (`fide`, `super`, `europe`, `france`) et année.
  - **Fiche Tournoi** : classement par ronde, résultats des Français, parties en direct.
  - **Visionneuse de Partie Native** : échiquier vectoriel fluide (navigation coup par coup + geste balayage), barre d'évaluation Stockfish, courbe de probabilité de gain, pendules, marqueurs de tournants, résumé déterministe.
  - **Classement FIDE mensuel** (Monde / France / Femmes / Juniors en Standard, Rapide, Blitz) & **Fiches Joueurs** (parcours, stats, photo Wikidata).

---

### Phase 6 — Widgets Natifs & Suivi en Direct (Live Activities / Notifs Enrichies)
- #### [NEW] `supabase/functions/live-feed/index.ts` : agrégation rapide des favoris multi-sports (< 10 Ko, cache 30 s).
- #### [NEW] `src/widgets/android/` : widget natif Android (`react-native-android-widget`) en 3 tailles (S/M/L) + mise à jour périodique (`WorkManager`) + notifications enrichies en direct via **Notifee**.
- #### [NEW] `targets/widget-ios/` : extension SwiftUI **WidgetKit** (tailles Small/Medium/Large) + **ActivityKit** (Dynamic Island & écran verrouillé) synchronisée via App Groups et push APNs.

---

## Stratégie de vérification

### Tests automatisés
- **Logique métier & DSL de règles** : tests unitaires Jest/Vitest sur l'évaluateur de règles de notifications (vérification de critères combinés, anti-doublon, mode sans spoiler), les parseurs JSON des 3 sports, le parseur PGN et la parité des couleurs d'équipe.
  - `npm test` (dans `sport-hub-mobile/`)
  - `deno test supabase/functions/` (tests des Edge Functions Supabase)
- **Non-régression des pipelines existants** :
  - Exécution des suites de tests Python existantes (`python3 -m py_compile ...` et `--test` sur `coupes-europe`, `courses-cyclistes`, `Echecs`) pour vérifier que l'ajout du webhook est 100 % non-bloquant quand les variables d'environnement sont absentes.
- **Vérification TypeScript & Build** :
  - `npx tsc --noEmit` et `npx expo-doctor`
  - Builds natifs Android (APK) et iOS via **EAS Build** (`eas build --profile preview`).

### Vérification manuelle
1. **Installation réelle** sur téléphone Android (APK) et iPhone (TestFlight / dev build) avec au moins 2 comptes utilisateurs distincts (vous + 1 ami) pour confirmer l'isolation des favoris et des règles de notifications.
2. **Test bout-en-bout d'une règle composée** : création de la règle *« Équipes françaises en Ligue des champions »*, simulation d'un événement webhook `ingest-event` (un match avec club français + un match sans club français) → vérification que seul l'utilisateur concerné reçoit la notification, et une seule fois.
3. **Test des widgets & du direct** : placement du widget sur l'écran d'accueil, vérification du rafraîchissement et du deep link au clic ; simulation d'un but en direct pour valider la mise à jour de la notification enrichie (Android) / Live Activity (iOS).
4. **Test hors-ligne** : passage en mode avion après chargement des index → vérification que l'accueil, les classements et les dernières fiches consultées restent accessibles.
