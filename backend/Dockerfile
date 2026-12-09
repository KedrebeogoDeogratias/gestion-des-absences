# ============================================================
# Image backend FastAPI
# Deux cibles :
#   - runtime : image de production (cible par défaut, car la dernière) ;
#   - test    : ajoute pytest et httpx pour lancer les tests en CI.
# ============================================================

# Alpine embarque beaucoup moins de paquets système que Debian slim,
# donc beaucoup moins de vulnérabilités à suivre dans les scans Trivy.
FROM python:3.12-alpine AS base

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PIP_ROOT_USER_ACTION=ignore

# Appliquer les correctifs de sécurité Alpine disponibles et créer
# un utilisateur sans privilèges pour exécuter l'API.
RUN apk upgrade --no-cache \
    && adduser -D -H -u 10001 app

COPY requirements.txt .
RUN pip install -r requirements.txt

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]

# ------------------------------------------------------------
# Cible test : utilisée par la CI pour exécuter pytest
# ------------------------------------------------------------
FROM base AS test

COPY requirements-dev.txt .
RUN pip install -r requirements-dev.txt

COPY . .

# Le code appartient à root et n'est pas modifiable par l'utilisateur app :
# le cache de pytest est donc désactivé.
ENV PYTEST_ADDOPTS="-p no:cacheprovider"

USER app

# ------------------------------------------------------------
# Cible runtime : image de production publiée sur GHCR
# ------------------------------------------------------------
FROM base AS runtime

COPY . .

USER app
