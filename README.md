# Gestion des absences

Projet universitaire de Master 1 Informatique consacré à la gestion des
absences, avec une API FastAPI, une interface React/Vite, PostgreSQL, Docker,
GitHub Actions et une publication des images sur GHCR.

## Documentation DevOps

- [Architecture technique](docs/devops/architecture.md)
- [Conteneurisation Docker](docs/devops/docker.md)
- [Stratégie Git](docs/devops/git-workflow.md)
- [CI/CD](docs/devops/ci-cd.md)
- [Sécurité DevSecOps](docs/devops/security.md)
- [Livraison et rollback](docs/devops/delivery-rollback.md)
- [Validation et résultats](docs/devops/validation.md)

## Architecture locale

Le projet utilise trois services Docker :

- `frontend` : application React/Vite compilée puis servie par Nginx non-root ;
- `backend` : API FastAPI accessible directement sur `localhost:8000` ;
- `db` : PostgreSQL 16 avec le volume `postgres_data` existant.

Le navigateur accède à Nginx sur `http://localhost:5173`. Nginx sert les
fichiers statiques React et transmet `/api/*` au backend en retirant le
préfixe `/api`. Ainsi, `/api/health` est relayé vers `/health`.

Le frontend est placé dans le profil Compose `frontend` afin de préserver les
contrôles backend historiques :

```powershell
docker compose --profile frontend up -d --wait
```

Arrêt des conteneurs sans supprimer le volume PostgreSQL :

```powershell
docker compose --profile frontend down
```

URLs principales :

- Frontend : `http://localhost:5173`
- API directe : `http://localhost:8000/health`
- API via reverse proxy : `http://localhost:5173/api/health`

## Images Docker

Le `frontend/Dockerfile` est multi-stage : Node 24 compile l'application avec
`npm ci` et `npm run build`, puis une image Nginx non-root ne contient que le
contenu `dist` et la configuration du reverse proxy.

Le CI conserve les contrôles backend et ajoute le lint, le build, l'image et
les smoke tests frontend. Security conserve `pip-audit` et Trivy pour le
backend et ajoute l'audit npm et Trivy pour le frontend. Les rapports JSON
sont archivés comme artefacts GitHub Actions.

Le CD publie les deux images après réussite des contrôles :

- `ghcr.io/kedrebeogodeogratias/gestion-des-absences-backend`
- `ghcr.io/kedrebeogodeogratias/gestion-des-absences-frontend`

Chaque image reçoit le SHA complet du commit et le tag de branche `develop` ou
`main`. Cette publication d'images ne constitue pas encore un déploiement sur
un serveur : aucun environnement d'exécution distant n'est configuré.

## Limites actuelles

La page de connexion frontend reste statique. L'authentification JWT et les
appels métier vers FastAPI seront intégrés ultérieurement par l'équipe
frontend. Aucun script `npm test` n'est configuré ; le CI utilise donc ESLint,
le build Vite et des vérifications HTTP.
