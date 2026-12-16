# Résultats et validation

Ce document distingue les résultats fournis par les exécutions validées des
vérifications qui restent à refaire lors d'une nouvelle Pull Request.

## Backend

| Contrôle | Résultat documenté |
|---|---|
| Tests SQLite | 135 réussis |
| Tests PostgreSQL | 135 réussis |
| Total des exécutions de tests | 270 réussies |
| FastAPI `/health` | Opérationnel |
| PostgreSQL | Opérationnel |
| Tables attendues | Vérifiées par CI |

## Frontend

| Contrôle | Résultat documenté |
|---|---|
| `npm ci` | Réussi |
| ESLint | Réussi |
| Build Vite | Réussi |
| Construction Docker | Réussie |
| Audit npm initial | 0 vulnérabilité |
| Nginx | UID 101 |
| Reverse proxy | Fonctionnel |

## Infrastructure

| Contrôle | Résultat documenté |
|---|---|
| Services Docker | Frontend, backend et PostgreSQL healthy |
| `/health` | Retourne `status: ok` |
| `/api/health` | Retourne `status: ok` |
| `/docs` | Documentation FastAPI disponible |

## GitHub Actions et GHCR

| Élément | Résultat documenté |
|---|---|
| Pull Request backend | #10 intégrée |
| Pull Request frontend | #11, 13 checks réussis |
| Commit de fusion | `6c60fdc` |
| CD | 7 jobs réussis en 9 min 22 s |
| GHCR | Images backend et frontend publiées |
| Frontend | Tags `develop` et SHA présents |
| Security frontend | Succès au commit `d63a61f` |

Ces résultats proviennent des exécutions communiquées pour le projet. Les
captures d'écran réelles peuvent être ajoutées ici :

```text
docs/devops/evidence/github-actions-ci.png
docs/devops/evidence/github-actions-security.png
docs/devops/evidence/github-actions-cd.png
docs/devops/evidence/ghcr-images.png
docs/devops/evidence/docker-desktop.png
```

Les chemins ci-dessus sont des emplacements prévus et ne constituent pas des
captures existantes.

## Limites et prochaines validations

- finaliser les fonctionnalités métier frontend ;
- intégrer l'authentification JWT côté frontend ;
- ajouter des tests unitaires frontend ;
- vérifier effectivement les protections lors d'une nouvelle Pull Request ;
- valider la politique stricte sur `main` ;
- faire revoir les risques résiduels par l'équipe ;
- tester le rollback sur le VPS (`./deploy.sh <SHA precedent>`) ;
- relever les métriques de la soutenance : nombre de déploiements réussis,
  durée de la CI, pannes rencontrées ;
- mettre en place les sauvegardes `pg_dump` et tester une restauration ;
- ajouter un nom de domaine et HTTPS.
