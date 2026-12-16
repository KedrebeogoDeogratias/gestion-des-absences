# Backend — Suivi des absences

API FastAPI décrite dans [docs/api.md](../docs/api.md).

## Lancer en local

```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows : .venv\Scripts\activate
pip install -r requirements-dev.txt   # dépendances de l'API + outils de test
cp .env.example .env             # puis adapter DATABASE_URL et JWT_SECRET_KEY
uvicorn app.main:app --reload
```

Les tables sont créées au démarrage si elles n'existent pas. La documentation interactive est sur http://localhost:8000/docs.

## Données de démo

```bash
cd backend
python -m app.seed
```

Le script crée 1 admin, 2 enseignants, 6 étudiants, 3 cours, des séances passées avec leur appel et des séances à venir.
Les comptes à utiliser sont `admin@demo.fr`, `prof@demo.fr` et `etudiant@demo.fr`, avec le mot de passe de `SEED_PASSWORD`.

Le script ne crée que ce qui manque, on peut donc le relancer sans risque.
Un compte dont l'email existe déjà est gardé tel quel, avec son mot de passe actuel.
Un cours ne reçoit ses séances de démo que s'il n'a encore aucune séance.

## Dates des séances et appels

`POST /sessions` refuse les dates antérieures à aujourd'hui. La consultation et
l'enregistrement de l'appel sont refusés avant la date prévue; un nouvel
enregistrement (`PUT /sessions/{id}/attendance`) est également refusé après
cette date. Les appels passés restent consultables et supprimables depuis
l'historique.

## Tests

```bash
cd backend
pytest
```

Les tests utilisent une base SQLite en mémoire : PostgreSQL n'est pas nécessaire pour les lancer.
Le mode `APP_TESTING` est activé avant l'import de l'application : le lifespan crée les tables, mais ne lance jamais le seed automatique. Les appels à `seed()` faits explicitement par les tests restent testés normalement.

Pour les lancer sur PostgreSQL, donner l'adresse d'une base de test vide dans `TEST_DATABASE_URL`.
Le nom de la base doit se terminer par `test`; les fixtures suppriment puis recréent les tables entre les tests. N'utilisez jamais une base de développement ou de production.

```bash
TEST_DATABASE_URL=postgresql+psycopg://absences:absences@localhost:15432/absences_test pytest
```

## Variables d'environnement

| Variable | Rôle |
| --- | --- |
| `DATABASE_URL` | Adresse PostgreSQL, format `postgresql+psycopg://user:mdp@hote:5432/base` |
| `CORS_ORIGINS` | Origines du frontend autorisées, séparées par des virgules |
| `JWT_SECRET_KEY` | Clé qui signe les tokens. Obligatoire : l'API ne démarre pas sans elle |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Durée de validité d'un token, 480 minutes par défaut |
| `SEED_PASSWORD` | Mot de passe des comptes de démo, 6 caractères minimum. Seul `python -m app.seed` l'utilise |

## Authentification

`POST /login` renvoie un `access_token`. Les autres routes l'attendent dans l'en-tête `Authorization: Bearer <token>`.
Dans la page `/docs`, le bouton « Authorize » permet de coller ce token une fois pour toutes les routes.

Dans le code, une route se protège avec une dépendance :

```python
from app.core.deps import get_current_user, require_roles
from app.models import Role

@router.get("/users")
def list_users(admin: User = Depends(require_roles(Role.admin))): ...
```
