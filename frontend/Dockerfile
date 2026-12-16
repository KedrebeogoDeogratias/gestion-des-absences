# ============================================================
# Image frontend - build React/Vite puis exécution Nginx
# ============================================================

# Vite 8 nécessite Node 20.19+ ou 22.12+ ; Node 24 LTS convient.
FROM node:24-bookworm-slim AS build

WORKDIR /app

# Only seeded demo credentials are used for the login role shortcuts.
ARG VITE_DEMO_PASSWORD=
ENV VITE_DEMO_PASSWORD=$VITE_DEMO_PASSWORD

# Copier les manifests séparément pour conserver le cache Docker.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# Image Nginx non-root : le serveur écoute sur 8080 dans le conteneur.
FROM nginx/nginx-unprivileged:1.31.10-alpine-slim

# Le runtime officiel utilise l'UID 101. Passer temporairement root permet
# d'appliquer les correctifs Alpine sans modifier l'utilisateur d'exécution.
USER root
RUN apk upgrade --no-cache

COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 8080

# Restaurer l'exécution non-root après la mise à jour système.
USER 101

# Le binaire wget est fourni par l'image Alpine et vérifie la page servie.
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
