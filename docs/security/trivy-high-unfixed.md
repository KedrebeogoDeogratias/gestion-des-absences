# Vulnérabilités HIGH sans correctif connu

Ce document explique comment le projet traite les vulnérabilités que Trivy
signale dans les images Docker backend et frontend.

## Politique par branche

| Vulnérabilité | `feature/*`, `develop` | `main` |
|---|---|---|
| CRITICAL (avec ou sans correctif) | bloquante | bloquante |
| HIGH avec correctif | bloquante | bloquante |
| HIGH sans correctif | avertissement | bloquante, sauf si acceptée |

La règle est appliquée par l'action
[`.github/actions/trivy-scan`](../../.github/actions/trivy-scan/action.yml),
utilisée par `security.yml` et `cd.yml`. Pour une Pull Request, la branche prise
en compte est la branche cible : une PR `release/*` vers `main` suit donc la
règle de `main`.

## Que faire quand le scan bloque ?

1. Ouvrir le résumé du job ou ses logs : chaque CVE bloquante y est listée
   avec le paquet, la version installée et la version corrigée.
2. **S'il existe un correctif** : reconstruire l'image (l'image de base est
   peut-être déjà corrigée) ou mettre à jour la dépendance concernée.
3. **S'il n'existe aucun correctif** : vérifier si la CVE est exploitable dans
   le projet. Si ce n'est pas le cas, l'accepter (voir ci-dessous). Sinon,
   changer d'image de base ou retirer le paquet.

## Accepter une CVE

Les CVE acceptées sont listées dans
[`accepted-cves.yaml`](accepted-cves.yaml), **une entrée par CVE** :

```yaml
vulnerabilities:
  - id: CVE-2025-12345
    statement: >-
      Paquet util-linux non utilisé par l'API. Aucun correctif Alpine.
      Responsable : <nom>.
    expired_at: 2027-03-01
```

- `statement` : pourquoi le risque est acceptable, et qui en est responsable ;
- `expired_at` : date de réévaluation. Après cette date, la CVE redevient
  bloquante.

L'ajout se fait par Pull Request, pour que la décision soit relue. Une CVE
acceptée disparaît du contrôle bloquant mais **reste visible** dans le rapport
complet (`*-full.json`), conservé 30 jours comme artefact.

Comme l'acceptation se fait CVE par CVE, une nouvelle vulnérabilité HIGH sans
correctif bloquera toujours `main`, même si d'autres CVE ont déjà été acceptées.

## Historique

### Backend

L'image `python:3.12-slim` (Debian 13) contenait 47 HIGH sans correctif, toutes
dans des paquets système non utilisés par l'API (util-linux, ncurses, sqlite,
systemd, perl), ce qui bloquait la release `1.0.0` vers `main`. Le backend
utilise désormais `python:3.12-alpine` : le scan Trivy local de cette image ne
relève aucune HIGH ni CRITICAL.

### Frontend

Le scan Trivy de l'image frontend construite depuis le commit `ad1ab50` a
signalé 3 CRITICAL et 83 HIGH avec correctif dans l'ancienne image
`nginxinc/nginx-unprivileged:1.29.4-alpine`. Les CRITICAL connues étaient :

- `brotli-libs` `1.2.0-r0`, corrigé en `1.2.1-r0` ;
- `libcrypto3` et `libssl3` `3.5.5-r0`, corrigés en `3.5.6-r0`.

Le Dockerfile frontend utilise désormais la base officielle
`nginx/nginx-unprivileged:1.31.10-alpine-slim` et exécute `apk upgrade --no-cache`
dans le stage final avant de restaurer l'UID non-root 101. La reconstruction et
le Security Scan ont réussi au commit `d63a61f`.
