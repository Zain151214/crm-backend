import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ListNotesDto } from './dto/list-notes.dto';
import { CreateNoteDto } from './dto/create-note.dto';
import { Prisma } from '../../generated/prisma/client';
import { AuthUser } from '../auth/types/auth-user.type';
import { PrismaService } from '../prisma/prisma.service';
import { parseLimit, parsePage } from '../common/pagination.util';
import { ActivityLogService } from '../activity-log/activity-log.service';

type NoteWithNames = {
  id: string;
  content: string;
  createdAt: Date;
  customer: { name: string };
  organization: { name: string };
  createdBy: { name: string };
};

@Injectable()
export class NotesService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ActivityLogService)
    private readonly activityLogService: ActivityLogService,
  ) {}

  async create(currentUser: AuthUser, customerId: string, dto: CreateNoteDto) {
    const customer = await this.prisma.customer.findFirst({
      where: {
        id: customerId,
        organizationId: currentUser.organizationId,
        deletedAt: null,
      },
      select: { id: true, organizationId: true },
    });

    if (!customer) {
      throw new NotFoundException('Customer not found in your organization.');
    }

    if (!customer.organizationId) {
      throw new BadRequestException(
        'Assign this customer to a user before adding notes.',
      );
    }

    const note = await this.prisma.note.create({
      data: {
        content: dto.content,
        customerId: customer.id,
        organizationId: customer.organizationId,
        createdById: currentUser.sub,
      },
      select: {
        id: true,
        content: true,
        createdAt: true,
        customer: { select: { name: true } },
        organization: { select: { name: true } },
        createdBy: { select: { name: true } },
      },
    });

    await this.activityLogService.create({
      entityType: 'customer',
      entityId: customer.id,
      action: 'note_added',
      performedBy: currentUser.sub,
      organizationId: customer.organizationId,
    });

    return this.toNoteResponse(note);
  }

  async listByCustomer(
    currentUser: AuthUser,
    customerId: string,
    query: ListNotesDto,
  ) {
    const customer = await this.prisma.customer.findFirst({
      where: this.customerScopeForNotes(currentUser, customerId),
      select: { id: true },
    });

    if (!customer) {
      throw new NotFoundException('Customer not found in your organization.');
    }

    const page = parsePage(query.page, 1);
    const limit = parseLimit(query.limit, 20, 100);
    const skip = (page - 1) * limit;
    const search = query.search?.trim();

    const where: Prisma.NoteWhereInput = {
      customerId: customer.id,
      ...(currentUser.role === 'admin'
        ? {}
        : { organizationId: currentUser.organizationId }),
      ...(search ? { content: { contains: search, mode: 'insensitive' } } : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.note.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          content: true,
          createdAt: true,
          customer: { select: { name: true } },
          organization: { select: { name: true } },
          createdBy: { select: { name: true } },
        },
      }),
      this.prisma.note.count({ where }),
    ]);

    return {
      data: rows.map((n) => this.toNoteResponse(n)),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  async getById(currentUser: AuthUser, customerId: string, noteId: string) {
    const customer = await this.prisma.customer.findFirst({
      where: this.customerScopeForNotes(currentUser, customerId),
      select: { id: true },
    });

    if (!customer) {
      throw new NotFoundException('Customer not found in your organization.');
    }

    const where: Prisma.NoteWhereInput = {
      id: noteId,
      customerId: customer.id,
      ...(currentUser.role === 'admin'
        ? {}
        : { organizationId: currentUser.organizationId }),
    };

    const note = await this.prisma.note.findFirst({
      where,
      select: {
        id: true,
        content: true,
        createdAt: true,
        customer: { select: { name: true } },
        organization: { select: { name: true } },
        createdBy: { select: { name: true } },
      },
    });

    if (!note) {
      throw new NotFoundException('Note not found.');
    }

    return this.toNoteResponse(note);
  }

  private toNoteResponse(note: NoteWithNames) {
    return {
      id: note.id,
      content: note.content,
      createdAt: note.createdAt,
      customerName: note.customer.name,
      organizationName: note.organization.name,
      createdByName: note.createdBy.name,
    };
  }

  private customerScopeForNotes(
    currentUser: AuthUser,
    customerId: string,
  ): Prisma.CustomerWhereInput {
    const base: Prisma.CustomerWhereInput = {
      id: customerId,
      deletedAt: null,
    };

    if (currentUser.role === 'admin') {
      return base;
    }

    return {
      ...base,
      assignedToId: currentUser.sub,
      organizationId: currentUser.organizationId,
    };
  }
}
