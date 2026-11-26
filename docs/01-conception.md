# 01 — Rapport de conception : MediClinic

Application de gestion de clinique : rendez-vous, dossiers patients, ordonnances.
Projet ISO/IEC 25010 — module Qualité et Automatisation des Tests (ING 5 GLSI, TEK-UP).

## 1. Choix techniques (justification)

| Couche | Choix | Justification |
|---|---|---|
| Backend | NestJS 11 (TypeScript strict) | Injection de dépendances native (adaptateurs interchangeables), guards pour le RBAC, TypeScript strict = erreurs détectées à la compilation. |
| Frontend | React 18 + Vite + React Router 7 | Même langage que le backend ; écosystème de test mature (Playwright, axe). |
| Base de données | PostgreSQL 16 + Prisma 6 | Contraintes fortes (UNIQUE, FK, **contrainte d'exclusion** anti-chevauchement, trigger d'audit en ajout seul) ; migrations versionnées. |
| Authentification | JWT HS256 (30 min) + bcrypt (coût 10) | Sans état, simple à tester ; verrouillage de compte et limitation de débit. |
| Conteneurisation | Docker Compose (4 services) | Installation reproductible en une commande ; images non-root. |

Un seul langage (TypeScript) sur toute la pile réduit le coût cognitif pour une équipe de 2–3 personnes.

## 2. Architecture : Clean Architecture

```
backend/src/
├── domain/          Entités, Value Objects, règles métier (BR-xx), ports de repository. AUCUNE dépendance.
├── application/     Cas d'usage, contrôles de rôle et de propriété, ports techniques (Clock, AuditLog, UnitOfWork…).
├── infrastructure/  Adaptateurs : Prisma (repositories, requêtes de lecture), bcrypt, JWT, seed.
├── presentation/    Contrôleurs HTTP, DTO validés (class-validator), guards JWT/RBAC, filtre d'erreurs.
└── composition/     Racine de composition : seul endroit où les cas d'usage rencontrent le conteneur NestJS.
```

**Règle de dépendance** : `presentation → application → domain` et `infrastructure → application/domain`.
Elle est **vérifiée automatiquement** : ESLint (`no-restricted-imports`) refuse tout import de NestJS/Prisma
ou d'une couche externe depuis `domain/` ou `application/` (preuve : `docs/03`, §6.7).

Décisions notables :
- **Ports & adaptateurs** : le temps (`Clock`), les identifiants, l'audit, les transactions (`UnitOfWork`) sont des ports.
  Les cas d'usage sont donc testés en millisecondes avec des doubles en mémoire **qui effectuent un vrai rollback**.
- **Transactions transparentes** : `PrismaService.inTransaction()` + `AsyncLocalStorage` ; les repositories
  rejoignent automatiquement la transaction courante. Écriture métier + entrée d'audit = atomiques.
- **CQRS allégé** : les commandes (règles métier) passent par les cas d'usage ; les lectures (listes, recherche,
  tableau de bord, dossier médical) passent par des services de requête optimisés (SQL paramétré, index trigram).
- **Défense en profondeur** : chaque règle critique est contrôlée dans le domaine **et** par la base
  (BR-01/02 contrainte d'exclusion, BR-07 UNIQUE, BR-06 CHECK, audit en ajout seul par trigger).

## 3. Rôles (4 profils)

| Rôle | Droits principaux |
|---|---|
| `ADMIN` | Utilisateurs (création, désactivation, déverrouillage), médicaments (CRUD), spécialités, suppression de patient, journal d'audit, tableau de bord global. **Pas d'accès aux dossiers médicaux.** |
| `RECEPTIONIST` | Patients (création, recherche, coordonnées), prise/confirmation/arrivée/annulation de RDV, délivrance d'ordonnance. **Pas d'accès aux dossiers médicaux.** |
| `DOCTOR` | Son agenda uniquement ; arrivée/fin de ses RDV ; notes cliniques ; ordonnances (brouillon, lignes, signature, annulation) ; dossier médical des patients **avec qui il a une relation de soin**. |
| `PATIENT` | Ses propres RDV (demande, annulation ≥ 24 h), son dossier médical, ses ordonnances signées/délivrées. |

Le contrôle d'accès est fait à deux niveaux : rôle (guard `@Roles`) puis **propriété** (cas d'usage).

## 4. Modèle de données

```
User 1──0..1 Doctor ──N:N── Specialty          (table DoctorSpecialty)
User 1──0..1 Patient
Patient 1──N Appointment N──1 Doctor
Appointment 1──N ConsultationNote
Appointment 1──N Prescription ──N:N── Medication   (table PrescriptionItem : posologie, quantité, durée)
AuditLog N──1 User (acteur)
```

Entités métier avec CRUD : **Patient, Appointment, Prescription, Medication, Doctor** (+ User, Specialty).
Relations N-N réelles : Doctor↔Specialty, Prescription↔Medication.
Entité à fort volume : **Patient** (2 000 patients de démonstration, recherche par index trigram GIN).

## 5. Workflows à statuts

**Rendez-vous**
```
REQUESTED ──confirm──▶ CONFIRMED ──check-in──▶ CHECKED_IN ──complete──▶ COMPLETED
    │                     │  │
    └──cancel──▶ CANCELLED◀┘  └──no-show──▶ NO_SHOW
```

**Ordonnance**
```
DRAFT ──sign──▶ SIGNED ──dispense──▶ DISPENSED
  └───cancel───▶ CANCELLED ◀──cancel──┘
```
Toute transition non listée → `409 STATE_TRANSITION`. Qui peut déclencher quelle étape :
`backend/src/application/appointments/advance-appointment.use-case.ts` (table `APPOINTMENT_ACTIONS`).

## 6. Règles métier

| ID | Règle | Contrôle | Code HTTP |
|---|---|---|---|
| BR-01 | Un médecin n'a jamais deux RDV actifs qui se chevauchent. | `SchedulingPolicy` + contrainte d'exclusion PostgreSQL | 409 |
| BR-02 | Un patient n'a jamais deux RDV actifs qui se chevauchent. | `SchedulingPolicy` + contrainte d'exclusion | 409 |
| BR-03 | Créneau futur, aligné sur 15 min, 15–60 min, lun.–sam. 08:00–18:00 (Africa/Tunis). | `TimeSlot`, `SchedulingPolicy` | 422 |
| BR-04 | Un patient annule au moins 24 h avant ; le personnel peut toujours annuler. | `Appointment.cancel` | 422 |
| BR-05 | Ordonnance seulement pour un RDV `COMPLETED`, par le médecin de ce RDV. | `Prescription.draftFor` | 422 |
| BR-06 | Ordonnance modifiable seulement en `DRAFT` ; 1 à 10 lignes ; quantité > 0 ; pas de doublon. | `Prescription` + CHECK SQL | 422 |
| BR-07 | CIN (8 chiffres) et e-mail d'un patient uniques. | Cas d'usage + UNIQUE SQL | 409 |
| BR-08 | Au plus 3 RDV actifs à venir par patient. | `SchedulingPolicy` | 422 |
| BR-09 | `NO_SHOW` seulement après la fin du créneau. | `Appointment.markNoShow` | 422 |
| BR-10 | Notes cliniques : médecin du RDV, après l'arrivée du patient. | `ConsultationNote.write` | 422 |

## 7. Exigences de sécurité

| ID | Exigence | Mise en œuvre |
|---|---|---|
| SEC-01 | Verrouillage 15 min après 5 échecs de connexion. | `UserAccount` (domaine), persistance hors rollback |
| SEC-02 | Moindre privilège sur les données de santé ; chaque lecture de dossier est auditée. | `GetMedicalRecordUseCase` |
| SEC-03 | Limitation de débit des connexions par IP (20/min, configurable). | `LoginRateLimitGuard` |
| SEC-04 | Mot de passe : 10+ caractères, majuscule, minuscule, chiffre, symbole ; bcrypt. | DTO `CreateUserDto`, `BcryptPasswordHasher` |
| SEC-05 | Durcissement HTTP : en-têtes (helmet + nginx CSP stricte), corps ≤ 100 ko, liste blanche des champs (anti mass-assignment), pas de stack trace. | `bootstrap.ts`, `ErrorFilter`, `nginx/` |
| SEC-06 | Message d'erreur de connexion identique (pas d'énumération) + temps constant (bcrypt factice). | `LoginUseCase`, `BcryptPasswordHasher` |
| SEC-07 | Configuration validée au démarrage (secret JWT ≥ 32 caractères). | `env.validation.ts` |

## 8. Journal d'audit

Actions tracées (qui, quoi, quand, cible, détails non médicaux) : connexions réussies/échouées, création/modification
d'utilisateur, création/modification/suppression de patient, **consultation de dossier médical**, ajout de note,
chaque transition de RDV et d'ordonnance, modifications du catalogue. La table est **en ajout seul** : un trigger
PostgreSQL rejette tout UPDATE/DELETE (prouvé par test d'intégration).
