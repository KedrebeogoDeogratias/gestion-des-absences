# Stratégie Git et protection des branches

## Branches

- `feature/*` contient une fonctionnalité ou une évolution isolée.
- `develop` est la branche d'intégration continue.
- `main` représente la branche stable et livrable.

```mermaid
flowchart LR
    F["feature/*"] -->|"PR + revue"| D["develop"]
    D -->|"PR de release + revue"| M["main"]
    D -->|"CD sur push"| G["Images GHCR develop"]
    M -->|"CD sur push"| P["Images GHCR main"]
```

## Pull Requests

Une Pull Request doit décrire la modification, attendre les contrôles
automatiques et recevoir une approbation. Les conversations doivent être
résolues avant fusion. Les branches doivent être à jour avec leur cible.

Les protections configurées manuellement sur GitHub pour `develop` et `main`
prévoient : Pull Request obligatoire, une approbation, contrôles CI/CD
obligatoires, branche à jour, conversations résolues, push forcé interdit,
suppression protégée et contournement interdit, y compris pour les
administrateurs.

Ces règles proviennent des paramètres GitHub et leur application effective doit
être vérifiée lors de la prochaine Pull Request.

## Git Flow Guard

`flow-guard.yml` s'exécute sur les Pull Requests vers `develop` et `main`. Il
autorise uniquement `feature/*` vers `develop` et `develop` vers `main`.
Le workflow complète les protections GitHub, mais ne les remplace pas.

## Synchronisation recommandée

```powershell
git fetch origin
git switch feature/ma-fonctionnalite
git rebase origin/develop
```

Après validation de la Pull Request, la branche d'intégration est fusionnée
dans `develop`, puis une Pull Request dédiée permet la promotion vers `main`.
