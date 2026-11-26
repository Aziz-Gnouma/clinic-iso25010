# 03 — Rapport de conformité ISO/IEC 25010

Pour chacune des 8 caractéristiques : l'exigence, la façon dont elle est vérifiée, et la **preuve réelle**
(chiffres issus des exécutions du 11/11/2026, rapports bruts dans `reports/`).

> **Règle d'or appliquée.** Deux outils n'ont pas pu être exécutés jusqu'au bout dans notre environnement
> (Trivy et OWASP ZAP : le moteur Docker Desktop s'est arrêté pendant l'exécution). Ils sont documentés
> ci-dessous comme **« procédure fournie, résultat non disponible »**, sans aucun résultat simulé.

## Synthèse

| # | Caractéristique | Statut | Preuve principale |
|---|---|---|---|
| 6.1 | Aptitude fonctionnelle | ✅ | 148 tests unitaires, 48 tests d'intégration, 89 assertions API, 20 tests E2E — 0 échec |
| 6.2 | Efficacité de performance | ✅ | k6 : p95 = **13,9 ms** à 20 utilisateurs (exigence < 500 ms), 0 % d'erreur |
| 6.3 | Compatibilité | ✅ | Mêmes 10 scénarios E2E réussis sur Chromium **et** Firefox ; contrat OpenAPI 3 |
| 6.4 | Facilité d'utilisation | ✅ | Parcours 3 rôles automatisé ; axe-core : 0 violation sérieuse/critique |
| 6.5 | Fiabilité | ✅ | Rollback prouvé ; 10 réservations concurrentes → 1 seule acceptée ; audit en ajout seul |
| 6.6 | Sécurité | ✅ / ⚠️ | Tests OWASP, SAST (ESLint-security, Semgrep), SCA corrigée ; Trivy + ZAP : procédure fournie |
| 6.7 | Maintenabilité | ✅ | Règle de dépendance vérifiée par lint ; complexité ≤ 8 ; couverture 99,8 % |
| 6.8 | Portabilité | ✅ / ⚠️ | `docker compose up` : 4 services `healthy`, images non-root ; rejeu sur volume vide à faire |

---

## 6.1 Aptitude fonctionnelle

**Exigence.** Toutes les fonctionnalités du §4 implémentées et exactes, y compris les 10 règles métier.

**Vérification.** Pyramide de tests :

| Couche | Outil | Portée | Résultat |
|---|---|---|---|
| Unitaire | Jest | Domaine (entités, règles BR-01…BR-10) + 13 cas d'usage, avec doubles en mémoire | **148 / 148** (14 suites, 11 s) |
| Intégration | Jest + Supertest + PostgreSQL 16 réel | Application NestJS complète, configuration de production | **48 / 48** (4 suites, 12,6 s) |
| Contrat API | Newman | 45 requêtes, 5 dossiers (auth, CRUD patients, workflow RDV, ordonnances, tableau de bord/audit) | **89 / 89 assertions** |
| E2E | Playwright | Parcours accueil → médecin → accueil ; message de règle métier ; portail patient | **20 / 20** (2 navigateurs) |

**Preuves.** `backend/reports/junit/unit.xml` et `integration.xml`, `reports/api/newman-report.html`, `reports/api/newman-cli.txt`,
`reports/e2e/` (captures d'écran de chaque étape).

## 6.2 Efficacité de performance

**Exigence.** Temps de réponse p95 < 500 ms à 20 utilisateurs simultanés ; taux d'erreur < 1 %.

**Vérification.** k6 (`tests/perf/load-test.js`) : montée à 20 VU en 15 s, **plateau de 60 s à 20 VU**, descente 10 s.
Chaque itération = recherche patient + fiche + liste de RDV + tableau de bord + **création d'un patient (écriture)**,
avec 1 s de temps de réflexion. Seuils déclarés dans le script : l'exécution échoue s'ils ne sont pas tenus.

**Résultat (exécution réelle, `reports/perf/k6-summary.txt`).**

| Mesure | Valeur | Seuil | |
|---|---|---|---|
| Requêtes | 7 047 (82,4 req/s) | — | |
| Durée p95 (toutes requêtes) | **13,9 ms** | < 500 ms | ✅ |
| Durée p95 recherche (2 000 patients) | 6,86 ms | < 500 ms | ✅ |
| Durée p95 tableau de bord (agrégats) | 10,12 ms | < 500 ms | ✅ |
| Durée p95 création patient (bcrypt non concerné, transaction + audit) | 20,32 ms | < 500 ms | ✅ |
| Durée max | 69 ms | — | |
| Taux d'erreur HTTP | **0,00 %** | < 1 % | ✅ |
| Checks réussis | 100 % (7 047 / 7 047) | > 99 % | ✅ |

**Choix de conception qui y contribuent.** Index composites `(doctorId, startAt)`, `(status, startAt)` ;
index trigram GIN pour la recherche ; requêtes de lecture dédiées (pas de chargement d'agrégats inutiles) ;
pagination imposée (max 100).

## 6.3 Compatibilité

**Exigence.** Fonctionnement sur ≥ 2 navigateurs ; interopérabilité de l'API.

**Vérification et résultat.**
- Playwright exécute **les mêmes 10 scénarios** sur deux moteurs différents : **Chromium (Blink) et Firefox (Gecko)** → 10/10 + 10/10.
- L'API publie un document **OpenAPI 3** (`/api/docs-json`, interface Swagger sur `/api/docs`) ;
  Newman vérifie sa disponibilité et sa version. Tout client tiers (Postman, application mobile) peut s'y conformer.
- Coexistence : front et API derrière un même reverse-proxy nginx (même origine, pas de CORS ouvert).

## 6.4 Facilité d'utilisation

**Exigence.** Parcours utilisateur validé ; accessibilité de base.

**Vérification et résultat.**
- **Parcours réel automatisé** sur 3 rôles (inscription patient, recherche, réservation, confirmation,
  arrivée, note, clôture, ordonnance, signature, délivrance), avec captures d'écran à chaque étape.
- **Accessibilité** : axe-core (règles WCAG 2.1 A et AA) sur 4 écrans (connexion, tableau de bord, patients,
  réservation) × 2 navigateurs → **0 violation sérieuse ou critique**. Lint `jsx-a11y` : 0 erreur.
- Bonnes pratiques : `lang="fr"`, lien d'évitement, libellés associés à chaque champ, `role="alert"` pour
  les erreurs, focus visible, contrastes AA, tableaux avec en-têtes `scope`.
- Messages d'erreur métier compréhensibles : chaque code (BR-xx) est traduit en français dans l'interface
  (preuve E2E : le message BR-03 s'affiche).
- **Défaut d'ergonomie détecté par les tests et corrigé** : après une réservation, le RDV créé n'apparaissait
  pas (page 2+ d'une longue liste). Correction : redirection vers la liste filtrée sur le patient.

## 6.5 Fiabilité

**Exigence.** Comportement stable en cas d'erreur ou de panne ; pas de perte ni de donnée partielle.

**Vérification et résultat** (`backend/test/integration/reliability.int-spec.ts`, 5/5, et tests unitaires) :

| Scénario | Résultat |
|---|---|
| Panne simulée **après** une écriture dans une transaction (PostgreSQL réel) | Aucune donnée persistée (rollback) ✅ |
| Échec de l'écriture d'audit pendant une réservation / une inscription (unitaire) | Rien n'est enregistré : métier + audit atomiques ✅ |
| **10 réservations simultanées** du même créneau | 1 × 201, 9 × 409 `BR-01` — la contrainte d'exclusion PostgreSQL gagne la course ✅ |
| **5 inscriptions simultanées** du même CIN | 1 × 201, 4 × 409 ✅ |
| Tentative de modification / suppression d'une ligne d'audit | Rejetée par trigger (`append-only`) ✅ |
| Suppression d'un patient ayant des RDV | 409 `IN_USE`, données intactes ✅ |
| Rafale de 30 requêtes malformées | Service toujours `healthy` ✅ |
| Échec de connexion | Le compteur d'échecs et l'audit sont **conservés** (levée de l'erreur après le commit) ✅ |

Reprise : healthchecks Docker sur `db` et `api`, `restart: unless-stopped`, migrations rejouables
(`prisma migrate deploy` est idempotent), seed idempotent.

## 6.6 Sécurité

**Exigence.** Authentification robuste, contrôle d'accès par rôle, absence de failles connues (OWASP Top 10).

### Tests de sécurité automatisés (exécutés)

| OWASP 2021 | Contrôle | Preuve |
|---|---|---|
| A01 Contrôle d'accès | RBAC + propriété ; matrice de 23 cas ; listes filtrées par rôle | `rbac.int-spec.ts` ✅ |
| A02 Défaillances crypto | bcrypt coût 10 ; JWT HS256, secret ≥ 32 car. validé au démarrage ; jeton falsifié et `alg=none` rejetés | `auth-security.int-spec.ts` ✅ |
| A03 Injection | Requêtes paramétrées ; jokers LIKE échappés ; sonde `' OR 1=1 --` → 0 résultat | `clinical-workflow.int-spec.ts` ✅ |
| A04 Conception non sûre | Règles métier dans le domaine + contraintes BD (défense en profondeur) | §6.5 ✅ |
| A05 Mauvaise configuration | helmet + CSP nginx stricte, `x-powered-by` masqué, pas de stack trace, corps ≤ 100 ko, liste blanche des champs | `auth-security.int-spec.ts` ✅ |
| A07 Authentification | Verrouillage après 5 échecs (SEC-01), limitation de débit (SEC-03), pas d'énumération (SEC-06) | `login.spec.ts`, capture `docs/evidence/sec03-login-rate-limit-firefox.png` ✅ |
| A09 Journalisation | Audit de toutes les actions sensibles, y compris la **lecture** d'un dossier médical | `clinical-workflow.int-spec.ts` ✅ |

### SAST (analyse statique) — exécuté

- **ESLint + eslint-plugin-security** sur tout `src/` : 6 alertes « object injection » rencontrées au fil du
  développement → 3 supprimées par refactoring (Map, destructuration), 3 (sur 2 lignes) annotées comme faux
  positifs justifiés (clé = constante typée, jamais une entrée utilisateur). **État final : 0 alerte.**
- **Semgrep 1.95** (règles `p/owasp-top-ten`, `p/nodejs`, `p/typescript`, `p/jwt`) sur 98 fichiers :
  **1 constat** — nginx transmettait l'en-tête `Host` du client (`proxy_set_header Host $host`) →
  **corrigé** (ligne supprimée). `reports/security/semgrep.json` contient le scan **avant** correction ;
  le rescan de contrôle fait partie de `tests/scripts/run-all-tests.sh`.

### SCA (dépendances) — exécuté

| Composant | Constat initial | Action | État |
|---|---|---|---|
| Frontend | 3 vulnérabilités **hautes** : React Router ≤ 6.30 (redirection ouverte, XSS) | Mise à jour vers `react-router-dom` 7.18.5 | **0 vulnérabilité** ✅ |
| Backend | 3 hautes : `prisma` (CLI) → `@prisma/config` → `deepmerge-ts` (épuisement de pile) | Le CLI n'est utilisé que pour les migrations : déplacé vers un **conteneur `migrate` éphémère** ; l'image d'exécution n'embarque plus le CLI (vérifié : 0 occurrence dans l'image) | ✅ pour l'image livrée. `npm audit --omit=dev` signale encore le paquet car `@prisma/client` le déclare en dépendance *peer* optionnelle — faux positif documenté |

**Trivy (scan des images livrées, OS + bibliothèques)** — ⚠️ **procédure fournie, résultat non disponible.**
Le moteur Docker Desktop s'est arrêté au lancement du scan. Commande (dans `tests/scripts/run-all-tests.sh`, étape 7) :
`docker run --rm -v /var/run/docker.sock:/var/run/docker.sock aquasec/trivy:0.57.1 image --severity HIGH,CRITICAL mediclinic-api:latest`

### DAST (analyse dynamique) — ⚠️ procédure fournie, résultat non disponible

OWASP ZAP 2.15 n'a pas pu s'exécuter (même arrêt de Docker Desktop). Procédure (étape 9 du script) :
1. `zap-baseline.py -t http://web:8080` — scan passif de l'interface (en-têtes, cookies, fuites d'information) ;
2. `zap-api-scan.py -t http://web:8080/api/docs-json -f openapi` — scan actif de l'API à partir du contrat OpenAPI.
Rapports attendus : `reports/dast/zap-baseline-web.html`, `reports/dast/zap-api.html`.

## 6.7 Maintenabilité

**Exigence.** Code structuré en couches, complexité maîtrisée, couverture mesurée.

| Indicateur | Outil | Seuil | Résultat |
|---|---|---|---|
| Règle de dépendance Clean Architecture | ESLint `no-restricted-imports` | 0 violation | ✅ 0 — et **preuve que la règle mord** : un fichier sonde important `@nestjs/common` et la couche application depuis `domain/` est rejeté (2 erreurs) |
| Complexité cyclomatique | ESLint `complexity` | ≤ 8 (backend), ≤ 10 (UI) | ✅ — 8 dépassements (complexité, longueur, imbrication) rencontrés pendant le développement ont été **refactorés** (6 backend, 2 UI), aucun seuil relâché |
| Taille des fonctions / imbrication / paramètres | `max-lines-per-function` 40, `max-depth` 3, `max-params` 4 | — | ✅ (exception documentée : constructeurs de contrôleurs injectés par le framework, ≤ 7) |
| Typage | TypeScript `strict`, `noUnused*` | 0 erreur | ✅ backend + frontend |
| Couverture unitaire domaine + application | Jest (seuil bloquant 90 %) | ≥ 90 % | ✅ **99,8 %** instructions, **98,5 %** branches, **99,4 %** fonctions, **99,8 %** lignes |

Rapport HTML : `backend/reports/coverage/unit/index.html`.

## 6.8 Portabilité

**Exigence.** Installation reproductible sur une autre machine.

**Mise en œuvre.** `docker compose up -d --build` construit et démarre 4 services : `db` (PostgreSQL 16),
`migrate` (job éphémère : migrations + données de démonstration), `api` (NestJS, utilisateur non-root),
`web` (nginx non-root, reverse-proxy). Ordre de démarrage piloté par des healthchecks
(`service_healthy`, `service_completed_successfully`). Secrets dans `.env` (modèle `.env.example`) ;
Compose refuse de démarrer si `JWT_SECRET` est absent.

**Résultat.** Construction des 3 images et démarrage : `db`, `api` → `healthy`, `migrate` → `Exited (0)`,
`web` servi sur http://localhost:8080 (SPA, liens profonds, API via le proxy). Vérifié aussi :
l'image `api` tourne sous l'utilisateur `node` et ne contient pas le CLI Prisma.

⚠️ **À rejouer avant la soutenance** : installation complète sur un **volume vide** (`docker compose down -v`
puis `up`), idéalement sur une seconde machine. Nos exécutions ont réutilisé un volume déjà migré et peuplé.
