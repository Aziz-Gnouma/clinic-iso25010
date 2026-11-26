import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../persistence/prisma.service';
import { escapeLike, Page, PageRequest, skipOf } from './pagination';

export interface PatientListItem {
  id: string;
  nationalId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  birthDate: Date;
}

@Injectable()
export class PatientQueries {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Full-text-ish search on name, email and national ID. Uses the trigram GIN index
   * (patient_search_trgm) and parameterised SQL (no injection possible).
   */
  async search(q: string | undefined, paging: PageRequest): Promise<Page<PatientListItem>> {
    const term = q?.trim() ? `%${escapeLike(q.trim().toLowerCase())}%` : null;
    const where = term
      ? Prisma.sql`WHERE lower("firstName" || ' ' || "lastName" || ' ' || "email" || ' ' || "nationalId") LIKE ${term}`
      : Prisma.empty;

    const [items, [{ total }]] = await Promise.all([
      this.prisma.$queryRaw<PatientListItem[]>`
        SELECT id, "nationalId", "firstName", "lastName", email, phone, "birthDate"
        FROM "Patient" ${where}
        ORDER BY "lastName", "firstName", id
        LIMIT ${paging.pageSize} OFFSET ${skipOf(paging)}`,
      this.prisma.$queryRaw<[{ total: number }]>`SELECT count(*)::int AS total FROM "Patient" ${where}`,
    ]);
    return { items, total, ...paging };
  }

  findById(id: string) {
    return this.prisma.patient.findUnique({
      where: { id },
      select: {
        id: true,
        nationalId: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        birthDate: true,
        userId: true,
        createdAt: true,
        _count: { select: { appointments: true, prescriptions: true } },
      },
    });
  }
}
