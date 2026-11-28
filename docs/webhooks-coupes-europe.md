# Intégration Webhook Sport Hub — `Camelbaggy/coupes-europe`

> [!NOTE]
> Le dépôt `Camelbaggy/coupes-europe` n'était pas monté dans le workspace lors de la mise en place des ponts webhook de la Phase 2. Ce document fournit le module Python prêt à copier/coller ainsi que les points d'intégration pour `direct_clubs.py`, `notification_jour.py` et les workflows GitHub Actions.

---

## Principes de conception

1. **100 % optionnel et non-bloquant** : si `APP_WEBHOOK_URL` ou `APP_WEBHOOK_SECRET` est vide ou absent, l'envoi retourne immédiatement `False` sans erreur ni appel réseau.
2. **Zéro régression sur `ntfy` et le pipeline** : tous les appels HTTP utilisent uniquement la bibliothèque standard Python (`json`, `os`, `urllib.request`) avec `timeout=10`, protégés par `try ... except Exception`.
3. **Anti-doublon strict** : chaque événement possède une clé déterministe `event_key` stockée par Supabase (`sent_events`) pour éviter toute alerte en double lors d'une relance de workflow.
4. **Compatibilité Sans Spoiler** : chaque événement fournit `spoiler_safe_title` et `spoiler_safe_body` sans score ni résultat final.

---

## Contrat JSON attendu (`POST APP_WEBHOOK_URL`)

En-têtes HTTP :
- `Content-Type: application/json`
- `X-Webhook-Secret: <APP_WEBHOOK_SECRET>`

Payload :

```json
{
  "events": [
    {
      "event_key": "foot:ucl:2050132:goal:2-1",
      "sport": "football",
      "event_type": "goal",
      "title": "PSG 2 – 1 Arsenal (67')",
      "body": "But de Ousmane Dembélé (67') — Ligue des champions.",
      "spoiler_safe_title": "PSG – Arsenal (Ligue des champions)",
      "spoiler_safe_body": "Événement en direct dans PSG – Arsenal.",
      "deep_link": "sporthub://football/match/2050132",
      "is_live": true,
      "attributes": {
        "competition": "ucl",
        "teams": {
          "country": ["FRA", "ENG"]
        },
        "equipe": ["PSG", "Arsenal"],
        "phase": "finale"
      }
    }
  ]
}
```

### Correspondance exacte avec le schéma Football (`src/portals/football/index.ts`)

| Champ | Type | Valeurs / Format |
|---|---|---|
| `event_type` | `string` | `"kickoff"` \| `"goal"` \| `"goal_cancelled"` \| `"fulltime"` |
| `sport` | `string` | `"football"` |
| `deep_link` | `string` | `f"sporthub://football/match/{match_id}"` |
| `is_live` | `boolean` | `true` pour `kickoff`, `goal`, `goal_cancelled` ; `false` pour `fulltime` |
| `attributes.competition` | `string` | Code compétition normalisé : `"ucl"`, `"uel"`, `"uecl"`, `"fl1"`, `"pl"`, `"cdm"`, `"euro"`, etc. |
| `attributes.teams.country` | `string[]` | Codes pays ISO3 des deux équipes (ex. `["FRA", "ENG"]`) — utilisé par la règle `teams.country includes "FRA"` |
| `attributes.equipe` | `string[]` | Noms / libellés des deux équipes (ex. `["PSG", "Arsenal"]`) — utilisé par la règle `equipe eq/in ...` |
| `attributes.phase` | `string` | `"poules"` ou `"finale"` |

---

## Module Python prêt à copier/coller (`app_webhook.py`)

Créer le fichier `app_webhook.py` à la racine de `Camelbaggy/coupes-europe` (ou copier les fonctions directement dans un module utilitaire partagé) :

```python
#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Pont webhook léger et non-bloquant vers Sport Hub Mobile (Python stdlib uniquement)."""

from __future__ import annotations

import json
import os
import urllib.request


def _normalize_phase(raw_phase: str | None) -> str:
    """Normalise la phase vers 'poules' ou 'finale' pour les règles Sport Hub."""
    txt = (raw_phase or "").strip().lower()
    if any(k in txt for k in ("poule", "group", "league", "ligue", "journée", "journee")):
        return "poules"
    if any(k in txt for k in ("finale", "final", "quart", "demi", "huitième", "huitieme", "barrage", "knockout", "playoff")):
        return "finale"
    return "poules"


def build_football_event(
    *,
    event_type: str,
    match_id: str | int,
    competition: str,
    home_team: str,
    away_team: str,
    home_country: str = "",
    away_country: str = "",
    phase: str = "poules",
    score: str = "",
    minute: str = "",
    detail: str = "",
    competition_label: str = "",
) -> dict:
    """Construit un événement Football conforme au contrat ingest-event de Sport Hub."""
    mid = str(match_id).strip()
    comp = (competition or "ucl").strip().lower()
    comp_label = competition_label or comp.upper()
    norm_phase = _normalize_phase(phase)
    pair = f"{home_team} – {away_team}"

    countries = [c.strip().upper() for c in (home_country, away_country) if c and c.strip()]
    teams_list = [t.strip() for t in (home_team, away_team) if t and t.strip()]

    score_clean = (score or "").strip().replace(" ", "")
    minute_suffix = f" ({minute})" if minute else ""
    is_live = event_type in ("kickoff", "goal", "goal_cancelled")

    if event_type == "kickoff":
        event_key = f"foot:{comp}:{mid}:kickoff"
        title = f"Coup d'envoi : {pair}"
        body = f"{pair} vient de commencer ({comp_label})."
        spoiler_body = f"Coup d'envoi de {pair} ({comp_label})."
    elif event_type == "goal":
        score_tag = score_clean or minute or "live"
        event_key = f"foot:{comp}:{mid}:goal:{score_tag}"
        score_txt = f" {score}" if score else ""
        title = f"But ! {home_team}{score_txt} {away_team}{minute_suffix}".strip()
        body = detail or f"But dans {pair} ({comp_label}){minute_suffix}."
        spoiler_body = f"Nouvel événement en direct dans {pair} ({comp_label})."
    elif event_type == "goal_cancelled":
        score_tag = score_clean or minute or "var"
        event_key = f"foot:{comp}:{mid}:goal_cancelled:{score_tag}"
        title = f"But annulé : {pair}{minute_suffix}"
        body = detail or f"But annulé après VAR dans {pair} ({comp_label})."
        spoiler_body = f"Mise à jour en direct dans {pair} ({comp_label})."
    elif event_type == "fulltime":
        score_tag = score_clean or "ft"
        event_key = f"foot:{comp}:{mid}:fulltime:{score_tag}"
        title = f"Fin du match : {home_team} {score} {away_team}".replace("  ", " ").strip()
        body = detail or f"Score final ({comp_label}) : {home_team} {score} {away_team}.".replace("  ", " ")
        spoiler_body = f"Fin du match : {pair} (résumé disponible)."
    else:
        event_key = f"foot:{comp}:{mid}:{event_type}"
        title = f"{pair} ({comp_label})"
        body = detail or f"Mise à jour de {pair}."
        spoiler_body = f"Mise à jour de {pair} ({comp_label})."

    return {
        "event_key": event_key,
        "sport": "football",
        "event_type": event_type,
        "title": title,
        "body": body,
        "spoiler_safe_title": f"{pair} ({comp_label})",
        "spoiler_safe_body": spoiler_body,
        "deep_link": f"sporthub://football/match/{mid}",
        "is_live": is_live,
        "attributes": {
            "competition": comp,
            "teams": {
                "country": countries,
            },
            "equipe": teams_list,
            "phase": norm_phase,
        },
    }


def send_app_webhooks(events: list[dict]) -> bool:
    """Envoie les événements vers Sport Hub si configuré. 100 % optionnel et non-bloquant."""
    webhook_url = os.environ.get("APP_WEBHOOK_URL", "").strip()
    webhook_secret = os.environ.get("APP_WEBHOOK_SECRET", "").strip()
    if not webhook_url or not webhook_secret or not events:
        return False

    try:
        req = urllib.request.Request(
            webhook_url,
            data=json.dumps({"events": events}, ensure_ascii=False).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "X-Webhook-Secret": webhook_secret,
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            print(f"[WEBHOOK] {len(events)} événement(s) football envoyé(s) (HTTP {resp.status}).")
            return True
    except Exception as e:
        print(f"[WEBHOOK] Échec non-bloquant : {e}")
        return False
```

---

## Intégration dans les scripts existants

### 1. `direct_clubs.py` (suivi en direct : `kickoff`, `goal`, `goal_cancelled`, `fulltime`)

Importer les helpers et accumuler les événements détectés lors de la comparaison entre l'état précédent et le nouvel état live, puis appeler `send_app_webhooks(webhook_events)` juste après (ou en parallèle de) l'envoi `ntfy`, sans modifier le comportement de `ntfy` :

```python
import app_webhook

# À chaque transition détectée sur un match suivi (ex. dans la boucle de polling) :
webhook_events = []

# Exemple 1 : Coup d'envoi (statut passe de "à venir" à "en cours")
webhook_events.append(
    app_webhook.build_football_event(
        event_type="kickoff",
        match_id=match_id,
        competition=comp_code,           # ex: "ucl", "uel", "uecl"
        home_team=home_name,
        away_team=away_name,
        home_country="FRA" if home_fr else home_country,
        away_country="FRA" if away_fr else away_country,
        phase=phase_str,
        competition_label=comp_label,
    )
)

# Exemple 2 : But marqué (augmentation du score)
webhook_events.append(
    app_webhook.build_football_event(
        event_type="goal",
        match_id=match_id,
        competition=comp_code,
        home_team=home_name,
        away_team=away_name,
        home_country="FRA" if home_fr else home_country,
        away_country="FRA" if away_fr else away_country,
        phase=phase_str,
        score=f"{score_home}-{score_away}",
        minute=minute_str,
        detail=f"But de {scorer_name} ({minute_str})" if scorer_name else "",
        competition_label=comp_label,
    )
)

# Exemple 3 : But annulé (diminution du score après VAR)
webhook_events.append(
    app_webhook.build_football_event(
        event_type="goal_cancelled",
        match_id=match_id,
        competition=comp_code,
        home_team=home_name,
        away_team=away_name,
        home_country="FRA" if home_fr else home_country,
        away_country="FRA" if away_fr else away_country,
        phase=phase_str,
        score=f"{score_home}-{score_away}",
        minute=minute_str,
        competition_label=comp_label,
    )
)

# Exemple 4 : Fin du match (statut passe à terminé)
webhook_events.append(
    app_webhook.build_football_event(
        event_type="fulltime",
        match_id=match_id,
        competition=comp_code,
        home_team=home_name,
        away_team=away_name,
        home_country="FRA" if home_fr else home_country,
        away_country="FRA" if away_fr else away_country,
        phase=phase_str,
        score=f"{score_home}-{score_away}",
        competition_label=comp_label,
    )
)

# Envoi non-bloquant (sans impact si APP_WEBHOOK_URL/SECRET sont absents)
app_webhook.send_app_webhooks(webhook_events)
```

### 2. `notification_jour.py` (récapitulatif de fin de soirée / matches terminés)

Lorsqu'une soirée européenne passe au statut `complet` (ou que des résultats de clubs français sont consolidés en fin de journée), émettre des événements `fulltime` pour chaque match terminé de la soirée afin de servir de filet de sécurité (la clé déterministe `foot:{comp}:{match_id}:fulltime:{score}` empêche tout doublon si `direct_clubs.py` l'a déjà émis) :

```python
import app_webhook

def publier_webhooks_soiree(soiree: dict) -> bool:
    events = []
    for match in soiree.get("matchs", []):
        if match.get("statut") not in ("Terminé", "termine", "complet", "FT"):
            continue
        events.append(
            app_webhook.build_football_event(
                event_type="fulltime",
                match_id=match["id"],
                competition=match.get("comp", "ucl"),
                home_team=match.get("home", ""),
                away_team=match.get("away", ""),
                home_country="FRA" if match.get("home_fr") else match.get("home_country", ""),
                away_country="FRA" if match.get("away_fr") else match.get("away_country", ""),
                phase=match.get("phase") or match.get("tour") or "poules",
                score=match.get("score", ""),
                competition_label=match.get("comp_nom", ""),
            )
        )
    return app_webhook.send_app_webhooks(events)
```

Appeler `publier_webhooks_soiree(soiree)` dans un bloc `try ... except Exception` juste avant ou après l'envoi `ntfy`, sans modifier la valeur de retour ni lever d'exception vers `ntfy`.

---

## Configuration GitHub Actions (`Camelbaggy/coupes-europe`)

### Secrets à ajouter

Dans **GitHub → `Camelbaggy/coupes-europe` → Settings → Secrets and variables → Actions**, ajouter deux secrets :

| Nom du secret | Valeur |
|---|---|
| `APP_WEBHOOK_URL` | URL de l'Edge Function Supabase, ex. `https://<project-ref>.supabase.co/functions/v1/ingest-event` |
| `APP_WEBHOOK_SECRET` | Secret partagé configuré dans Supabase (`APP_WEBHOOK_SECRET`) |

> [!TIP]
> Ajouter également ces deux mêmes secrets dans `Camelbaggy/courses-cyclistes` et `Camelbaggy/Echecs` et les transmettre dans les blocs `env:` de leurs workflows respectifs (`update.yml`, `collecte_tournois.yml`).

### Exposition dans les workflows (`direct.yml` / `soiree.yml` / `update.yml`)

Ajouter simplement les deux variables d'environnement au step qui exécute `direct_clubs.py` et `notification_jour.py` :

```yaml
      - name: Suivi en direct / Notification soirée
        env:
          PYTHONUNBUFFERED: "1"
          NTFY_TOPIC: ${{ secrets.NTFY_TOPIC }}
          APP_WEBHOOK_URL: ${{ secrets.APP_WEBHOOK_URL }}
          APP_WEBHOOK_SECRET: ${{ secrets.APP_WEBHOOK_SECRET }}
        run: |
          python3 direct_clubs.py
```
