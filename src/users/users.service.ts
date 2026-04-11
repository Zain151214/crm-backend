import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { hash } from 'bcryptjs';
import { ListUsersDto } from './dto/list-users.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { parseLimit, parsePage } from '../common/pagination.util';

@Injectable()
export class UsersService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async create(dto: CreateUserDto) {
    const email = dto.email.trim().toLowerCase();
    const name = dto.name.trim();

    const existing = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('Email already exists.');
    }

    const organization = await this.prisma.organization.findUnique({
      where: { id: dto.organizationId },
      select: { id: true },
    });
    if (!organization) {
      throw new NotFoundException('Organization not found.');
    }

    const sameNameUser = await this.prisma.user.findFirst({
      where: {
        organizationId: dto.organizationId,
        name,
      },
      select: { id: true },
    });
    if (sameNameUser) {
      throw new ConflictException(
        'User name already exists in this organization.',
      );
    }

    const passwordHash = await hash(dto.password, 10);
    try {
      return await this.prisma.user.create({
        data: {
          name,
          email,
          role: dto.role,
          passwordHash,
          organizationId: dto.organizationId,
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          organizationId: true,
          createdAt: true,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Email already exists.');
      }
      throw error;
    }
  }

  async listAllUsersForAdmin(query: ListUsersDto) {
    const page = parsePage(query.page, 1);
    const limit = parseLimit(query.limit, 20, 100);
    const skip = (page - 1) * limit;
    const search = query.search?.trim();

    const where: Prisma.UserWhereInput = {
      role: 'member',
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
              {
                organization: {
                  name: { contains: search, mode: 'insensitive' },
                },
              },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          organizationId: true,
          createdAt: true,
          organization: {
            select: { id: true, name: true },
          },
        },
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      data: items,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  async getByIdForAdmin(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        organizationId: true,
        createdAt: true,
        organization: {
          select: { id: true, name: true },
        },
        assignedCustomers: {
          where: { deletedAt: null },
          select: {
            id: true,
            name: true,
            organizationId: true,
          },
          orderBy: { name: 'asc' },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found.');
    }

    const assignedCustomers = user.assignedCustomers.map((c) => ({
      id: c.id,
      name: c.name,
      organizationId: c.organizationId,
    }));

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId,
      createdAt: user.createdAt,
      organization: user.organization,
      assignedCustomers,
      assignedCustomerCount: assignedCustomers.length,
    };
  }
}
