# Architecture technique

## Vue d'ensemble

Gestion des absences est une application composée de trois services Docker :

- un frontend React/Vite compilé avec Node.js 24 et servi par Nginx non-root ;
- une API backend FastAPI exécutée avec Python 3.12 ;
- une base PostgreSQL 16 persistée dans le volume Docker `postgres_data`.

```mermaid
flowchart LR
    U["Navigateur"] -->|"localhost:5173"| N["Nginx frontend\nUID 101 - port 8080"]
    N -->|"Fichiers React / SPA fallback"| U
    N -->|"/api/*\npréfixe retiré"| B["Backend FastAPI\nport 8000"]
    U -->|"localhost:8000/docs\naccès direct optionnel"| B
    B -->|"PostgreSQL\nréseau Compose"| D[("PostgreSQL 16\nvolume postgres_data")]
```

## Rôle des services

### Frontend

Le frontend contient actuellement une page de connexion React statique. Le
Dockerfile est multi-stage : Node.js installe les dépendances avec `npm ci` et
produit `dist` avec Vite ; Nginx sert ensuite uniquement les fichiers générés.
L'authentification JWT et les appels métier restent à intégrer par l'équipe
frontend.

### Backend

FastAPI expose les routes métier et la route publique `/health`. Le backend est
accessible directement sur `http://localhost:8000` et sa documentation OpenAPI
sur `http://localhost:8000/docs`.

### PostgreSQL

PostgreSQL 16 stocke les données applicatives. Le service `backend` attend que
PostgreSQL soit healthy avant de démarrer. Les données sont conservées dans le
volume nommé `postgres_data`.

## Réseau et reverse proxy

Les services Compose communiquent par leur nom DNS de service sur le réseau
interne Compose. Nginx utilise `http://backend:8000/` comme upstream. La règle
`/api/` retire le préfixe avant transmission :

```text
/api/health  ->  http://backend:8000/health
```

Le fallback `/index.html` permet la navigation dans une SPA React. Le frontend
est activé par le profil Compose `frontend` afin de préserver les contrôles
backend historiques lorsqu'il n'est pas demandé.

## Ports et persistance

| Élément | Port interne | Port local | Rôle |
|---|---:|---:|---|
| Frontend Nginx | 8080 | 5173 | Interface React et proxy `/api` |
| Backend FastAPI | 8000 | 8000 | API et OpenAPI |
| PostgreSQL | 5432 | non publié | Base accessible au backend |

Le port PostgreSQL n'est pas publié sur l'hôte. Pour préserver les données,
arrêter les services avec `docker compose --profile frontend down`, sans `-v`.
