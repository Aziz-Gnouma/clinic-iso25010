import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../persistence/prisma.service';

export interface DashboardFilters {
  from: Date;
  to: Date;
  doctorId?: string;
}

export interface DashboardSummary {
  period: { from: string; to: string };
  appointments: { total: number; byStatus: Record<string, number>; completionRate: number; noShowRate: number };
  perDoctor: Array<{ doctorId: string; doctorName: string; total: number }>;
  daily: Array<{ day: string; total: number }>;
  topMedications: Array<{ name: string; prescribed: number }>;
  totals: { patients: number; signedPrescriptions: number };
}

const ratio = (part: number, whole: number) => (whole === 0 ? 0 : Math.round((part / whole) * 1000) / 10);

@Injectable()
export class DashboardQueries {
  constructor(private readonly prisma: PrismaService) {}

  async summary(filters: DashboardFilters): Promise<DashboardSummary> {
    const where: Prisma.AppointmentWhereInput = {
      startAt: { gte: filters.from, lt: filters.to },
      doctorId: filters.doctorId,
    };
    const [byStatusRows, perDoctor, daily, topMedications, patients, signedPrescriptions] = await Promise.all([
      this.prisma.appointment.groupBy({ by: ['status'], where, _count: { _all: true } }),
      this.perDoctor(where),
      this.daily(filters),
      this.topMedications(filters),
      this.prisma.patient.count(),
      this.prisma.prescription.count({
        where: { signedAt: { gte: filters.from, lt: filters.to }, doctorId: filters.doctorId },
      }),
    ]);
    const byStatus = Object.fromEntries(byStatusRows.map((r) => [r.status, r._count._all]));
    const total = byStatusRows.reduce((sum, r) => sum + r._count._all, 0);
    const completed = byStatus.COMPLETED ?? 0;
    const noShow = byStatus.NO_SHOW ?? 0;

    return {
      period: { from: filters.from.toISOString(), to: filters.to.toISOString() },
      appointments: {
        total,
        byStatus,
        completionRate: ratio(completed, total),
        noShowRate: ratio(noShow, completed + noShow),
      },
      perDoctor,
      daily,
      topMedications,
      totals: { patients, signedPrescriptions },
    };
  }

  private async perDoctor(where: Prisma.AppointmentWhereInput) {
    const rows = await this.prisma.appointment.groupBy({ by: ['doctorId'], where, _count: { _all: true } });
    const doctors = await this.prisma.doctor.findMany({
      where: { id: { in: rows.map((r) => r.doctorId) } },
      select: { id: true, user: { select: { fullName: true } } },
    });
    const names = new Map(doctors.map((d) => [d.id, d.user.fullName]));
    return rows
      .map((r) => ({ doctorId: r.doctorId, doctorName: names.get(r.doctorId) ?? '?', total: r._count._all }))
      .sort((a, b) => b.total - a.total);
  }

  private daily({ from, to, doctorId }: DashboardFilters) {
    const doctorFilter = doctorId ? Prisma.sql`AND "doctorId" = ${doctorId}::uuid` : Prisma.empty;
    return this.prisma.$queryRaw<Array<{ day: string; total: number }>>`
      SELECT to_char(date_trunc('day', "startAt" AT TIME ZONE 'Africa/Tunis'), 'YYYY-MM-DD') AS day,
             count(*)::int AS total
      FROM "Appointment"
      WHERE "startAt" >= ${from} AND "startAt" < ${to} ${doctorFilter}
      GROUP BY 1 ORDER BY 1`;
  }

  private topMedications({ from, to, doctorId }: DashboardFilters) {
    const doctorFilter = doctorId ? Prisma.sql`AND p."doctorId" = ${doctorId}::uuid` : Prisma.empty;
    return this.prisma.$queryRaw<Array<{ name: string; prescribed: number }>>`
      SELECT m.name, count(*)::int AS prescribed
      FROM "PrescriptionItem" i
      JOIN "Prescription" p ON p.id = i."prescriptionId"
      JOIN "Medication" m ON m.id = i."medicationId"
      WHERE p."signedAt" >= ${from} AND p."signedAt" < ${to} ${doctorFilter}
      GROUP BY m.name ORDER BY prescribed DESC, m.name LIMIT 5`;
  }
}
