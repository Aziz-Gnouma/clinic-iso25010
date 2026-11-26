# 04 — Guide d'installation et d'exécution

Reproductible par un tiers sur Windows, macOS ou Linux.

## 1. Prérequis

| Outil | Version testée | Usage |
|---|---|---|
| Docker Desktop / Docker Engine + Compose v2 | 29.2 / Compose 5.0 | **Seul prérequis pour lancer l'application** |
| Node.js | 22 LTS ou 24 | Uniquement pour exécuter les tests hors conteneur |
| Git Bash (Windows) ou bash | — | Script `run-all-tests.sh` |

Mémoire conseillée pour Docker : 4 Go.

## 2. Lancer l'application (une commande)

```bash
git clone <url-du-depot> mediclinic && cd mediclinic
cp .env.example .env                 # puis remplacer DB_PASSWORD et JWT_SECRET
# Générer un secret JWT :
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"

docker compose up -d --build --wait  # construit 3 images, migre la base, charge les données de démo
```

Ouvrir **http://localhost:8080**. Documentation de l'API : **http://localhost:8080/api/docs**.

Ce qui se passe : `db` (PostgreSQL) démarre → `migrate` applique les migrations et, si `SEED_DEMO_DATA=true`,
charge les données de démonstration (2 000 patients, ~900 RDV, ~350 ordonnances) puis s'arrête →
`api` démarre quand la migration a réussi → `web` (nginx) démarre quand l'API est `healthy`.

### Comptes de démonstration

| Rôle | E-mail | Mot de passe |
|---|---|---|
| Administrateur | admin@mediclinic.tn | `Admin#2026!` |
| Accueil | reception@mediclinic.tn | `Recep#2026!` |
| Médecin | dr.benali@mediclinic.tn (aussi dr.trabelsi, dr.gharbi) | `Doctor#2026!` |
| Patient | patient@mediclinic.tn | `Patient#2026!` |

> Comptes de démonstration uniquement. Pour un déploiement réel : `SEED_DEMO_DATA=false` et création des comptes par l'administrateur.

### Commandes utiles

```bash
docker compose ps                  # état des services
docker compose logs -f api         # journaux de l'API
docker compose down                # arrêt (données conservées)
docker compose down -v             # arrêt + suppression des données (réinstallation à neuf)
```

## 3. Exécuter les tests

Installer les dépendances une fois :

```bash
(cd backend && npm ci) && (cd frontend && npm ci) && (cd tests && npm ci && npx playwright install chromium firefox)
```

### Tout en une commande

```bash
bash tests/scripts/run-all-tests.sh      # résumé final dans reports/summary.txt
```

### Couche par couche

| Couche | Commande | Rapport |
|---|---|---|
| Lint, complexité, règle d'architecture, SAST ESLint | `cd backend && npm run lint` | console |
| Unitaires + couverture | `cd backend && npm run test:cov` | `backend/reports/coverage/unit/index.html`, `backend/reports/junit/unit.xml` |
| Intégration (PostgreSQL réel) | `docker compose up -d db` puis `cd backend && npm run test:int` | `backend/reports/junit/integration.xml` |
| Contrat API (Newman) | `cd tests && npm run api` | `reports/api/newman-report.html` |
| E2E (Chromium + Firefox, accessibilité) | `LOGIN_RATE_LIMIT=500 docker compose up -d` puis `cd tests && npm run e2e` | `reports/e2e/html/index.html` |
| Performance (k6) | voir `run-all-tests.sh` étape 6 | `reports/perf/k6-summary.txt` |
| SCA | `cd frontend && npm audit --omit=dev` ; Trivy (étape 7) | `reports/security/` |
| SAST Semgrep | étape 8 | `reports/security/semgrep.json` |
| DAST ZAP | étape 9 | `reports/dast/` |

**Pourquoi `LOGIN_RATE_LIMIT=500` pour les E2E ?** En production, l'API accepte 20 tentatives de connexion
par minute et par IP (exigence SEC-03). La suite E2E se connecte plus de 20 fois par minute depuis la même IP :
on relève donc la limite **uniquement dans l'environnement de test**. La limite elle-même est vérifiée par
un test unitaire dédié et a été observée en conditions réelles (`docs/evidence/sec03-login-rate-limit-firefox.png`).

## 4. Développement local (sans conteneur pour l'API)

```bash
docker compose up -d db
cd backend && cp ../.env.example .env   # adapter DATABASE_URL vers localhost:5433
npx prisma migrate deploy && npm run db:seed
npm run start:dev                        # API sur http://localhost:3000/api
cd ../frontend && npm run dev            # UI sur http://localhost:5173 (proxy /api)
```

## 5. Dépannage

| Symptôme | Cause probable / solution |
|---|---|
| `JWT_SECRET must be set` au lancement | Fichier `.env` absent : `cp .env.example .env` |
| `Docker Desktop is unable to start` | Redémarrer Docker Desktop ; sous Windows, `wsl --shutdown` puis relancer Docker Desktop |
| Port 8080 ou 5433 occupé | Changer `WEB_PORT` / `DB_PORT` dans `.env` |
| E2E : « Too many login attempts » | Lancer la pile avec `LOGIN_RATE_LIMIT=500` (voir §3) |
