import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');
  const password = await argon2.hash('password123');

  // Create standard user
  const user = await prisma.account.upsert({
    where: { mobile: '1234567890' },
    update: {},
    create: {
      mobile: '1234567890',
      password,
      role: 'USER',
      firstName: 'Test',
      lastName: 'User',
      userProfile: { create: {} }
    },
  });

  // Create standard driver
  const driver = await prisma.account.upsert({
    where: { mobile: '0987654321' },
    update: {},
    create: {
      mobile: '0987654321',
      password,
      role: 'DRIVER',
      firstName: 'Test',
      lastName: 'Driver',
      driverProfile: {
        create: {
          isOnline: true,
          vehicleType: 'TRUCK'
        }
      }
    },
  });

  console.log({ user, driver });

  // Phase 04 Pilot Configuration: Vehicle Categories
  console.log('Seeding Phase 04 Vehicle Categories...');
  await prisma.vehicleCategory.upsert({
    where: { name: 'Shehzore' },
    update: {},
    create: {
      name: 'Shehzore',
      minPayloadCapacity: 500,
      maxPayloadCapacity: 1500,
      dimensionLength: 10,
      dimensionWidth: 5,
      dimensionHeight: 6,
    },
  });

  await prisma.vehicleCategory.upsert({
    where: { name: 'Mazda 22ft' },
    update: {},
    create: {
      name: 'Mazda 22ft',
      minPayloadCapacity: 2000,
      maxPayloadCapacity: 5000,
      dimensionLength: 22,
      dimensionWidth: 7,
      dimensionHeight: 8,
    },
  });

  await prisma.vehicleCategory.upsert({
    where: { name: '18-Wheeler' },
    update: {},
    create: {
      name: '18-Wheeler',
      minPayloadCapacity: 10000,
      maxPayloadCapacity: 30000,
      dimensionLength: 48,
      dimensionWidth: 8,
      dimensionHeight: 10,
    },
  });

  // Service Areas
  console.log('Seeding Service Areas...');
  await prisma.serviceArea.upsert({
    where: { name: 'Lahore' },
    update: {},
    create: {
      name: 'Lahore',
    },
  });

  await prisma.serviceArea.upsert({
    where: { name: 'Karachi' },
    update: {},
    create: {
      name: 'Karachi',
    },
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
