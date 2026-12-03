# ============================================================
# Image frontend - build React/Vite puis exécution Nginx
# ============================================================

# Vite 8 nécessite Node 20.19+ ou 22.12+ ; Node 24 LTS convient.
FROM node:24-bookworm-slim AS build

WORKDIR /app

# Copier les manifests séparément pour conserver le cache Docker.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# Image Nginx non-root : le serveur écoute sur 8080 dans le conteneur.
FROM nginxinc/nginx-unprivileged:1.29.4-alpine

COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 8080

# Le binaire wget est fourni par l'image Alpine et vérifie la page servie.
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
