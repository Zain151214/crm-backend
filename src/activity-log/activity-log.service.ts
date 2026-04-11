import { Inject, Injectable } from '@nestjs/common';
import { AuthUser } from '../auth/types/auth-user.type';
import { PrismaService } from '../prisma/prisma.service';
import { parseLimit, parsePage } from '../common/pagination.util';
import { ListActivityLogsDto } from './dto/list-activity-logs.dto';

type ActivityAction =
  | 'created'
  | 'updated'
  | 'deleted'
  | 'restored'
  | 'note_added'
  | 'assigned';

@Injectable()
export class ActivityLogService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  create(input: {
    entityType: string;
    entityId: string;
    action: ActivityAction;
    performedBy: string;
    organizationId: string;
  }) {
    return this.prisma.activityLog.create({ data: input });
  }

  async list(currentUser: AuthUser, query: ListActivityLogsDto) {
    const page = parsePage(query.page, 1);
    const limit = parseLimit(query.limit, 20, 100);
    const skip = (page - 1) * limit;

    const where = {
      ...(currentUser.role === 'admin'
        ? {}
        : { organizationId: currentUser.organizationId }),
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(query.action ? { action: query.action } : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.activityLog.findMany({
        where,
        skip,
        take: limit,
        orderBy: { timestamp: 'desc' },
      }),
      this.prisma.activityLog.count({ where }),
    ]);

    const customerIds = [
      ...new Set(
        rows.filter((r) => r.entityType === 'customer').map((r) => r.entityId),
      ),
    ];
    const customerNames =
      customerIds.length === 0
        ? []
        : await this.prisma.customer.findMany({
            where: { id: { in: customerIds } },
            select: { id: true, name: true },
          });
    const entityNameById = new Map(
      customerNames.map((c): [string, string] => [c.id, c.name]),
    );

    const performerIds = [...new Set(rows.map((r) => r.performedBy))];
    const performers =
      performerIds.length === 0
        ? []
        : await this.prisma.user.findMany({
            where: { id: { in: performerIds } },
            select: { id: true, name: true },
          });
    const performerNameById = new Map(
      performers.map((u): [string, string] => [u.id, u.name]),
    );

    const data = rows.map(({ entityId, performedBy, ...rest }) => ({
      ...rest,
      entityName:
        rest.entityType === 'customer'
          ? (entityNameById.get(entityId) ?? null)
          : null,
      performedByName: performerNameById.get(performedBy) ?? null,
    }));

    return {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    };
  }
}
