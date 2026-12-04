# Livraison, GHCR et rollback

## Images publiées

Le CD publie les deux images privées suivantes :

```text
ghcr.io/kedrebeogodeogratias/gestion-des-absences-backend
ghcr.io/kedrebeogodeogratias/gestion-des-absences-frontend
```

Chaque publication reçoit le SHA complet du commit et le tag `develop` ou
`main`. Le tag de branche facilite l'usage courant ; le SHA et le digest
assurent la traçabilité et permettent de retrouver un artefact précis.

## Authentification et permissions

Le job `publish` utilise `docker/login-action` sur `ghcr.io` avec
`GITHUB_TOKEN`. Le workflow CD met `packages: none` par défaut et accorde
`packages: write` uniquement au job de publication.

Avant le login et le push, les images exactes sont construites avec `load: true`
et scannées par Trivy. Les mêmes tags locaux sont ensuite poussés sans rebuild.

## Procédure de rollback proposée

La procédure reste à tester sur un environnement dédié :

1. Identifier le SHA ou le digest de la dernière image connue comme saine.
2. Vérifier la compatibilité entre les versions frontend/backend.
3. Récupérer explicitement les deux images correspondantes :

   ```powershell
   docker pull ghcr.io/kedrebeogodeogratias/gestion-des-absences-backend:<SHA>
   docker pull ghcr.io/kedrebeogodeogratias/gestion-des-absences-frontend:<SHA>
   ```

4. Déployer ces références dans l'environnement cible au lieu des tags
   mutables `develop` ou `main`.
5. Vérifier `/health`, `/api/health`, les migrations et la compatibilité avec
   PostgreSQL.
6. Documenter l'incident et la décision de retour arrière.

Le rollback des images ne restaure pas automatiquement les données PostgreSQL.
Toute évolution de schéma doit donc être compatible avec la procédure de
retour arrière ou disposer d'une sauvegarde validée.

## Limite actuelle

Le projet réalise une Continuous Delivery : il publie les images sur GHCR. Il
n'exécute pas encore de Continuous Deployment vers un serveur distant validé.
