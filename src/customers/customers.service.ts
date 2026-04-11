import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { AuthUser } from '../auth/types/auth-user.type';
import { PrismaService } from '../prisma/prisma.service';
import { ListCustomersDto } from './dto/list-customers.dto';
import { AssignCustomerDto } from './dto/assign-customer.dto';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';
import { parseLimit, parsePage } from '../common/pagination.util';
import { ActivityLogService } from '../activity-log/activity-log.service';
import { MAX_ACTIVE_CUSTOMERS_PER_ORGANIZATION } from '../organizations/organizations.constants';

@Injectable()
export class CustomersService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ActivityLogService)
    private readonly activityLogService: ActivityLogService,
  ) {}

  async create(currentUser: AuthUser, dto: CreateCustomerDto) {
    if (dto.assignedToId) {
      throw new BadRequestException(
        'Do not pass assignedToId during creation. Assign the customer via /customers/:id/assign.',
      );
    }

    const customer = await this.prisma.customer.create({
      data: {
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        organizationId: null,
        assignedToId: null,
      },
    });

    await this.activityLogService.create({
      entityType: 'customer',
      entityId: customer.id,
      action: 'created',
      performedBy: currentUser.sub,
      organizationId: currentUser.organizationId,
    });

    return customer;
  }

  async list(currentUser: AuthUser, query: ListCustomersDto) {
    const page = parsePage(query.page, 1);
    const limit = parseLimit(query.limit, 20, 100);
    const skip = (page - 1) * limit;

    const where: Prisma.CustomerWhereInput = {
      ...this.buildCustomerScope(currentUser),
      deletedAt: null,
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { email: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.customer.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.customer.count({ where }),
    ]);

    return {
      data: items,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  async listDeleted(currentUser: AuthUser, query: ListCustomersDto) {
    const page = parsePage(query.page, 1);
    const limit = parseLimit(query.limit, 20, 100);
    const skip = (page - 1) * limit;

    const where: Prisma.CustomerWhereInput = {
      ...this.buildCustomerScope(currentUser),
      NOT: { deletedAt: null },
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { email: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.customer.findMany({
        where,
        skip,
        take: limit,
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.customer.count({ where }),
    ]);

    return {
      data: items,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  async getById(currentUser: AuthUser, customerId: string) {
    const customer = await this.prisma.customer.findFirst({
      where: {
        id: customerId,
        ...this.buildCustomerScope(currentUser),
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        organizationId: true,
        assignedToId: true,
        createdAt: true,
        updatedAt: true,
        deletedAt: true,
        organization: {
          select: { id: true, name: true },
        },
        assignedTo: {
          select: { id: true, name: true },
        },
        notes: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            content: true,
            createdAt: true,
            createdBy: {
              select: { id: true, name: true },
            },
          },
        },
      },
    });

    if (!customer) {
      throw new NotFoundException('Customer not found in your organization.');
    }

    return {
      id: customer.id,
      name: customer.name,
      email: customer.email,
      phone: customer.phone,
      organizationId: customer.organizationId,
      assignedToId: customer.assignedToId,
      createdAt: customer.createdAt,
      updatedAt: customer.updatedAt,
      deletedAt: customer.deletedAt,
      organizationName: customer.organization?.name ?? null,
      assignedToName: customer.assignedTo?.name ?? null,
      notes: customer.notes.map((note) => ({
        id: note.id,
        content: note.content,
        createdAt: note.createdAt,
        createdByName: note.createdBy.name,
      })),
    };
  }

  async assignCustomer(
    currentUser: AuthUser,
    customerId: string,
    dto: AssignCustomerDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const customer = await tx.customer.findFirst({
        where: {
          id: customerId,
          deletedAt: null,
        },
      });

      if (!customer) {
        throw new NotFoundException('Customer not found in your organization.');
      }

      const assignee = await tx.user.findFirst({
        where: {
          id: dto.userId,
        },
      });

      if (!assignee) {
        throw new NotFoundException('User not found.');
      }

      const targetOrganizationId = assignee.organizationId;

      await tx.$queryRaw`
        SELECT id FROM "Organization"
        WHERE id = ${targetOrganizationId}
        FOR UPDATE
      `;

      await tx.$queryRaw`
        SELECT id FROM "User"
        WHERE id = ${dto.userId}
        FOR UPDATE
      `;

      const activeAssignedCount = await tx.customer.count({
        where: {
          assignedToId: dto.userId,
          deletedAt: null,
        },
      });

      if (activeAssignedCount >= 5 && customer.assignedToId !== dto.userId) {
        throw new ConflictException(
          'Assignment limit reached: user already has 5 active customers.',
        );
      }

      const alreadyInTargetOrganization =
        customer.organizationId === targetOrganizationId;

      const organizationActiveCustomerCount = await tx.customer.count({
        where: {
          organizationId: targetOrganizationId,
          deletedAt: null,
        },
      });

      if (
        !alreadyInTargetOrganization &&
        organizationActiveCustomerCount >= MAX_ACTIVE_CUSTOMERS_PER_ORGANIZATION
      ) {
        throw new ConflictException(
          `This organization already has the maximum of ${MAX_ACTIVE_CUSTOMERS_PER_ORGANIZATION} active customers.`,
        );
      }

      const updated = await tx.customer.update({
        where: { id: customer.id },
        data: {
          assignedToId: dto.userId,
          organizationId: targetOrganizationId,
        },
      });

      await tx.activityLog.create({
        data: {
          entityType: 'customer',
          entityId: customer.id,
          action: 'assigned',
          performedBy: currentUser.sub,
          organizationId: targetOrganizationId,
        },
      });

      return updated;
    });
  }

  async updateCustomer(
    currentUser: AuthUser,
    customerId: string,
    dto: UpdateCustomerDto,
  ) {
    const customer = await this.prisma.customer.findFirst({
      where: {
        id: customerId,
        ...this.buildCustomerScope(currentUser),
        deletedAt: null,
      },
      select: { id: true },
    });

    if (!customer) {
      throw new NotFoundException('Customer not found in your organization.');
    }

    const updated = await this.prisma.customer.update({
      where: { id: customer.id },
      data: dto,
    });

    await this.activityLogService.create({
      entityType: 'customer',
      entityId: customer.id,
      action: 'updated',
      performedBy: currentUser.sub,
      organizationId: currentUser.organizationId,
    });

    return updated;
  }

  async softDeleteCustomer(currentUser: AuthUser, customerId: string) {
    const customer = await this.prisma.customer.findFirst({
      where: {
        id: customerId,
        ...this.buildCustomerScope(currentUser),
        deletedAt: null,
      },
      select: { id: true },
    });

    if (!customer) {
      throw new NotFoundException('Customer not found in your organization.');
    }

    const deleted = await this.prisma.customer.update({
      where: { id: customer.id },
      data: { deletedAt: new Date() },
    });

    await this.activityLogService.create({
      entityType: 'customer',
      entityId: customer.id,
      action: 'deleted',
      performedBy: currentUser.sub,
      organizationId: currentUser.organizationId,
    });

    return deleted;
  }

  async restoreCustomer(currentUser: AuthUser, customerId: string) {
    const restored = await this.prisma.$transaction(async (tx) => {
      const customer = await tx.customer.findFirst({
        where: {
          id: customerId,
          ...this.buildCustomerScope(currentUser),
          NOT: { deletedAt: null },
        },
        select: { id: true, assignedToId: true },
      });

      if (!customer) {
        throw new NotFoundException(
          'Deleted customer not found in your organization.',
        );
      }

      if (!customer.assignedToId) {
        return tx.customer.update({
          where: { id: customer.id },
          data: { deletedAt: null },
        });
      }

      await tx.$queryRaw`
        SELECT id FROM "User"
        WHERE id = ${customer.assignedToId}
        FOR UPDATE
      `;

      const activeAssignedCount = await tx.customer.count({
        where: {
          assignedToId: customer.assignedToId,
          deletedAt: null,
        },
      });

      if (activeAssignedCount >= 5) {
        return tx.customer.update({
          where: { id: customer.id },
          data: {
            deletedAt: null,
            assignedToId: null,
            organizationId: null,
          },
        });
      }

      return tx.customer.update({
        where: { id: customer.id },
        data: { deletedAt: null },
      });
    });

    await this.activityLogService.create({
      entityType: 'customer',
      entityId: restored.id,
      action: 'restored',
      performedBy: currentUser.sub,
      organizationId: currentUser.organizationId,
    });

    return restored;
  }

  private buildCustomerScope(currentUser: AuthUser): Prisma.CustomerWhereInput {
    if (currentUser.role === 'admin') {
      return {};
    }

    return { assignedToId: currentUser.sub };
  }
}
