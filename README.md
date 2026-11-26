# MediClinic — Projet ISO/IEC 25010

Gestion de clinique : rendez-vous, dossiers patients, ordonnances.
Stack : NestJS · React · PostgreSQL · Prisma · Docker. Architecture : Clean Architecture.

## Structure

```
backend/   API NestJS (domain → application → infrastructure → presentation)
frontend/  React + Vite                                   (étape 4)
tests/     API (Newman), E2E (Playwright), perf (k6)     (étape 5)
docs/      Conception, matrice de traçabilité, rapport ISO 25010
```

## Vérifications backend

```bash
cd backend
npm ci
npm run typecheck  # TypeScript strict
npm run lint       # complexité ≤ 8, règle de dépendance Clean Architecture
npm run test:cov   # unitaires domaine + cas d'usage ; seuil 90 % ; rapport HTML : backend/reports/coverage/index.html
```

Voir [docs/01-conception.md](docs/01-conception.md) pour l'architecture, les rôles, les workflows et les règles métier BR-01 à BR-09.
