import { Injectable } from '@nestjs/common';
import { Prisma, PrescriptionStatus } from '@prisma/client';
import { PrismaService } from '../persistence/prisma.service';
import { Page, PageRequest, skipOf } from './pagination';

const DETAIL_SELECT = {
  id: true,
  appointmentId: true,
  patientId: true,
  doctorId: true,
  status: true,
  signedAt: true,
  createdAt: true,
  patient: { select: { firstName: true, lastName: true, nationalId: true } },
  doctor: { select: { user: { select: { fullName: true } } } },
  items: {
    select: {
      medicationId: true,
      dosage: true,
      quantity: true,
      durationDays: true,
      medication: { select: { name: true, form: true, strength: true } },
    },
  },
} satisfies Prisma.PrescriptionSelect;

export type PrescriptionDetail = Prisma.PrescriptionGetPayload<{ select: typeof DETAIL_SELECT }>;

export interface PrescriptionFilters {
  patientId?: string;
  doctorId?: string;
  status?: PrescriptionStatus;
  statusIn?: PrescriptionStatus[];
}

@Injectable()
export class PrescriptionQueries {
  constructor(private readonly prisma: PrismaService) {}

  async list(filters: PrescriptionFilters, paging: PageRequest): Promise<Page<PrescriptionDetail>> {
    const where: Prisma.PrescriptionWhereInput = {
      patientId: filters.patientId,
      doctorId: filters.doctorId,
      status: filters.status ?? (filters.statusIn ? { in: filters.statusIn } : undefined),
    };
    const [items, total] = await Promise.all([
      this.prisma.prescription.findMany({
        where,
        select: DETAIL_SELECT,
        orderBy: { createdAt: 'desc' },
        skip: skipOf(paging),
        take: paging.pageSize,
      }),
      this.prisma.prescription.count({ where }),
    ]);
    return { items, total, ...paging };
  }

  findById(id: string): Promise<PrescriptionDetail | null> {
    return this.prisma.prescription.findUnique({ where: { id }, select: DETAIL_SELECT });
  }
}
