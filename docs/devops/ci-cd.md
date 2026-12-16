# CI/CD GitHub Actions

## Vue d'ensemble

```mermaid
flowchart TD
    F["Push feature/*, release/*, hotfix/* ou Pull Request"] --> CI["ci.yml"]
    F --> SEC["security.yml"]
    F --> FG["flow-guard.yml\nsi PR vers develop/main"]
    CI --> D["Push develop/main"]
    SEC --> D
    D --> RC["cd.yml réutilise CI + Security"]
    RC --> B["Build + scan images exactes"]
    B --> GHCR["Publication backend + frontend sur GHCR"]
    GHCR --> DEP["Deploiement VPS\nsi la branche est main"]
    DEP --> HC["Controle /api/health"]
```

## `ci.yml` — intégration continue

Déclencheurs : push sur `feature/**`, `release/**` et `hotfix/**`, Pull Request
vers `main` ou `develop`, et lancement manuel. Il expose `workflow_call` pour
être réutilisé par `cd.yml`. Les push sur `main` et `develop` ne le déclenchent
pas directement : `cd.yml` l'appelle déjà, ce qui évite une double exécution. Les permissions sont limitées à `contents: read` et la
concurrence utilise `github.workflow_ref` pour éviter qu'un workflow réutilisé
annule son appelant.

### Job backend

`backend-ci` définit `BACKEND_TARGET=test` pour construire la cible `test` du
Dockerfile (qui contient `pytest`). Il vérifie Docker Compose, construit les services, démarre PostgreSQL
et FastAPI, contrôle `/health` et `/openapi.json`, vérifie PostgreSQL et les
cinq tables attendues, puis exécute les tests SQLite et PostgreSQL. Les logs
sont affichés en cas d'échec et l'environnement CI est nettoyé.

### Job frontend

`frontend-ci` est indépendant. Il utilise Node 24, le cache npm et
`frontend/package-lock.json`, puis exécute `npm ci`, `npm run lint`,
`npm run build`, le build Docker, le démarrage du profil frontend, la page
frontend, `/health` et `/api/health`. Le backend y utilise la cible `runtime`,
c'est-à-dire l'image de production.

Aucun test unitaire frontend n'est annoncé : aucun script `npm test` n'existe.

## `security.yml` — DevSecOps

Déclencheurs : les mêmes que `ci.yml` (push sur `feature/**`, `release/**`,
`hotfix/**`, Pull Request vers `main` ou `develop`, lancement manuel et
`workflow_call`). La permission est `contents: read` et les exécutions
utilisent une concurrence propre au workflow.

Les quatre jobs sont indépendants :

1. `dependency-scan` exécute `pip-audit` sur `backend/requirements.txt` et
   `backend/requirements-dev.txt` ;
2. `docker-security-scan` construit l'image backend de production et la scanne ;
3. `frontend-dependency-scan` exécute `npm audit` et archive son JSON ;
4. `frontend-docker-security-scan` construit et scanne l'image frontend.

Les scans Trivy passent tous par l'action réutilisable
`.github/actions/trivy-scan` (aussi utilisée par `cd.yml`). Elle produit un
rapport complet et un rapport de contrôle, les archive comme artefact, puis
applique la politique décrite dans [security.md](security.md). Les erreurs
réelles d'exécution des scanners restent bloquantes.

## `cd.yml` — livraison et déploiement continus

Le workflow est déclenché uniquement par un push sur `develop` ou `main`.
Il réutilise `ci.yml` et `security.yml`, puis le job `publish` attend leur
réussite. Les permissions globales mettent `packages` à `none`; seul `publish`
possède `packages: write`.

Le job construit séparément les images backend (cible `runtime`) et frontend,
génère leurs métadonnées OCI, scanne exactement les images chargées localement
avec `.github/actions/trivy-scan`, s'authentifie avec `GITHUB_TOKEN`, puis
pousse directement les tags SHA et branche. Le login et le push ne s'exécutent
que si toutes les étapes précédentes ont réussi. Aucun rebuild n'est exécuté
entre le scan et le push.

### Job `deploy` — déploiement sur le VPS

Le job `deploy` suit `publish` et ne s'exécute que si la référence est
`refs/heads/main` : `develop` publie ses images mais ne touche pas à la
production. Une concurrence `deploy-production` sans annulation garantit qu'un
seul déploiement tourne à la fois.

Le job installe la clé SSH et le `known_hosts` fournis par les secrets, copie
`docker-compose.prod.yml` et `scripts/deploy.sh` sur le serveur, puis exécute
`deploy.sh` avec le SHA du commit. Le serveur ne reconstruit rien : il
télécharge l'image déjà construite et scannée. Le contrôle final appelle
`/api/health` depuis le runner, donc depuis Internet, ce qui valide aussi le
pare-feu et la publication du port 80. La clé privée est supprimée du runner
en fin de job.

Détails et procédure de retour arrière : [deploiement-vps.md](deploiement-vps.md).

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
