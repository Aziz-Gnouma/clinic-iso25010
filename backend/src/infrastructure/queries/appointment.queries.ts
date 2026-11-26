import { Injectable } from '@nestjs/common';
import { AppointmentStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../persistence/prisma.service';
import { Page, PageRequest, skipOf } from './pagination';

export interface AppointmentFilters {
  doctorId?: string;
  patientId?: string;
  status?: AppointmentStatus;
  from?: Date;
  to?: Date;
}

const LIST_SELECT = {
  id: true,
  startAt: true,
  endAt: true,
  status: true,
  reason: true,
  cancellationReason: true,
  patient: { select: { id: true, firstName: true, lastName: true, nationalId: true } },
  doctor: { select: { id: true, user: { select: { fullName: true } } } },
} satisfies Prisma.AppointmentSelect;

export type AppointmentListItem = Prisma.AppointmentGetPayload<{ select: typeof LIST_SELECT }>;

@Injectable()
export class AppointmentQueries {
  constructor(private readonly prisma: PrismaService) {}

  async list(filters: AppointmentFilters, paging: PageRequest): Promise<Page<AppointmentListItem>> {
    const where: Prisma.AppointmentWhereInput = {
      doctorId: filters.doctorId,
      patientId: filters.patientId,
      status: filters.status,
      startAt: { gte: filters.from, lt: filters.to },
    };
    const [items, total] = await Promise.all([
      this.prisma.appointment.findMany({
        where,
        select: LIST_SELECT,
        orderBy: [{ startAt: 'asc' }, { id: 'asc' }],
        skip: skipOf(paging),
        take: paging.pageSize,
      }),
      this.prisma.appointment.count({ where }),
    ]);
    return { items, total, ...paging };
  }

  findById(id: string) {
    return this.prisma.appointment.findUnique({ where: { id }, select: { ...LIST_SELECT, patientId: true, doctorId: true } });
  }
}
