# Guide Supabase - Sport Hub Mobile (Phase 1)

Ce guide explique comment configurer et appliquer le schéma de base de données Supabase pour **Sport Hub Mobile** dans un projet Supabase (Free Tier), créer vos premiers codes d'invitation et configurer l'application Expo.

---

## 1. Application de la Migration SQL

1. Connectez-vous à votre tableau de bord [Supabase Dashboard](https://app.supabase.com).
2. Sélectionnez votre projet (ou créez un nouveau projet gratuit).
3. Rendez-vous dans le menu **SQL Editor** dans la barre latérale gauche.
4. Créez une nouvelle requête ("New query").
5. Copiez-collez l'intégralité du contenu du fichier [`migrations/001_init.sql`](file:///home/antigravity/Camelbaggy/sport-hub-mobile/supabase/migrations/001_init.sql).
6. Cliquez sur **Run** pour exécuter le script.

Ce script va créer :
- L'extension `pgcrypto`.
- Les 6 tables principales : `profiles`, `invite_codes`, `favorites`, `notification_rules`, `push_tokens`, `sent_events`.
- Les index de performance et d'unicité.
- Les fonctions et déclencheurs (`handle_updated_at`, création automatique du profil utilisateur via `auth.users`).
- Les fonctions RPC sécurisées `validate_invite_code` et `redeem_invite_code`.
- Les politiques RLS (Row Level Security) strictes sur l'ensemble des tables.
- L'activation de Supabase Realtime pour `profiles`, `favorites` et `notification_rules`.

---

## 2. Création de Votre Premier Code d'Invitation

Puisque la table `invite_codes` est protégée contre l'accès public direct, vous pouvez insérer des codes d'invitation directement depuis le **SQL Editor** de Supabase :

```sql
-- Insérer un code d'invitation valide 5 fois
insert into public.invite_codes (code, label, max_uses, expires_at)
values ('SPORTHUB2026', 'Accès bêta testeurs VIP', 5, now() + interval '30 days');

-- Ou un code à usage unique
insert into public.invite_codes (code, label, max_uses)
values ('BETA-ALEX', 'Invitation personnelle', 1);
```

---

## 3. Configuration des Variables d'Environnement (`.env`)

À la racine de votre projet React Native / Expo (`/home/antigravity/Camelbaggy/sport-hub-mobile/`), créez ou mettez à jour votre fichier `.env` :

```env
EXPO_PUBLIC_SUPABASE_URL=https://votre-projet.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=votre-cle-anon-publique-ici
```

Vous trouverez ces informations dans le tableau de bord Supabase sous **Project Settings > API**.

---

## 4. Configuration de l'URL de Redirection Auth (Deep Linking)

Pour que l'authentification par lien magique (Magic Link) ou OAuth redirige correctement l'utilisateur vers votre application mobile Expo :

1. Dans le tableau de bord Supabase, allez dans **Authentication > URL Configuration**.
2. Dans **Site URL**, définissez l'URL de base ou votre schéma personnalisé.
3. Dans **Redirect URLs**, ajoutez votre URL de redirection personnalisée :
   ```text
   sporthub://auth/callback
   ```
4. Assurez-vous que votre configuration Expo (`app.json` / `app.config.js`) prend en charge le schéma `sporthub`.
