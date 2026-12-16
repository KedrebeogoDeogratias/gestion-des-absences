#!/usr/bin/env bash
# ============================================================
# Déploiement d'une version sur le VPS
#
# Usage :  ./deploy.sh <sha-ou-tag>
#
# Le script est appelé par le job "deploy" de .github/workflows/cd.yml, mais il
# s'utilise aussi à la main sur le serveur. C'est lui qui sert au retour
# arrière : ./deploy.sh <SHA-precedent> redéploie une version antérieure.
#
# Il échoue si /api/health ne répond pas : un « up -d » qui rend la main ne
# prouve pas que l'application fonctionne.
# ============================================================

set -euo pipefail

TAG="${1:?usage: deploy.sh <sha-ou-tag>}"
APP_DIR="${APP_DIR:-/opt/absences}"

cd "$APP_DIR"

# Inscrire la version dans .env plutôt que de la passer en variable : un
# « docker compose up -d » lancé ensuite à la main sur le serveur utilisera
# exactement la même image, et le fichier documente ce qui est déployé.
if grep -q '^IMAGE_TAG=' .env; then
  sed -i "s|^IMAGE_TAG=.*|IMAGE_TAG=${TAG}|" .env
else
  echo "IMAGE_TAG=${TAG}" >> .env
fi

echo "==> Téléchargement des images (${TAG})"
docker compose pull

echo "==> Démarrage des conteneurs"
docker compose up -d --remove-orphans

# Vérification derrière Nginx, donc sur le chemin réellement emprunté par les
# navigateurs. 30 tentatives espacées de 2 s laissent le temps à PostgreSQL et
# à l'API de devenir « healthy ».
echo "==> Vérification de /api/health"
for _ in $(seq 1 30); do
  if curl -fsS http://127.0.0.1/api/health > /dev/null; then
    echo "==> Déploiement réussi : ${TAG}"
    docker compose ps
    # Supprimer les images devenues inutiles, sinon le disque se remplit
    # d'une image par déploiement.
    docker image prune -f > /dev/null
    exit 0
  fi
  sleep 2
done

echo "==> ÉCHEC : /api/health n'a pas répondu après 60 secondes" >&2
docker compose ps >&2
docker compose logs --tail 50 >&2
exit 1
