import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtSignOptions } from '@nestjs/jwt';
import { AUDIT_LOG } from '../application/ports/audit-log';
import { CLOCK } from '../application/ports/clock';
import { DOCTOR_DIRECTORY, MEDICATION_CATALOG } from '../application/ports/directories';
import { ID_GENERATOR } from '../application/ports/id-generator';
import { PASSWORD_HASHER, TOKEN_ISSUER } from '../application/ports/security';
import { UNIT_OF_WORK } from '../application/ports/unit-of-work';
import { MEDICAL_RECORD_READER } from '../application/records/medical-record';
import { USER_ACCOUNT_REPOSITORY } from '../domain/identity/user-account.repository';
import { PATIENT_REPOSITORY } from '../domain/patient/patient.repository';
import { PRESCRIPTION_REPOSITORY } from '../domain/prescription/prescription.repository';
import { APPOINTMENT_REPOSITORY } from '../domain/scheduling/appointment.repository';
import { CONSULTATION_NOTE_REPOSITORY } from '../domain/scheduling/consultation-note.repository';
import { CatalogService } from './admin/catalog.service';
import { UserAdminService } from './admin/user-admin.service';
import { PrismaService } from './persistence/prisma.service';
import { PrismaAppointmentRepository } from './persistence/repositories/prisma-appointment.repository';
import {
  PrismaAuditLog,
  PrismaConsultationNoteRepository,
  PrismaDoctorDirectory,
  PrismaMedicationCatalog,
  PrismaUnitOfWork,
  PrismaUserAccountRepository,
} from './persistence/repositories/prisma-misc.repositories';
import { PrismaPatientRepository } from './persistence/repositories/prisma-patient.repository';
import { PrismaPrescriptionRepository } from './persistence/repositories/prisma-prescription.repository';
import { AppointmentQueries } from './queries/appointment.queries';
import { AuditQueries } from './queries/audit.queries';
import { DashboardQueries } from './queries/dashboard.queries';
import { PrismaMedicalRecordReader } from './queries/medical-record.reader';
import { PatientQueries } from './queries/patient.queries';
import { PrescriptionQueries } from './queries/prescription.queries';
import {
  BcryptPasswordHasher,
  JWT_ISSUER,
  JwtTokenIssuer,
  SystemClock,
  UuidGenerator,
} from './security/security.adapters';

/** Binds every port (Symbol token) to its adapter. The only place that knows Prisma exists. */
const PORT_BINDINGS = [
  { provide: APPOINTMENT_REPOSITORY, useClass: PrismaAppointmentRepository },
  { provide: PATIENT_REPOSITORY, useClass: PrismaPatientRepository },
  { provide: PRESCRIPTION_REPOSITORY, useClass: PrismaPrescriptionRepository },
  { provide: CONSULTATION_NOTE_REPOSITORY, useClass: PrismaConsultationNoteRepository },
  { provide: USER_ACCOUNT_REPOSITORY, useClass: PrismaUserAccountRepository },
  { provide: DOCTOR_DIRECTORY, useClass: PrismaDoctorDirectory },
  { provide: MEDICATION_CATALOG, useClass: PrismaMedicationCatalog },
  { provide: MEDICAL_RECORD_READER, useClass: PrismaMedicalRecordReader },
  { provide: AUDIT_LOG, useClass: PrismaAuditLog },
  { provide: UNIT_OF_WORK, useClass: PrismaUnitOfWork },
  { provide: CLOCK, useClass: SystemClock },
  { provide: ID_GENERATOR, useClass: UuidGenerator },
  { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
  { provide: TOKEN_ISSUER, useClass: JwtTokenIssuer },
];

const READ_SIDE = [PatientQueries, AppointmentQueries, PrescriptionQueries, DashboardQueries, AuditQueries];
const ADMIN = [UserAdminService, CatalogService];

@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: {
          // Format already validated at startup (validateEnv): <number><s|m|h|d>
          expiresIn: config.getOrThrow<string>('JWT_TTL') as JwtSignOptions['expiresIn'],
          issuer: JWT_ISSUER,
          algorithm: 'HS256',
        },
        verifyOptions: { issuer: JWT_ISSUER, algorithms: ['HS256'] },
      }),
    }),
  ],
  providers: [PrismaService, ...PORT_BINDINGS, ...READ_SIDE, ...ADMIN],
  exports: [PrismaService, JwtModule, ...PORT_BINDINGS.map((b) => b.provide), ...READ_SIDE, ...ADMIN],
})
export class InfrastructureModule {}
