# Sécurité et DevSecOps

## Contrôles

### `pip-audit`

`pip-audit` analyse les dépendances Python de production
(`backend/requirements.txt`) et de test (`backend/requirements-dev.txt`). Une
erreur d'audit ou une vulnérabilité détectée fait échouer le job Python.

### `npm audit`

Le frontend est installé avec `npm ci`, puis `npm audit` génère un rapport JSON.
Les vulnérabilités npm HIGH et CRITICAL sont bloquantes ; les niveaux inférieurs
restent visibles dans le rapport. Une erreur d'exécution ou un JSON invalide
reste bloquant.

### Trivy

Trivy analyse les systèmes et bibliothèques présents dans les images Docker.
Tous les scans passent par une seule action réutilisable,
`.github/actions/trivy-scan`, qui produit deux rapports :

- `*-full.json` : rapport complet, tous niveaux, sans aucune exception ;
- `*-policy.json` : HIGH et CRITICAL, sans les CVE acceptées. C'est lui qui
  décide si le job échoue.

Règles appliquées :

- HIGH avec correctif : bloquantes ;
- CRITICAL, corrigées ou non : bloquantes ;
- HIGH sans correctif : avertissement sur `feature/*` et `develop`, bloquantes
  pour `main` sauf si elles sont acceptées une par une.

Les rapports sont conservés comme artefacts GitHub Actions, même lorsqu'un
contrôle échoue.

## Gravité et gestion des risques

Les niveaux Trivy vont de `UNKNOWN` à `CRITICAL`. Le champ `FixedVersion`
permet de distinguer une vulnérabilité pour laquelle un correctif est
disponible.

Les CVE acceptées sont listées dans
[accepted-cves.yaml](../security/accepted-cves.yaml), chacune avec une
justification et une date d'expiration. La procédure est décrite dans
[trivy-high-unfixed.md](../security/trivy-high-unfixed.md).

## Chaîne d'approvisionnement

Les actions GitHub externes sont épinglées par SHA de commit et non par tag,
car un tag peut être déplacé vers un autre code. Le commentaire placé après le
SHA indique la version correspondante.

## Problèmes rencontrés et corrections

### Backend

Les premiers scans avaient révélé des HIGH dans les paquets système Debian de
`python:3.12-slim`. Malgré `apt-get upgrade`, 47 HIGH sans correctif restaient
et bloquaient la release vers `main`. L'image a migré vers
`python:3.12-alpine`, qui contient beaucoup moins de paquets système, et
s'exécute désormais avec un utilisateur non-root. Les outils de test (`pytest`,
`httpx`) ne sont plus présents dans l'image de production.

### Frontend

L'ancienne image `nginxinc/nginx-unprivileged:1.29.4-alpine` avait produit 3
CRITICAL, 83 HIGH avec correctif et 313 vulnérabilités au total. L'audit npm
initial avait produit 0 vulnérabilité.

La remédiation a migré vers `nginx/nginx-unprivileged:1.31.10-alpine-slim`,
ajouté `apk upgrade --no-cache` et restauré l'UID 101. Le Security Scan a
réussi au commit `d63a61f` selon les résultats de livraison fournis pour le
projet. Ce document ne conclut pas à zéro vulnérabilité totale sans le dernier
rapport Trivy.
