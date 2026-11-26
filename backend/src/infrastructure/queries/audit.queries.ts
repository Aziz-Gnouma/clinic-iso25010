import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../persistence/prisma.service';
import { Page, PageRequest, skipOf } from './pagination';

export interface AuditFilters {
  action?: string;
  actorId?: string;
  entityType?: string;
  entityId?: string;
  from?: Date;
  to?: Date;
}

const SELECT = {
  id: true,
  action: true,
  entityType: true,
  entityId: true,
  details: true,
  at: true,
  actor: { select: { id: true, email: true, fullName: true, role: true } },
} satisfies Prisma.AuditLogSelect;

export type AuditListItem = Prisma.AuditLogGetPayload<{ select: typeof SELECT }>;

@Injectable()
export class AuditQueries {
  constructor(private readonly prisma: PrismaService) {}

  async list(filters: AuditFilters, paging: PageRequest): Promise<Page<AuditListItem>> {
    const where: Prisma.AuditLogWhereInput = {
      action: filters.action,
      actorId: filters.actorId,
      entityType: filters.entityType,
      entityId: filters.entityId,
      at: { gte: filters.from, lt: filters.to },
    };
    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({ where, select: SELECT, orderBy: { at: 'desc' }, skip: skipOf(paging), take: paging.pageSize }),
      this.prisma.auditLog.count({ where }),
    ]);
    return { items, total, ...paging };
  }
}
