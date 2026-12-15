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

## Procédure de rollback

Le déploiement épingle le SHA du commit (`IMAGE_TAG`), donc chaque version mise
en ligne reste identifiable et retéléchargeable. Le retour arrière réutilise le
script de déploiement :

```bash
ssh deploy@169.58.238.239
cd /opt/absences
grep IMAGE_TAG .env             # quelle version tourne actuellement ?
./deploy.sh <SHA-precedent>     # SHA lisible dans l'historique du workflow CD
```

Le script réécrit `IMAGE_TAG`, retélécharge les deux images correspondantes,
relance les conteneurs et vérifie `/api/health` : si l'ancienne version ne
répond pas non plus, la commande échoue et affiche les derniers logs.

Comme le backend et le frontend portent le même SHA, leur compatibilité est
garantie : il n'y a pas de combinaison hasardeuse à vérifier.

Après un retour arrière, documenter l'incident et la décision : c'est une
donnée à présenter à la soutenance.

## Ce que le rollback ne restaure pas

Le retour arrière des images ne restaure pas les données PostgreSQL. Les tables
sont créées au démarrage par `create_tables()` : une évolution de schéma doit
donc rester compatible avec la version précédente, ou disposer d'une
sauvegarde validée.

Il n'existe à ce jour **aucune sauvegarde automatique** de la base. Le volume
`postgres_data` survit aux déploiements et aux redémarrages, mais pas à une
suppression du volume ni à une perte du serveur. La mise en place de
`pg_dump` par cron est prévue après la version 1.1.0.

## Déploiement

Le projet ne s'arrête plus à la livraison : un merge dans `main` déclenche le
déploiement automatique sur le VPS, détaillé dans
[deploiement-vps.md](deploiement-vps.md).
