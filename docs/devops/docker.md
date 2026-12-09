# Conteneurisation Docker

## Backend

`backend/Dockerfile` utilise `python:3.12-alpine`, installe les mises à jour
système Alpine, crée un utilisateur non-root `app` (UID 10001), installe les
dépendances Python puis copie le code FastAPI. Le serveur démarre avec Uvicorn
sur `0.0.0.0:8000`.

Le Dockerfile a deux cibles :

- `runtime` (par défaut) : image de production, sans outils de test ;
- `test` : ajoute `requirements-dev.txt` (`pytest`, `httpx`). La CI l'utilise
  pour lancer les tests dans le conteneur.

Compose choisit la cible avec la variable `BACKEND_TARGET` (`runtime` si elle
n'est pas définie) :

```powershell
$env:BACKEND_TARGET = "test"
docker compose up -d --build
docker compose exec backend pytest
```

`backend/.dockerignore` exclut les environnements virtuels, caches Python,
fichiers `.env`, artefacts de tests et fichiers Git.

## Frontend multi-stage

Le stage `build` utilise `node:24-bookworm-slim` :

1. `package.json` et `package-lock.json` sont copiés séparément ;
2. `npm ci` installe exactement le lockfile ;
3. le code est copié ;
4. `npm run build` produit `dist`.

Le stage final utilise `nginx/nginx-unprivileged:1.31.10-alpine-slim`.
Les paquets Alpine sont mis à jour avec `apk upgrade --no-cache` pendant une
étape temporaire `USER root`, puis l'image revient à l'UID non-root `101`.
Seuls `dist` et `nginx.conf` sont copiés dans l'image finale. `node_modules`
et les outils de build n'y sont pas présents.

`frontend/.dockerignore` exclut notamment `node_modules`, `dist`, les fichiers
`.env`, les logs, `.git` et les fichiers de développement.

## Compose

`docker-compose.yml` définit `db`, `backend` et `frontend`. Le service frontend
appartient au profil `frontend` :

```powershell
docker compose --profile frontend up -d --wait
```

Le backend dépend du healthcheck PostgreSQL et possède son propre healthcheck
sur `/health`. Le frontend dépend du backend healthy et son healthcheck Nginx
vérifie la page servie sur le port interne 8080.

Variables attendues par Compose :

- `POSTGRES_PASSWORD` ;
- `JWT_SECRET_KEY` ;
- `SEED_PASSWORD`.

Elles sont documentées dans `.env.example`. Les valeurs réelles ne doivent pas
être commitées.

## Commandes utiles

```powershell
docker compose --profile frontend config --quiet
docker compose --profile frontend build
docker compose --profile frontend up -d --wait
docker compose --profile frontend ps
docker compose --profile frontend down
```

Le dernier arrêt ne supprime pas le volume PostgreSQL.

URLs disponibles :

- `http://localhost:5173` : frontend ;
- `http://localhost:8000/health` : santé FastAPI directe ;
- `http://localhost:5173/api/health` : santé via reverse proxy ;
- `http://localhost:8000/docs` : documentation OpenAPI.
