# CI/CD GitHub Actions

## Vue d'ensemble

```mermaid
flowchart TD
    F["Push feature/* ou Pull Request"] --> CI["ci.yml"]
    F --> SEC["security.yml"]
    F --> FG["flow-guard.yml\nsi PR vers develop/main"]
    CI --> D["Push develop/main"]
    SEC --> D
    D --> RC["cd.yml réutilise CI + Security"]
    RC --> B["Build + scan images exactes"]
    B --> GHCR["Publication backend + frontend sur GHCR"]
```

## `ci.yml` — intégration continue

Déclencheurs : push sur `main`, `develop` et `feature/**`, Pull Request vers
`main` ou `develop`, et lancement manuel. Il expose `workflow_call` pour être
réutilisé par `cd.yml`. Les permissions sont limitées à `contents: read` et la
concurrence utilise `github.workflow_ref` pour éviter qu'un workflow réutilisé
annule son appelant.

### Job backend

`backend-ci` vérifie Docker Compose, construit les services, démarre PostgreSQL
et FastAPI, contrôle `/health` et `/openapi.json`, vérifie PostgreSQL et les
cinq tables attendues, puis exécute les tests SQLite et PostgreSQL. Les logs
sont affichés en cas d'échec et l'environnement CI est nettoyé.

### Job frontend

`frontend-ci` est indépendant. Il utilise Node 24, le cache npm et
`frontend/package-lock.json`, puis exécute `npm ci`, `npm run lint`,
`npm run build`, le build Docker, le démarrage du profil frontend, la page
frontend, `/health` et `/api/health`.

Aucun test unitaire frontend n'est annoncé : aucun script `npm test` n'existe.

## `security.yml` — DevSecOps

Déclencheurs : push sur les branches principales et feature, Pull Request vers
`main` ou `develop`, lancement manuel et `workflow_call`. La permission est
`contents: read` et les exécutions utilisent une concurrence propre au workflow.

Les quatre jobs sont indépendants :

1. `dependency-scan` exécute `pip-audit` sur `backend/requirements.txt` ;
2. `docker-security-scan` construit et scanne l'image backend ;
3. `frontend-dependency-scan` exécute `npm audit` et archive son JSON ;
4. `frontend-docker-security-scan` construit et scanne l'image frontend.

Chaque analyse Trivy produit un rapport complet JSON, un contrôle HIGH corrigé,
un contrôle CRITICAL et un artefact. Les HIGH sans correctif sont des warnings
sur `feature/*` et `develop`, mais restent soumises à la politique stricte sur
`main`. Les erreurs réelles d'exécution des scanners restent bloquantes.

## `cd.yml` — livraison continue

Le workflow est déclenché uniquement par un push sur `develop` ou `main`.
Il réutilise `ci.yml` et `security.yml`, puis le job `publish` attend leur
réussite. Les permissions globales mettent `packages` à `none`; seul `publish`
possède `packages: write`.

Le job construit séparément les images backend et frontend, génère leurs
métadonnées OCI, scanne exactement les images chargées localement, archive les
rapports, s'authentifie avec `GITHUB_TOKEN`, puis pousse directement les tags
SHA et branche. Aucun rebuild n'est exécuté entre le scan et le push.

## `flow-guard.yml`

Ce workflow s'exécute sur les événements de Pull Request vers `develop` ou
`main`. Son unique job `flow-guard` vérifie la stratégie de branches et publie
un résumé de succès ou d'échec. Il utilise uniquement `contents: read`.

## Contrôles obligatoires

Les sept contrôles configurés pour les protections GitHub sont :

1. Build and test backend ;
2. Build and smoke test frontend ;
3. Validate Git Flow ;
4. Python Dependency Scan ;
5. Docker Image Security Scan ;
6. Frontend npm Dependency Scan ;
7. Frontend Docker Image Security Scan.
