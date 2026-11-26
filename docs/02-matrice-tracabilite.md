# 02 — Matrice de traçabilité

Exigence ↔ test(s) ↔ outil ↔ résultat **réellement obtenu**. Exécution du 11/11/2026.
Les chemins renvoient au dépôt ; les rapports bruts sont dans `reports/`.

Légende des couches : **U** = unitaire (Jest), **I** = intégration API + PostgreSQL (Jest + Supertest),
**A** = contrat API (Newman), **E** = E2E (Playwright, Chromium + Firefox).

## 1. Exigences fonctionnelles (cahier des charges §4)

| Exigence | Tests | Couches | Résultat |
|---|---|---|---|
| Authentification + ≥ 3 rôles différenciés (4 rôles) | `login.spec.ts`, `auth-security.int-spec.ts`, Newman « 1. Health & authentication », `roles-and-a11y.spec.ts` | U, I, A, E | ✅ |
| Droits différenciés par rôle | `rbac.int-spec.ts` (matrice de 23 cas + filtrage des listes), `appointment-workflow.spec.ts`, Newman (6 cas 403) | U, I, A, E | ✅ |
| ≥ 4 entités liées, CRUD complet | Patient, RDV, Ordonnance, Médicament : Newman dossiers 2–4 (create/get/update/delete), `clinical-workflow.int-spec.ts` | I, A, E | ✅ |
| Relations 1-N et N-N | Ordonnance↔Médicament (lignes), Médecin↔Spécialité ; `clinical-workflow.int-spec.ts` (dossier : RDV → notes, ordonnances → lignes) | I | ✅ |
| Workflow à statuts + règles de transition | `appointment.spec.ts`, `prescription.spec.ts`, `appointment-workflow.spec.ts`, Newman dossier 3, E2E parcours complet | U, I, A, E | ✅ |
| Tableau de bord (indicateurs agrégés, filtres) | `clinical-workflow.int-spec.ts` (cohérence des agrégats), Newman « Dashboard KPIs », E2E « admin sees KPIs » | I, A, E | ✅ |
| Recherche/filtrage sur entité à fort volume (2 000 patients) | `clinical-workflow.int-spec.ts` (recherche, échappement LIKE, pagination, limite 100), Newman « Search patients », k6 (recherche sous charge) | I, A, perf | ✅ |
| Journal d'audit des actions sensibles | `clinical-workflow.int-spec.ts` (séquence exacte de 9 actions auditées), `reliability.int-spec.ts` (append-only), Newman « Audit trail », E2E « audit trail » | U, I, A, E | ✅ |

## 2. Règles métier

| Règle | Tests unitaires (domaine / cas d'usage) | Tests d'intégration / API / E2E | Résultat |
|---|---|---|---|
| BR-01 chevauchement médecin | `scheduling-policy.spec.ts`, `book-appointment.spec.ts` | **10 réservations simultanées → 1 succès, 9 × 409 BR-01** (`clinical-workflow.int-spec.ts`), Newman « Same slot again » | ✅ |
| BR-02 chevauchement patient | `scheduling-policy.spec.ts`, `book-appointment.spec.ts` | Newman « Same slot again » | ✅ |
| BR-03 créneau valide | `time-slot.spec.ts`, `scheduling-policy.spec.ts` (bornes 08:00 / 18:00, dimanche) | `clinical-workflow.int-spec.ts` (422), **E2E : message BR-03 affiché** | ✅ |
| BR-04 annulation patient ≥ 24 h | `appointment.spec.ts` (24 h pile / 23 h), `appointment-workflow.spec.ts` | `clinical-workflow.int-spec.ts` (patient 422, accueil OK) | ✅ |
| BR-05 ordonnance sur RDV terminé, par son médecin | `prescription.spec.ts`, `prescription-use-cases.spec.ts` | `clinical-workflow.int-spec.ts` (422) | ✅ |
| BR-06 ordonnance figée après signature, 1–10 lignes | `prescription.spec.ts`, `prescription-use-cases.spec.ts`, `prescription-status.spec.ts` | Newman « Sign empty » 422, « Edit after signature » 422 | ✅ |
| BR-07 CIN / e-mail uniques | `register-patient.spec.ts`, `records-and-notes.spec.ts` | **5 inscriptions simultanées du même CIN → 1 × 201, 4 × 409** (`reliability.int-spec.ts`), Newman « Duplicate CIN » | ✅ |
| BR-08 max 3 RDV à venir | `scheduling-policy.spec.ts`, `book-appointment.spec.ts` | — | ✅ |
| BR-09 absence après la fin du créneau | `appointment.spec.ts`, `appointment-workflow.spec.ts` (horloge injectée) | — | ✅ |
| BR-10 notes cliniques | `records-and-notes.spec.ts` | Newman « Clinical note », E2E (note du médecin) | ✅ |

## 3. Exigences de qualité ISO/IEC 25010 (cahier des charges §6)

| # | Caractéristique | Exigence mesurable | Test / outil | Résultat obtenu |
|---|---|---|---|---|
| 6.1 | Aptitude fonctionnelle | Toutes les fonctions §4 implémentées et exactes | Jest (148 U + 48 I), Newman (45 requêtes), Playwright (parcours 3 rôles) | ✅ 148/148, 48/48, 89/89 assertions, 20/20 E2E |
| 6.2 | Efficacité de performance | p95 < 500 ms à 20 utilisateurs simultanés, erreurs < 1 % | k6 `tests/perf/load-test.js` | ✅ **p95 = 13,9 ms**, 0 % d'erreur, 7 047 requêtes |
| 6.3 | Compatibilité | ≥ 2 navigateurs ; contrat d'API documenté | Playwright Chromium + Firefox ; OpenAPI 3 vérifié par Newman | ✅ 10/10 scénarios sur chaque navigateur |
| 6.4 | Facilité d'utilisation | Parcours validés ; accessibilité WCAG 2.1 AA de base | Playwright (parcours), axe-core, eslint-plugin-jsx-a11y | ✅ 0 violation sérieuse/critique sur 4 écrans × 2 navigateurs |
| 6.5 | Fiabilité | Pas de donnée partielle, intégrité sous concurrence, reprise | `reliability.int-spec.ts`, tests de rollback en mémoire, healthchecks Docker | ✅ 5/5 (intégration) + 2 tests de rollback (unitaires) |
| 6.6 | Sécurité | Auth robuste, RBAC, OWASP Top 10 | Tests sécurité I/A ; SAST ESLint-security + Semgrep ; SCA npm audit (+ Trivy) ; DAST ZAP | ✅ SAST, SCA frontend, tests ; ⚠️ Trivy et ZAP : **procédure fournie, résultat non disponible** (voir `03`, §6.6) |
| 6.7 | Maintenabilité | Couches respectées, complexité ≤ 8, couverture ≥ 90 % | ESLint (règle de dépendance + complexité), Jest coverage | ✅ 0 erreur de lint, couverture 99,8 % |
| 6.8 | Portabilité | Installation reproductible en une commande | `docker compose up -d --build` (4 services, images non-root) | ✅ build + démarrage `healthy` ; ⚠️ installation depuis un volume vide **à rejouer** (voir `03`, §6.8) |

## 4. Exigences de sécurité

| ID | Tests | Résultat |
|---|---|---|
| SEC-01 verrouillage après 5 échecs | `login.spec.ts`, `identity-and-notes.spec.ts`, `auth-security.int-spec.ts` (verrou persisté + 6 entrées d'audit) | ✅ |
| SEC-02 moindre privilège, dossier audité | `records-and-notes.spec.ts`, `rbac.int-spec.ts` (accueil, admin, médecin sans relation → 403) | ✅ |
| SEC-03 limitation de débit des connexions | `login-rate-limit.guard.spec.ts` ; **observé en E2E** : capture `docs/evidence/sec03-login-rate-limit-firefox.png` | ✅ |
| SEC-04 politique de mot de passe | Validation du DTO (`PASSWORD_POLICY`) | ✅ |
| SEC-05 durcissement HTTP | `auth-security.int-spec.ts` (en-têtes, 413, mass-assignment 400, pas de stack trace), Newman | ✅ |
| SEC-06 pas d'énumération d'utilisateurs | `login.spec.ts` (bcrypt factice), `auth-security.int-spec.ts`, Newman | ✅ |
| JWT falsifié / `alg=none` rejeté | `auth-security.int-spec.ts` | ✅ |
| Injection SQL | Requêtes paramétrées (Prisma) ; sonde `' OR 1=1 --` → 0 résultat ; Semgrep | ✅ |
