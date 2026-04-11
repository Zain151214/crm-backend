import 'dotenv/config';
import { Pool } from 'pg';
import { hash } from 'bcryptjs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is not set.');
}

const adapter = new PrismaPg(
  new Pool({ connectionString: process.env.DATABASE_URL }),
);
const prisma = new PrismaClient({ adapter });

async function main() {
  let organization = await prisma.organization.findFirst({
    where: { name: 'Default Organization' },
  });

  if (!organization) {
    organization = await prisma.organization.create({
      data: {
        name: 'Default Organization',
      },
    });
  }

  const adminPasswordHash = await hash('Admin@123', 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@gmail.com' },
    update: {
      name: 'Admin',
      role: 'admin',
      organizationId: organization.id,
      passwordHash: adminPasswordHash,
    },
    create: {
      email: 'admin@gmail.com',
      name: 'Admin',
      role: 'admin',
      organizationId: organization.id,
      passwordHash: adminPasswordHash,
    },
  });
  console.log('Admin user created:', admin);
}

main()
  .catch((e) => console.error(e))
  .finally(async () => {
    await prisma.$disconnect();
  });
