# Sécurité et DevSecOps

## Contrôles

### `pip-audit`

`pip-audit` analyse les dépendances Python déclarées dans
`backend/requirements.txt`. Une erreur d'audit ou une vulnérabilité détectée
fait échouer le job Python.

### `npm audit`

Le frontend est installé avec `npm ci`, puis `npm audit` génère un rapport JSON.
Les vulnérabilités npm HIGH et CRITICAL sont bloquantes ; les niveaux inférieurs
restent visibles dans le rapport. Une erreur d'exécution ou un JSON invalide
reste bloquant.

### Trivy

Trivy analyse les systèmes et bibliothèques présents dans les images Docker.
Chaque job produit un rapport complet JSON et des rapports ciblés :

- HIGH avec correctif : bloquantes ;
- CRITICAL, corrigées ou non : bloquantes ;
- HIGH sans correctif : avertissement sur `feature/*` et `develop`, décision
  stricte sur `main`.

Les rapports sont conservés comme artefacts GitHub Actions, même lorsqu'un
contrôle échoue. Aucune CVE n'est ignorée par une règle automatique.

## Gravité et gestion des risques

Les niveaux Trivy vont de `UNKNOWN` à `CRITICAL`. Le champ `FixedVersion`
permet de distinguer une vulnérabilité pour laquelle un correctif est
disponible.

Le registre [trivy-high-unfixed.md](../security/trivy-high-unfixed.md) reste en
`PENDING_ACCEPTANCE` tant qu'une validation réelle de l'équipe n'a pas eu lieu.
Il ne contient aucun responsable, justification ou date inventés.

## Problèmes rencontrés et corrections

### Backend

Les premiers scans avaient révélé des HIGH dans les paquets système Debian.
Le Dockerfile backend met à jour les paquets système. Un scan précédent a
ensuite identifié 53 HIGH sans correctif, documentées comme risques résiduels.

### Frontend

L'ancienne image `nginxinc/nginx-unprivileged:1.29.4-alpine` avait produit 3
CRITICAL, 83 HIGH avec correctif et 313 vulnérabilités au total. L'audit npm
initial avait produit 0 vulnérabilité.

La remédiation a migré vers `nginx/nginx-unprivileged:1.31.10-alpine-slim`,
ajouté `apk upgrade --no-cache` et restauré l'UID 101. Le Security Scan a
réussi au commit `d63a61f` selon les résultats de livraison fournis pour le
projet. Ce document ne conclut pas à zéro vulnérabilité totale sans le dernier
rapport Trivy.
