# Backend — Suivi des absences

API FastAPI décrite dans [docs/api.md](../docs/api.md).

## Lancer en local

```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows : .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env             # puis adapter DATABASE_URL
uvicorn app.main:app --reload
```

Les tables sont créées au démarrage si elles n'existent pas. La documentation interactive est sur http://localhost:8000/docs.

## Tests

```bash
cd backend
pytest
```

Les tests utilisent une base SQLite en mémoire : PostgreSQL n'est pas nécessaire pour les lancer.

## Variables d'environnement

| Variable | Rôle |
| --- | --- |
| `DATABASE_URL` | Adresse PostgreSQL, format `postgresql+psycopg://user:mdp@hote:5432/base` |
| `CORS_ORIGINS` | Origines du frontend autorisées, séparées par des virgules |
