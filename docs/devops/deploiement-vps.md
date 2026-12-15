# Déploiement sur le VPS

## Vue d'ensemble

Un merge dans `main` déclenche le workflow CD. Celui-ci rejoue la CI et les
scans de sécurité, construit et publie les deux images sur GHCR, puis le job
`deploy` se connecte au VPS en SSH et met l'application à jour.

```text
merge dans main
   └─ CD : ci → security → publish (GHCR)
        └─ deploy : scp du compose + deploy.sh, puis ssh deploy.sh <SHA>
             └─ docker compose pull && up -d
                  └─ contrôle /api/health depuis le serveur, puis depuis Internet
```

Le serveur ne reconstruit rien : il déploie l'image exacte que la CI a
construite et que Trivy a scannée. C'est le principe « build once, deploy
anywhere » — ce qui a été testé est ce qui est mis en ligne.

## La version déployée est un SHA, pas un tag de branche

`docker-compose.prod.yml` référence les images par `${IMAGE_TAG}`, et le job
`deploy` passe `github.sha`. Le tag `main` existe aussi sur GHCR mais il est
*mutable* : deux `docker pull` à deux moments différents ne donnent pas la même
image. Avec le SHA :

- `grep IMAGE_TAG /opt/absences/.env` dit exactement quelle version tourne ;
- le retour arrière est une seule commande, sans ambiguïté.

## Architecture sur le serveur

| Service | Image | Ports |
|---|---|---|
| `frontend` | `...-frontend:<sha>` | `80:8080` — seul service exposé |
| `backend` | `...-backend:<sha>` | aucun : joignable uniquement via Nginx |
| `db` | `postgres:16` | aucun : volume `postgres_data` |

Le navigateur appelle `/api/*` sur la même origine ; Nginx retire le préfixe et
relaie vers `backend:8000`. Le port 8000 n'est donc jamais exposé, ce qui est
cohérent avec UFW qui n'ouvre que 22, 80 et 443.

## Configuration du serveur

| Élément | Valeur |
|---|---|
| Hôte | `169.58.238.239` (Ubuntu 24.04 LTS) |
| Compte de déploiement | `deploy`, sans `sudo`, membre du groupe `docker` |
| Dossier applicatif | `/opt/absences` |
| Secrets de production | `/opt/absences/.env`, `chmod 600`, jamais versionné |
| Accès GHCR | `docker login ghcr.io` avec un PAT `read:packages` |

Les étapes détaillées de préparation du serveur sont dans le journal local
`vps-commandes.local.md`, qui n'est pas publié.

## Secrets GitHub (Settings → Secrets and variables → Actions)

| Secret | Contenu |
|---|---|
| `VPS_HOST` | adresse IP du serveur |
| `VPS_USER` | `deploy` |
| `VPS_SSH_KEY` | clé privée Ed25519 dédiée à Actions, sans passphrase |
| `VPS_KNOWN_HOSTS` | sortie de `ssh-keyscan -t ed25519 <IP>` |

`VPS_KNOWN_HOSTS` n'est pas une formalité : sans empreinte connue, il faudrait
désactiver la vérification de l'hôte et le runner enverrait ses commandes à
n'importe quel serveur répondant à cette adresse.

Aucun secret de l'application (mot de passe PostgreSQL, clé JWT) n'est stocké
sur GitHub : ils ne vivent que dans le `.env` du serveur.

## Le déploiement échoue si l'application ne répond pas

`scripts/deploy.sh` interroge `/api/health` pendant 60 secondes après le
démarrage des conteneurs, et sort en erreur avec les derniers logs si l'API
reste muette. Le job GitHub refait ensuite l'appel **depuis Internet**, ce qui
valide aussi le pare-feu et la publication du port 80.

Un `docker compose up -d` qui rend la main ne prouve rien : un conteneur peut
démarrer puis mourir en boucle.

## Retour arrière

```bash
ssh deploy@169.58.238.239
cd /opt/absences
./deploy.sh <SHA-precedent>     # SHA lisible dans l'historique du workflow CD
```

Le script réécrit `IMAGE_TAG` dans `.env`, retélécharge l'image correspondante
et revérifie `/api/health`. Voir [delivery-rollback.md](delivery-rollback.md)
pour les précautions liées au schéma de base de données.

## Points de vigilance

- **Expiration du PAT GHCR** : le jour où il expire, `docker pull` échoue avec
  `denied`. Refaire le `docker login` sur le serveur.
- **Pas de sauvegarde de base à ce jour.** Le volume `postgres_data` survit aux
  déploiements, mais aucune copie n'est prise : prévu après la version 1.1.0.
- **Migrations de schéma** : les tables sont créées au démarrage par
  `create_tables()`. Un retour arrière ne défait pas un changement de schéma.
