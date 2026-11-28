# Avancement du projet — Sport Hub Mobile

Ce document suit l'avancement des 6 phases définies dans [`PLAN.md`](./PLAN.md) ainsi que la **méthode d'exécution Orchestrator + sous-agents Hydrogen** à respecter pour chaque phase.

---

## Vue d'ensemble des phases

| Phase | Périmètre | Statut |
|---|---|---|
| **Phase 1** | Socle applicatif, Authentification, Accueil & Architecture Modulaire | ✅ Terminée |
| **Phase 2** | Moteur de Notifications Personnalisées & Pont avec les Pipelines Existants | ⏳ À faire |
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

## Prochaine étape : Phase 2
- Évaluateur générique du DSL de règles + déduplication + envoi Expo Push (`supabase/functions/ingest-event/index.ts`) avec tests Deno.
- Éditeur visuel de règles personnalisées dans `app/(tabs)/notifications.tsx` (modèles pré-remplis + constructeur personnalisé).
- Pont webhook léger et non-bloquant (activé uniquement si `APP_WEBHOOK_URL` et `APP_WEBHOOK_SECRET` sont définis) dans `coupes-europe`, `courses-cyclistes` et `Echecs`.
