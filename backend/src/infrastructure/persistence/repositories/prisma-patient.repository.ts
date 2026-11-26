import { Injectable } from '@nestjs/common';
import { Patient as PatientRow } from '@prisma/client';
import { Patient } from '../../../domain/patient/patient';
import { PatientRepository } from '../../../domain/patient/patient.repository';
import { translatePersistenceError } from '../persistence-errors';
import { PrismaService } from '../prisma.service';

@Injectable()
export class PrismaPatientRepository implements PatientRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<Patient | null> {
    return toDomain(await this.prisma.db().patient.findUnique({ where: { id } }));
  }

  async findByNationalId(nationalId: string): Promise<Patient | null> {
    return toDomain(await this.prisma.db().patient.findUnique({ where: { nationalId } }));
  }

  async findByEmail(email: string): Promise<Patient | null> {
    return toDomain(await this.prisma.db().patient.findUnique({ where: { email } }));
  }

  async save(patient: Patient): Promise<void> {
    const { id, ...data } = patient.toSnapshot();
    try {
      await this.prisma.db().patient.upsert({ where: { id }, create: { id, ...data }, update: data });
    } catch (error) {
      translatePersistenceError(error, 'BR-07');
    }
  }
}

function toDomain(row: PatientRow | null): Patient | null {
  if (!row) return null;
  return Patient.restore({
    id: row.id,
    nationalId: row.nationalId,
    firstName: row.firstName,
    lastName: row.lastName,
    email: row.email,
    phone: row.phone,
    birthDate: row.birthDate,
    userId: row.userId,
  });
}
