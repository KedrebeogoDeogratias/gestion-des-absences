# Vulnérabilités HIGH sans correctif connu

Ce document est le registre des risques résiduels identifiés par les rapports
JSON complets de Trivy pour le backend et le frontend.

## Politique par branche

- `feature/*` et `develop` : les HIGH sans correctif sont signalées par un
  avertissement et restent visibles dans les rapports et artefacts ; elles ne
  bloquent pas le pipeline.
- `main` : les HIGH sans correctif bloquent la sécurité et la publication tant
  qu'elles ne sont pas acceptées par l'équipe.
- Les HIGH disposant d'un correctif et toutes les CRITICAL bloquent toutes les
  branches.

Cette tolérance ne masque aucune vulnérabilité et ne s'applique pas aux erreurs
d'exécution de Trivy, à `pip-audit` ou aux vulnérabilités bloquantes.

## Statut de la décision

- Statut: PENDING_ACCEPTANCE
- Responsable: A definir
- Date de réévaluation: YYYY-MM-DD

Le statut reste `PENDING_ACCEPTANCE` tant qu'aucune validation réelle de
l'équipe n'a été effectuée. Il est utilisé uniquement pour la politique stricte
de `main`. Ce fichier ne remplace pas les rapports Trivy et ne doit pas servir à
masquer une vulnérabilité.

## Remédiation frontend et validation

Le scan Trivy de l'image frontend construite depuis le commit `ad1ab50` a
signalé 3 CRITICAL et 83 HIGH avec correctif dans l'ancienne image
`nginxinc/nginx-unprivileged:1.29.4-alpine`. Les CRITICAL connues étaient :

- `brotli-libs` `1.2.0-r0`, corrigé en `1.2.1-r0` ;
- `libcrypto3` et `libssl3` `3.5.5-r0`, corrigés en `3.5.6-r0`.

Le Dockerfile frontend utilise désormais la base officielle
`nginx/nginx-unprivileged:1.31.10-alpine-slim` et exécute `apk upgrade --no-cache`
dans le stage final avant de restaurer l'UID non-root 101. La reconstruction et
le Security Scan ont réussi au commit `d63a61f`, selon les résultats validés du
projet. Cette réussite confirme le passage des contrôles bloquants de cette
exécution ; elle ne permet pas d'affirmer que la nouvelle image contient zéro
vulnérabilité totale sans disposer de son dernier rapport Trivy complet.

## Registre des risques

Compléter ce tableau uniquement à partir des artefacts Trivy concernés :
`trivy-full.json`, `trivy-frontend-full.json`, `trivy-cd-full.json` ou
`trivy-cd-frontend-full.json`.

| Source | CVE | Paquet / composant | Version installée | Correctif | Justification | Responsable | Réévaluation |
|---|---|---|---|---|---|---|---|
| À compléter après exécution Trivy | À compléter | À compléter | À compléter | Aucun connu | À compléter | À compléter | YYYY-MM-DD |

Pour passer à `ACCEPTED`, l'équipe doit renseigner chaque ligne, désigner un
responsable, fournir une justification précise, fixer une date de revue et
valider cette décision par le processus de revue du projet. Ne pas déclarer
`ACCEPTED` sans cette validation réelle.
