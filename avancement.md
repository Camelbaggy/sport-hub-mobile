# Avancement du projet — Sport Hub Mobile

Ce document suit l'avancement des 6 phases définies dans [`PLAN.md`](./PLAN.md) ainsi que la **méthode d'exécution Orchestrator + sous-agents Hydrogen** à respecter pour chaque phase.

---

## Vue d'ensemble des phases

| Phase | Périmètre | Statut |
|---|---|---|
| **Phase 1** | Socle applicatif, Authentification, Accueil & Architecture Modulaire | ✅ Terminée |
| **Phase 2** | Moteur de Notifications Personnalisées & Pont avec les Pipelines Existants | ✅ Terminée |
| **Phase 3** | Portail Football (100 % Natif) | ✅ Terminée |
| **Phase 4** | Portail Cyclisme (100 % Natif) | ✅ Terminée |
| **Phase 5** | Portail Échecs (100 % Natif) | ✅ Terminée |
| **Phase 6** | Widgets Natifs & Suivi en Direct (Android Glance/Notifee + iOS WidgetKit/ActivityKit) | ✅ Terminée |

---

## Méthode d'exécution obligatoire (Modèle Orchestrator + Sous-agents Hydrogen)

Chaque phase doit être conduite selon cette organisation afin d'optimiser à la fois la qualité architecturale, la vitesse d'exécution et le coût en tokens :

### 1. Rôle de l'Orchestrator (agent principal)
- **Conception & contrats** : lire `PLAN.md` et `avancement.md`, définir les interfaces TypeScript / SQL / API avant tout code afin d'éviter toute divergence entre modules.
- **Découpage en étapes parallèles** : diviser la phase en lots indépendants (**étape 0** recherche/infra, **étape 1** cœur métier/données/UI, **étape 2** écrans/navigation/tests).
- **Périmètres strictement disjoints** : chaque sous-agent lancé en parallèle ne doit toucher qu'un sous-dossier dédié (ex. `supabase/`, `src/store/`, `src/portals/`, `src/ui/`, `app/(tabs)/`, `src/__tests__/`) pour éliminer tout conflit de fichiers.
- **Supervision & arbitrage** : contrôler les retours des sous-agents, stopper/réattribuer rapidement un sous-agent bloqué si nécessaire, et nettoyer les sous-agents inactifs en fin de phase.
- **Validation finale & livraison** : exécuter systématiquement la suite de vérifications avant chaque commit/push :
  - `npm run typecheck` (`tsc --noEmit`, mode `strict: true`)
  - `npm test` (tests unitaires Jest)
  - `npx expo-doctor`
  - Tests Edge Functions (`deno test supabase/functions/`) et non-régression Python (`py_compile` / `--test`) à partir de la Phase 2.
  - Mise à jour de `avancement.md`.

### 2. Règle d'allocation des sous-agents Hydrogen (rapport qualité/coût en tokens)
- **`flash_lite`** (économique, rapide) :
  - Recherche lecture seule dans les dépôts existants (inspection des schémas JSON réels, règle **zéro hallucination**).
  - Migrations SQL et documentation (`supabase/migrations/`, `README.md`).
  - Composants UI atomiques (`src/ui/`).
  - Tests unitaires ciblés (`src/__tests__/`).
- **`flash`** (équilibré, fiable sur logique multi-fichiers) :
  - Initialisation et configuration outillage (Expo, NativeWind, Metro, Babel, Jest, EAS).
  - Couches critiques d'état, persistance, authentification et synchronisation temps réel (`src/store/`).
  - Parseurs et clients de données multi-sources (`src/portals/`).
  - Écrans complexes, navigation Expo Router et intégration des composants (`app/`).
  - Edge Functions critiques (`ingest-event`, `live-feed`) et moteur DSL de notifications.

---

## Détail de la Phase 1 — Terminée ✅

### Organisation exécutée
La Phase 1 a été réalisée en 3 vagues de sous-agents Hydrogen en parallèle :
1. **Étape 0** :
   - *JSON Data Schema Researcher* (`flash_lite`) : inspection des fichiers JSON réels dans `donnees-football`, `courses-cyclistes` et `Echecs`.
   - *Expo Project Scaffolder* (`flash`) : initialisation Expo SDK 52 + TypeScript + Expo Router + NativeWind v4 + TanStack Query + MMKV + EAS.
   - *Supabase Migration Engineer* (`flash_lite`) : création de `supabase/migrations/001_init.sql` et `supabase/README.md`.
2. **Étape 1** :
   - *Store & Supabase Auth Engineer* (`flash`) : `src/store/` (MMKV, TanStack Query, Supabase + SecureStore, Auth, Préférences, Favoris Realtime).
   - *Sport Portals Architect* (`flash`) : `src/portals/` (contrat `SportPortal`, registre extensible, clients JSON réels Football/Cyclisme/Échecs).
   - *UI Design System Engineer* (`flash_lite`) : `src/ui/` (thème sombre, `Card`, `Badge`, `SpoilerText`, `PortalIcon`, `EmptyState`).
3. **Étape 2** :
   - *App Screens & Navigation Engineer* (`flash`) : `app/_layout.tsx`, `app/(auth)/*`, `app/(tabs)/*`, et alignement des 3 pages d'entrée des portails (`app/football/index.tsx`, `app/cycling/index.tsx`, `app/chess/index.tsx`).
   - *Unit Test Engineer* (`flash_lite`) : `src/__tests__/mmkv.test.ts` et `src/__tests__/portals.test.ts`.

### Travail accompli
- **Socle projet** : `package.json`, `app.json` (scheme `sporthub://`, Android `com.camelbaggy.sporthub`), `eas.json` (profil `preview` APK Android), `tsconfig.json` (`strict: true`), `tailwind.config.js`, `babel.config.js`, `metro.config.js`, `jest.config.js`, `.env.example`, `.gitignore`.
- **Backend Supabase (`supabase/migrations/001_init.sql`)** :
  - 6 tables : `profiles`, `invite_codes`, `favorites`, `notification_rules`, `push_tokens`, `sent_events` (contrainte unique anti-doublon `(event_key, user_id)`).
  - Politiques RLS strictes sur l'ensemble des tables.
  - Triggers `handle_updated_at` et `handle_new_user`.
  - RPC sécurisées `validate_invite_code` et `redeem_invite_code`.
  - Publication Supabase Realtime activée pour `favorites`, `notification_rules` et `profiles`.
- **Architecture modulaire (`src/portals/`)** :
  - Registre extensible (`registry.ts`) pré-enregistrant Football, Cyclisme et Échecs.
  - Clients JSON branchés sur les schémas réels vérifiés (`etat_championnats.json`, `internationales/index.json`, `courses-cyclistes/data/index.json`, `data/riders-2026.json`, `Echecs/tournois/index.json`, `joueurs/index.json`).
  - Recherche universelle insensible aux accents (`normalizeText`).
- **Store & Authentification (`src/store/`)** :
  - Cache persistant MMKV (avec fallback mémoire pour Node/Jest/Web) + TanStack Query.
  - Connexion par code d'invitation + lien magique (`sporthub://auth/callback`) + mode aperçu hors-ligne.
  - Préférences synchronisées (Mode Sans Spoiler global et par sport, Ne pas déranger, portails actifs) et favoris temps réel.
- **Interface & Navigation (`app/` & `src/ui/`)** :
  - Écrans d'authentification (`login`, `callback`), onglets principaux (`Accueil`, `Recherche`, `Alertes`, `Réglages`) et écrans d'entrée des 3 portails (`football`, `cycling`, `chess`).

### Vérifications validées en Phase 1
- `npm run typecheck` (`tsc --noEmit`) : **0 erreur**
- `npm test` (`jest`) : **2 suites / 9 tests passés**
- `npx expo-doctor` : **18/18 vérifications réussies**

---

## Détail de la Phase 2 — Terminée ✅

### Organisation exécutée
La Phase 2 a été réalisée en 3 vagues de sous-agents Hydrogen en parallèle sur des périmètres strictement disjoints :
1. **Étape 0** :
   - *Pipeline Webhook Researcher* (`flash_lite`) : inspection lecture seule de `courses-cyclistes/notify.py`, `Echecs/run_pipeline.py` et des structures JSON réelles.
   - *Notifications Infra Scaffolder* (`flash`) : installation de `expo-notifications` (`~0.29.14`) et `expo-device` (`~7.0.3`), configuration `app.json` et installation de Deno `2.9.8`.
2. **Étape 1** :
   - *Supabase Edge Function Engineer* (`flash`) : `supabase/functions/ingest-event/` (`dsl.ts`, `expoPush.ts`, `index.ts`, `index.test.ts`, `deno.json`) et mise à jour de `supabase/README.md`.
   - *Notifications Client & Store Engineer* (`flash`) : `src/notifications/` (`types.ts`, `dsl.ts`, `push.ts`, `index.ts`) et `src/store/notifications.tsx` (`NotificationsProvider` + `useNotifications`, Realtime + fallback MMKV).
   - *Cycling & Chess Webhook Integrator* (`flash`) : ponts webhook légers et non-bloquants dans `courses-cyclistes/notify.py` et `Echecs/run_pipeline.py`, plus guide prêt à l'emploi `docs/webhooks-coupes-europe.md` pour `Camelbaggy/coupes-europe` (dépôt non monté dans l'environnement).
3. **Étape 2** :
   - *Notifications UI & Editor Engineer* (`flash`) : branchement de `NotificationsProvider` dans `app/_layout.tsx` et éditeur visuel complet de règles dans `app/(tabs)/notifications.tsx`.
   - *Notifications Unit Test Engineer* (`flash_lite`) : `src/__tests__/notifications.test.ts` couvrant le moteur DSL et tous les presets des 3 portails.

### Travail accompli
- **Edge Function `supabase/functions/ingest-event/`** :
  - Authentification webhook temps constant (`X-Webhook-Secret` ou `Authorization: Bearer`).
  - Évaluateur DSL complet (`all`/`any` récursif, `eq`, `neq`, `in`, `includes`, `lte`, `gte`, `lt`, `gt`, chemins pointés sur tableaux d'objets `teams.country`, normalisation accents/casse).
  - Gestion DND (plage normale, passage minuit, exception live `dnd_allow_live_exceptions`) et mode Sans Spoiler (règle / profil global / par sport).
  - Anti-doublon strict sur `sent_events(event_key, user_id)` (`23505` ignoré sans double envoi).
  - Livraison Expo Push par lots de 100 max avec désactivation automatique des tokens `DeviceNotRegistered`.
- **Couche cliente & Éditeur visuel (`src/notifications/`, `src/store/notifications.tsx`, `app/(tabs)/notifications.tsx`)** :
  - CRUD complet des règles synchronisées en Realtime avec Supabase (et persistance locale MMKV en mode aperçu hors-ligne).
  - Éditeur visuel 3 onglets (**Mes règles**, **Modèles** en 1 clic, **Historique** des alertes avec respect du mode Sans Spoiler) et modale constructeur dynamique par critères.
  - Enregistrement du token Expo Push + canal Android `sport-alerts`.
- **Ponts webhooks pipelines existants** :
  - `Camelbaggy/coupes-europe` (`notify.py`, `direct_clubs.py`, `notification_jour.py`) : émission optionnelle `kickoff`, `goal`, `goal_cancelled`, `fulltime` si `APP_WEBHOOK_URL` et `APP_WEBHOOK_SECRET` sont définis (zéro impact sur `ntfy`).
  - `Camelbaggy/courses-cyclistes/notify.py` : émission optionnelle `stage_result`, `french_top10`, `french_win` si `APP_WEBHOOK_URL` et `APP_WEBHOOK_SECRET` sont définis (zéro impact sur `ntfy`).
  - `Camelbaggy/Echecs/run_pipeline.py` : émission optionnelle sur diff `round_start`, `game_result`, `eval_swing` (`>= 300 cp`).

### Vérifications validées en Phase 2
- `npm run typecheck` (`tsc --noEmit`) : **0 erreur**
- `npm test` (`jest`) : **3 suites / 22 tests passés**
- `npx expo-doctor` : **18/18 vérifications réussies**
- `deno test --config supabase/functions/deno.json supabase/functions/` : **9/9 tests passés**
- `python3 -m py_compile` (`coupes-europe`, `courses-cyclistes`, `Echecs`) + `direct_clubs.py --test` + `notification_jour.py --test` : **OK**

---

## Détail de la Phase 3 — Terminée ✅

### Organisation exécutée
La Phase 3 a été réalisée en 3 vagues de sous-agents en parallèle sur des périmètres strictement disjoints :
1. **Étape 0** :
   - *Coupes Europe Schema Researcher* : inspection lecture seule des schémas JSON réels (`soirees/index.json`, `soirees/<date>.json`, `clubs/index.json`, `clubs/<id>.json`, `clubs/programme.json`, `clubs/europe.json`) et de la logique exacte de `couleurs.py`.
   - *Donnees Football Schema Researcher* : inspection lecture seule de `etat_championnats.json`, `championnats/saisons.json`, `championnats/<ligue>/<saison>/`, `championnats/clubs/`, `internationales/index.json`, `internationales/<comp>/<edition>/` et `internationales/fiches/`.
2. **Étape 1** :
   - Contrat TypeScript partagé défini par l'Orchestrator (`src/portals/football/types.ts`).
   - *Football Data & Colors Engineer* : portage 1:1 de `couleurs.py` (`src/portals/football/colors.ts`), client JSON multi-sources (`src/portals/football/api.ts`) et enrichissement de la recherche universelle (`src/portals/football/index.ts`).
   - *Football UI Components Engineer* : composants natifs dédiés (`src/portals/football/components/` : `TeamBadge.tsx`, `MatchCard.tsx`, `StandingsTable.tsx`, `FollowEntityButton.tsx`).
3. **Étape 2** :
   - *Football Hub & Navigation Engineer* : `app/football/_layout.tsx` et Hub Football complet 3 onglets dans `app/football/index.tsx`.
   - *Football Match & Entity Screens Engineer* : écrans natifs `app/football/match/[id].tsx`, `app/football/club/[id].tsx`, `app/football/selection/[code].tsx` et `app/football/player/[id].tsx`.
   - *Football Unit Test Engineer* : `src/__tests__/footballColors.test.ts` et `src/__tests__/footballApi.test.ts`.

### Travail accompli
- **Couche données & couleurs (`src/portals/football/`)** :
  - `types.ts` : types TypeScript stricts calqués sur les schémas réels de `coupes-europe` et `donnees-football`.
  - `colors.ts` : portage exact de `couleurs.py` (CIELAB D65 `deltaE76`, contraste WCAG 2.1, détection de conflit `< 25.0` sans jamais modifier le domicile, génération de bordure et d'encre contrastée `>= 4.5` sur fonds sombres).
  - `api.ts` : clients typés pour Coupes d'Europe (`soirees/`, `clubs/`, `programme.json`), Championnats (`saisons.json`, `index.json`, `<date>.json`, `programme.json`, `clubs/espn-<id>.json`), Internationales (`index.json`, `<comp>/<edition>/`, `classements.json`, `fiches/selections/`, `fiches/joueurs/`), résolution unifiée de match (`findMatchByContext`) et de club (`fetchClubUnified`), conversion drapeaux (`flagCodeToEmoji`) et deep links (`buildMatchDeepLink`).
  - `index.ts` : recherche universelle enrichie avec les clubs européens (`clubs/index.json` → `/football/club/<id>`).
- **Composants natifs Football (`src/portals/football/components/`)** :
  - `TeamBadge`, `MatchCard` (couleurs d'équipe, mode Sans Spoiler, buteurs, TAB), `StandingsTable` (zones colorées LDC/playoff/relégation, mise en avant FR/favoris), `FollowEntityButton` (favori + création d'alerte 1-clic dans `useNotifications`).
- **Écrans natifs (`app/football/`)** :
  - **Hub Football** (`index.tsx`) : 3 onglets (**Coupes d'Europe**, **Championnats** 6 majeurs + 7 secondaires, **Internationales**) avec sous-vues Matchs/Soirées, Classements/Groupes, Programme, focus clubs français et prise en charge des paramètres de deep link (`?tab=`, `?league=`, `?competition=`, `?date=`).
  - **Fiche Match** (`match/[id].tsx`) : scoreboard aux couleurs calculées par `resolveMatchColors`, partage deep link `sporthub://football/match/...`, mode Sans Spoiler avec révélation locale, onglets **Résumé & Timeline** (résumé IA/déterministe, Homme du match, événements chronologiques), **Stats & xG** (`Match`/`1ère MT`/`2ème MT`, badge Opta, barres comparatives, momentum) et **Compositions** (formations, notes colorées, tiroir de facteurs/stats par joueur).
  - **Fiches Club (`club/[id].tsx`), Sélection (`selection/[code].tsx`) & Joueur (`player/[id].tsx`)** : bouton « Suivre » (favori + alerte rapide), forme récente, classements, matchs, effectif groupé par poste, stats et extrait Wikipédia.

### Vérifications validées en Phase 3
- `npm run typecheck` (`tsc --noEmit`) : **0 erreur**
- `npm test` (`jest`) : **5 suites / 49 tests passés**
- `npx expo-doctor` : **18/18 vérifications réussies**

---

## Détail de la Phase 4 — Terminée ✅

### Organisation exécutée
La Phase 4 a été réalisée en 3 vagues de sous-agents en parallèle sur des périmètres strictement disjoints :
1. **Étape 0** :
   - *Courses Cyclistes Schema Researcher* : inspection lecture seule des 225 fichiers réels dans `courses-cyclistes/data/` (`seasons.json`, `index.json`, `index-2027.json`, `ranking.json`, `riders-2026.json`, `races/*.json`) et des conventions d'affichage (`index.html`).
   - *Courses Cyclistes Archives Researcher* : inspection lecture seule de `courses-cyclistes-archives/data/archives/` (`index.json`, saisons `2009`–`2025`, `carrieres/<lettre>.json`, compaction des clés `null` dans les archives).
2. **Étape 1** :
   - Contrat TypeScript partagé défini par l'Orchestrator (`src/portals/cycling/types.ts`).
   - *Cycling Data & API Engineer* : client JSON multi-sources live + archives (`src/portals/cycling/api.ts`) et mise à jour du module portail (`src/portals/cycling/index.ts`).
   - *Cycling UI Components Engineer* : composants natifs dédiés (`src/portals/cycling/components/` : `CategoryBadge.tsx`, `JerseyBadge.tsx`, `RaceCard.tsx`, `ResultsTable.tsx`, `FollowCyclingButton.tsx`).
3. **Étape 2** :
   - *Cycling Hub & Navigation Engineer* : `app/cycling/_layout.tsx` et Hub Cyclisme complet 4 onglets dans `app/cycling/index.tsx`.
   - *Cycling Race & Rider Screens Engineer* : écrans natifs `app/cycling/race/[id].tsx` et `app/cycling/rider/[id].tsx`.
   - *Cycling Unit Test Engineer* : `src/__tests__/cyclingApi.test.ts` (26 tests couvrant formatage, drapeaux, catégories, maillots, deep links, live/archives et résilience réseau).

### Travail accompli
- **Couche données live & archives (`src/portals/cycling/`)** :
  - `types.ts` : types stricts calqués sur les schémas réels de `courses-cyclistes` et `courses-cyclistes-archives` (compatibles avec les clés `null` explicites du live et les clés omises des archives compactées).
  - `api.ts` : fetchers multi-saisons (`fetchLiveSeasons`, `fetchArchiveIndex`, `fetchAllAvailableSeasons`, `fetchSeasonIndex`, `fetchRaceDetail` avec fallback live → archive, `fetchRanking`, `fetchRidersSeason`, `fetchRiderCareer`, `fetchRiderUnified`), palettes officielles de catégories (`WT`, `Pro`, `FDJ`, `.1`, `.2`, `Champ.`), maillots distinctifs (`gc`, `points`, `mountain`, `youth`), formatage temps/écarts/rangs/étapes/drapeaux (ISO-2 + UCI-3 + historiques) et deep links `sporthub://cycling/...`.
  - `index.ts` : prise en charge de `status: 'in_progress'`, deep links vers l'étape sur `latest`, recherche universelle courses & coureurs.
- **Composants natifs Cyclisme (`src/portals/cycling/components/`)** :
  - `CategoryBadge`, `JerseyBadge` (jaune, vert, à pois rouges, blanc), `RaceCard` (statuts, progression étapes, mode Sans Spoiler), `ResultsTable` (modes `time` / `points` / `teams`, pagination « Voir tout », mise en avant FR & favoris, section repliable DNF/DNS/OTL/DSQ) et `FollowCyclingButton` (favori + alerte 1-clic sur `coureur`).
- **Écrans natifs (`app/cycling/`)** :
  - **Hub Cyclisme** (`index.tsx`) : sélecteur de saisons live & archives (`2027` → `2009`), 4 onglets (**Dernières**, **Calendrier** filtrable par catégorie/statut/recherche + classement FDJ United Series, **Victoires FR**, **Classement UCI** avec filtre « Français uniquement » et delta de rang), prise en charge des paramètres deep link (`?tab=`, `?season=`, `?category=`).
  - **Fiche Course & Étape** (`race/[id].tsx`) : sélecteur d'étapes (`Général final`, `Prol.`, `É1..N`), maillots distinctifs cliquables, mode Sans Spoiler avec révélation locale, parcours ASO (distance, dénivelé, profil, cols, secteurs pavés), focus Français (`french_highlights`), résumé IA, sous-onglets de classements (`Étape`, `Général`, `Points`, `Montagne`, `Jeune`, `Équipes`) et partage deep link.
  - **Fiche Coureur** (`rider/[id].tsx`) : rang & points UCI, bouton « Suivre » (favori + alerte 1-clic), KPIs de saison, résultats de la saison & meilleurs résultats UCI, et historique de carrière multi-saisons (`courses-cyclistes-archives/data/archives/carrieres/`) dépliable par année.

### Vérifications validées en Phase 4
- `npm run typecheck` (`tsc --noEmit`) : **0 erreur**
- `npm test` (`jest`) : **6 suites / 75 tests passés**
- `npx expo-doctor` : **18/18 vérifications réussies**

---

## Détail de la Phase 5 — Terminée ✅

### Organisation exécutée
La Phase 5 a été réalisée en 3 vagues de sous-agents en parallèle sur des périmètres strictement disjoints :
1. **Étape 0** :
   - *Echecs JSON Schema Researcher* : inspection lecture seule des fichiers réels dans `Echecs/` (`tournois/index.json` + 34 tournois, `historique/index.json` + 245 archives `historique/t/`, `fide/classement.json`, `joueurs/index.json` + 4 731 fiches joueurs `<fide_id>.json`).
   - *Echecs Frontend & Lichess Researcher* : inspection lecture seule de `index.html` et des scripts Python (`lichess.py`, `pgn.py`, `analyse.py`, `fide.py`, `joueurs.py`, `agents_flash.py`) pour les endpoints Lichess Broadcasts, la formule de probabilité de gain Stockfish, les seuils de tournants et les conventions d'affichage.
2. **Étape 1** :
   - Contrat TypeScript partagé défini par l'Orchestrator (`src/portals/chess/types.ts`).
   - *Chess PGN & Board Engine Engineer* : moteur d'échiquier légal, parseur PGN multi-parties et calculs Stockfish (`src/portals/chess/pgn.ts`).
   - *Chess Data & Lichess API Engineer* : client JSON `Echecs` + archives + flux Lichess Broadcasts en direct (`src/portals/chess/api.ts`) et mise à jour du module portail (`src/portals/chess/index.ts`).
   - *Chess Native UI Components Engineer* : composants natifs dédiés (`src/portals/chess/components/` : `ChessBoardSvg.tsx`, `EvalBar.tsx`, `WinProbChart.tsx`, `TitleBadge.tsx`, `ChessCategoryBadge.tsx`, `TournamentCard.tsx`, `GameRowCard.tsx`, `FollowChessButton.tsx`).
3. **Étape 2** :
   - *Chess Hub & FIDE Rankings Engineer* : `app/chess/_layout.tsx` et Hub Échecs complet 3 onglets dans `app/chess/index.tsx`.
   - *Chess Detail Screens Engineer* : écrans natifs `app/chess/tournament/[id].tsx`, `app/chess/game/[id].tsx` (visionneuse de partie) et `app/chess/player/[id].tsx`.
   - *Chess Unit Test Engineer* : `src/__tests__/chessPgn.test.ts` et `src/__tests__/chessApi.test.ts` (40 tests couvrant le moteur d'échiquier, PGN, Stockfish, filtres Lichess, fusion live/archives et résilience réseau).

### Travail accompli
- **Moteur PGN, échiquier & calculs Stockfish (`src/portals/chess/pgn.ts`)** :
  - Moteur légal 8×8 complet (`parseFen`, `buildBoardSnapshots`) supportant UCI et fallback SAN avec désambiguïsation, clouages, roques (`O-O`/`O-O-O`), prise en passant et promotions.
  - Parseur PGN multi-parties (`parsePgnGame`, `parsePgnMulti`) gérant en-têtes échappés, exclusion des variantes `(...)`, commentaires `[%eval]` (cp et mat `#N`) et pendules `[%clk]`.
  - Formule Lichess/Stockfish (`computeWinPercent`), formatage français des évaluations (`formatEval`) et pendules (`formatClock`), classification des erreurs (`gaffe` / `erreur` / `imprecision`) et suivi des pendules par coup (`getLastKnownClocks`).
- **Couche données `Echecs` + Lichess en direct (`src/portals/chess/api.ts`, `index.ts`)** :
  - Fusion dédupliquée `tournois/index.json` + `historique/index.json`, fallback automatique `tournois/<id>.json` → `historique/t/<id>.json`.
  - Flux public Lichess Broadcasts (`fetchLiveBroadcastsTop` avec filtre `estLiveMajeur`, `fetchLichessBroadcastDetail`, `fetchLichessRoundPgn`, `fetchLiveTournamentMerged` fusionnant classements/rondes statiques et parties en direct).
  - Helpers de catégories (`fide`, `super`, `europe`, `france`), titres FIDE, drapeaux ISO/FIDE/UK, photos Wikimedia Commons (`normalizeWikimediaPhotoUrl`) et deep links `sporthub://chess/...`.
- **Composants natifs & Échiquier vectoriel (`src/portals/chess/components/`)** :
  - `ChessBoardSvg` (SVG natif `react-native-svg` avec coordonnées, surbrillance dernier coup, retournement et balayage gauche/droite `PanResponder`), `EvalBar` verticale, `WinProbChart` interactive avec marqueurs de tournants et curseur de demi-coup, `TitleBadge`, `ChessCategoryBadge`, `TournamentCard`, `GameRowCard` et `FollowChessButton` (favori + alerte 1-clic dans `useNotifications`).
- **Écrans natifs (`app/chess/`)** :
  - **Hub Échecs** (`index.tsx`) : 3 onglets (**Circuit OTB** avec bandeau Lichess en direct, recherche, filtres catégorie & année et archives paginées ; **Classement FIDE** Monde/France/Femmes/Juniors × Classique/Rapide/Blitz ; **Français** parties récentes & Top 10 France), prise en charge des deep links (`?tab=`, `?category=`, `?year=`).
  - **Fiche Tournoi** (`tournament/[id].tsx`) : rafraîchissement direct 30 s si en cours, bouton Suivre + partage deep link, onglets **Rondes & Parties** (filtre Français), **Classement** et **Français**.
  - **Visionneuse de Partie Native** (`game/[id].tsx`) : auto-retournement sur les joueurs français, mode Sans Spoiler avec révélation locale, lecture auto 900 ms, polling direct 30 s, 3 sous-onglets (**Échiquier** avec barre Stockfish, pendules/Zeitnot, ouverture/ECO, tournants cliquables et résumé déterministe ; **Analyse** avec courbe cliquable, précision/ACPL/erreurs et gestion du temps ; **Coups** en 2 colonnes).
  - **Fiche Joueur** (`player/[id].tsx`) : photo Wikidata circulaire avec repli initiales, bouton Suivre, 3 cartes Elo + rangs FIDE, KPIs carrière, résultats majeurs filtrables, bilan analysé Blancs/Noirs, parties récentes, palmarès Wikidata et extrait Wikipédia FR.

### Vérifications validées en Phase 5
- `npm run typecheck` (`tsc --noEmit`) : **0 erreur**
- `npm test` (`jest`) : **8 suites / 115 tests passés**
- `npx expo-doctor` : **18/18 vérifications réussies**

---

## Détail de la Phase 6 — Terminée ✅

### Organisation exécutée
La Phase 6 a été réalisée en 3 vagues de sous-agents en parallèle sur des périmètres strictement disjoints :
1. **Étape 0** :
   - *Phase 6 Infra Scaffolder* : `npm ci`, installation de Deno `2.9.8`, `react-native-android-widget@0.17.2` (compatible Expo SDK 52) et `@notifee/react-native@9.1.8`, configuration `app.json` (3 widgets Android S/M/L + `NSSupportsLiveActivities` & App Group iOS `group.com.camelbaggy.sporthub`).
2. **Étape 1** :
   - Contrat TypeScript partagé défini par l'Orchestrator (`src/widgets/types.ts` + barrel `src/widgets/index.ts`).
   - *Live-Feed Edge Function Engineer* : `supabase/functions/live-feed/` (`aggregator.ts`, `index.ts`, `index.test.ts`) et documentation dans `supabase/README.md`.
   - *Android Widgets & Notifee Engineer* : client agrégé & cache MMKV (`src/widgets/client.ts`), widgets Android S/M/L (`src/widgets/android/SportHubWidgets.tsx`), gestionnaire de tâches & rafraîchissement (`src/widgets/android/widgetTaskHandler.tsx`) et notifications persistantes silencieuses Notifee (`src/widgets/android/liveNotification.ts`).
   - *iOS WidgetKit & ActivityKit Engineer* : extension SwiftUI complète dans `targets/widget-ios/` (`expo-target.config.js`, `Models.swift`, `SportHubWidget.swift`, `SportHubLiveActivity.swift`, `WidgetBundle.swift`, `README.md`) et pont TypeScript `src/widgets/ios/bridge.ts`.
3. **Étape 2** :
   - *App Widgets & Settings Engineer* : branchement du gestionnaire de widgets, des deep links Notifee et de la synchronisation automatique des préférences/favoris dans `app/_layout.tsx`, plus section « Widgets & Suivi en direct » dans `app/(tabs)/settings.tsx`.
   - *Widgets Unit Test Engineer* : `src/__tests__/widgets.test.ts` (19 tests couvrant la sélection S/M/L, le mode Sans Spoiler, le cache MMKV, le client `live-feed`, la déduplication Notifee et le pont iOS App Group / ActivityKit).

### Travail accompli
- **Edge Function `supabase/functions/live-feed/`** :
  - Agrégation parallèle fail-soft des 3 portails (GitHub Pages `donnees-football`, `coupes-europe`, `courses-cyclistes`, `Echecs` + Lichess Broadcasts en direct) avec cache mémoire **30 s** (`Cache-Control: private, max-age=30`).
  - Priorisation intelligente (`live + favori` > `live` > `à venir + favori` > `terminé + favori` > `à venir` > `terminé`) avec matching insensible aux accents/casse.
  - Respect strict du mode **Sans Spoiler** global ou par sport (`value: null` et sous-titre sans fuite de score/vainqueur) et compaction stricte **< 10 Ko UTF-8** (`LIVE_FEED_MAX_BYTES = 10_000`).
  - Support authentification Supabase JWT (`profiles` + `favorites`) et mode aperçu anonyme via paramètres d'URL.
- **Widgets Android Natifs & Notifications Enrichies (`src/widgets/android/`, `src/widgets/client.ts`)** :
  - 3 tailles natives `react-native-android-widget` (`SportHubSmall` 2×2, `SportHubMedium` 4×2, `SportHubLarge` 4×4) au thème sombre avec pastille *LIVE*, respect du mode Sans Spoiler, rafraîchissement périodique et deep links directs `OPEN_URI` (`sporthub://...`).
  - Notifications enrichies persistantes via `@notifee/react-native` (`sport-live-ongoing` + `sport-live-silent`), déduplication persistante MMKV par `eventKey` (aucune double vibration), mise à jour silencieuse (`onlyAlertOnce`) et bouton d'action rapide « Ouvrir ».
- **Extension iOS WidgetKit & ActivityKit (`targets/widget-ios/`, `src/widgets/ios/bridge.ts`)** :
  - Widgets SwiftUI Small/Medium/Large + Live Activities (Dynamic Island & écran verrouillé) pour Football (couleurs, score, minute, buteur), Échecs (barre Stockfish, pendules) et Cyclisme (étape, leader, meilleur Français), synchronisés via App Group `group.com.camelbaggy.sporthub` et prêts pour EAS iOS / APNs `liveactivity`.
- **Intégration App (`app/_layout.tsx`, `app/(tabs)/settings.tsx`)** :
  - Synchronisation automatique des widgets à chaque changement de préférences (Sans Spoiler, portails actifs) ou de favoris, routage des deep links Notifee, et section dédiée dans **Réglages** (statut du cache, rafraîchissement manuel des widgets et test du suivi en direct).

### Vérifications validées en Phase 6
- `npm run typecheck` (`tsc --noEmit`) : **0 erreur**
- `npm test` (`jest`) : **9 suites / 134 tests passés**
- `npx expo-doctor` : **18/18 vérifications réussies**
- `deno test --no-lock --config supabase/functions/deno.json supabase/functions/` : **16/16 tests passés** (9 `ingest-event` + 7 `live-feed`)

---

## Bilan du projet
Les **6 phases** définies dans [`PLAN.md`](./PLAN.md) sont terminées et validées. Prochaines étapes de déploiement terrain :
1. Déployer les Edge Functions Supabase (`supabase functions deploy ingest-event` et `supabase functions deploy live-feed`).
2. Générer l'APK Android signé via EAS Build (`eas build --platform android --profile preview`) et tester sur appareil réel (widgets S/M/L, notifications enrichies Notifee, règles push et mode hors-ligne).


