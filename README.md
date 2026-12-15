# Gestion des absences

[![CI](https://github.com/KedrebeogoDeogratias/gestion-des-absences/actions/workflows/ci.yml/badge.svg)](https://github.com/KedrebeogoDeogratias/gestion-des-absences/actions/workflows/ci.yml)
[![CD](https://github.com/KedrebeogoDeogratias/gestion-des-absences/actions/workflows/cd.yml/badge.svg)](https://github.com/KedrebeogoDeogratias/gestion-des-absences/actions/workflows/cd.yml)

Projet universitaire de Master 1 Informatique consacré à la gestion des
absences, avec une API FastAPI, une interface React/Vite, PostgreSQL, Docker,
GitHub Actions et un déploiement automatique sur un VPS.

## À quoi sert l'application

Un établissement y suit la présence de ses étudiants :

- **Admin** : créer les cours et les comptes, inscrire les étudiants ;
- **Enseignant** : ouvrir une séance et faire l'appel (présent / absent / retard) ;
- **Étudiant** : consulter ses absences, cours par cours.

## Application en ligne

<http://169.58.238.239>

Comptes de démonstration (le mot de passe est celui défini dans `SEED_PASSWORD`
sur le serveur) :

| Rôle | Email |
|---|---|
| Admin | `admin@demo.fr` |
| Enseignant | `prof@demo.fr` |
| Étudiant | `etudiant@demo.fr` |

## Documentation DevOps

- [Architecture technique](docs/devops/architecture.md)
- [Conteneurisation Docker](docs/devops/docker.md)
- [Stratégie Git](docs/devops/git-workflow.md)
- [CI/CD](docs/devops/ci-cd.md)
- [Déploiement sur le VPS](docs/devops/deploiement-vps.md)
- [Sécurité DevSecOps](docs/devops/security.md)
- [Livraison et rollback](docs/devops/delivery-rollback.md)
- [Validation et résultats](docs/devops/validation.md)

## Lancer le projet en local

Copier `.env.example` en `.env` et renseigner les trois valeurs, puis :

```powershell
docker compose --profile frontend up -d --wait
```

Créer les comptes de démonstration :

```powershell
docker compose exec backend python -m app.seed
```

Arrêt des conteneurs sans supprimer le volume PostgreSQL :

```powershell
docker compose --profile frontend down
```

URLs principales :

- Frontend : `http://localhost:5173`
- API directe : `http://localhost:8000/health`
- API via le reverse proxy : `http://localhost:5173/api/health`
- Documentation interactive de l'API : `http://localhost:8000/docs`

## Architecture

Trois services Docker :

- `frontend` : application React/Vite compilée puis servie par Nginx non-root ;
- `backend` : API FastAPI ;
- `db` : PostgreSQL 16 avec le volume `postgres_data`.

Le navigateur n'appelle jamais l'API directement : il demande `/api/*` à Nginx,
qui retire le préfixe et relaie vers le backend. `/api/health` devient donc
`/health`. Le frontend utilise le même chemin relatif en local et en
production ; en développement, le proxy de Vite joue le rôle de Nginx.

## Images Docker et déploiement

Le CD publie deux images après réussite des contrôles :

- `ghcr.io/kedrebeogodeogratias/gestion-des-absences-backend`
- `ghcr.io/kedrebeogodeogratias/gestion-des-absences-frontend`

Chaque image reçoit le SHA complet du commit et le tag de branche `develop` ou
`main`. Un merge dans `main` déclenche ensuite le déploiement automatique sur
le VPS : le serveur télécharge l'image correspondant au SHA du commit — celle
que la CI a testée et que Trivy a scannée — puis le workflow vérifie que
`/api/health` répond depuis Internet.

Retour arrière : `./deploy.sh <SHA-precedent>` sur le serveur, voir
[Livraison et rollback](docs/devops/delivery-rollback.md).

## Limites actuelles

- Aucune sauvegarde automatique de la base de données n'est encore en place.
- Le site est servi en HTTP ; le nom de domaine et HTTPS restent à ajouter.
- Aucun script `npm test` n'est configuré : la CI du frontend repose sur
  ESLint, le build Vite et des smoke tests HTTP.
