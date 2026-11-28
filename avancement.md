# Avancement du projet — Sport Hub Mobile

Ce document suit l'avancement des 6 phases définies dans [`PLAN.md`](./PLAN.md) ainsi que la **méthode d'exécution Orchestrator + sous-agents Hydrogen** à respecter pour chaque phase.

---

## Vue d'ensemble des phases

| Phase | Périmètre | Statut |
|---|---|---|
| **Phase 1** | Socle applicatif, Authentification, Accueil & Architecture Modulaire | ✅ Terminée |
| **Phase 2** | Moteur de Notifications Personnalisées & Pont avec les Pipelines Existants | ✅ Terminée |
| **Phase 3** | Portail Football (100 % Natif) | ⏳ À faire |
| **Phase 4** | Portail Cyclisme (100 % Natif) | ⏳ À faire |
| **Phase 5** | Portail Échecs (100 % Natif) | ⏳ À faire |
| **Phase 6** | Widgets Natifs & Suivi en Direct (Android Glance/Notifee + iOS WidgetKit/ActivityKit) | ⏳ À faire |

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

## Prochaine étape : Phase 3
- Portail Football 100 % natif (`src/portals/football/` et `app/football/`) consommant `coupes-europe` et `donnees-football` : Hub Football (Coupes d'Europe, Championnats, Internationales), Fiche Match détaillée, Classements et Fiches Clubs / Sélections / Joueurs.
