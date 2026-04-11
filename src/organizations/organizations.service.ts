import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { parseLimit, parsePage } from '../common/pagination.util';
import { ListOrganizationsDto } from './dto/list-organizations.dto';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { DEFAULT_ORGANIZATION_NAME } from './organizations.constants';

@Injectable()
export class OrganizationsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async create(dto: CreateOrganizationDto) {
    const name = dto.name.trim();
    try {
      return await this.prisma.organization.create({
        data: { name },
        select: { id: true, name: true, createdAt: true },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'An organization with this name already exists.',
        );
      }
      throw error;
    }
  }

  async getByIdForAdmin(organizationId: string) {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: {
        id: true,
        name: true,
        createdAt: true,
        users: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            createdAt: true,
          },
          orderBy: { name: 'asc' },
        },
      },
    });

    if (!organization) {
      throw new NotFoundException('Organization not found.');
    }

    return organization;
  }

  async listAllExceptDefault(query: ListOrganizationsDto) {
    const page = parsePage(query.page, 1);
    const limit = parseLimit(query.limit, 20, 100);
    const skip = (page - 1) * limit;
    const search = query.search?.trim();

    const where: Prisma.OrganizationWhereInput = {
      name: { not: DEFAULT_ORGANIZATION_NAME },
      ...(search
        ? {
            AND: [{ name: { contains: search, mode: 'insensitive' } }],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.organization.findMany({
        where,
        skip,
        take: limit,
        select: {
          id: true,
          name: true,
          createdAt: true,
          _count: {
            select: { users: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.organization.count({ where }),
    ]);

    return {
      data: items,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    };
  }
}
