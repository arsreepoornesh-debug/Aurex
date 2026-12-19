import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🔄 Checking system staff accounts and package catalog...');

  // 1. Ensure RBAC Staff Accounts Exist (Only 3: Owner, Manager, Receptionist)
  const passwordOwner = await bcrypt.hash('AurexOwner@2026', 10);
  const passwordManager = await bcrypt.hash('AurexManager@2026', 10);
  const passwordReceptionist = await bcrypt.hash('AurexRecp@2026', 10);

  // Upsert Owner
  await prisma.user.upsert({
    where: { email: 'owner@aurex.com' },
    update: { name: 'Prasan', passwordHash: passwordOwner, role: 'OWNER', active: true },
    create: {
      name: 'Prasan',
      email: 'owner@aurex.com',
      passwordHash: passwordOwner,
      role: 'OWNER',
      phone: '+91 98000 11111',
      active: true,
    },
  });

  // Upsert Manager
  await prisma.user.upsert({
    where: { email: 'manager@aurex.com' },
    update: { name: '', passwordHash: passwordManager, role: 'MANAGER', active: true },
    create: {
      name: '',
      email: 'manager@aurex.com',
      passwordHash: passwordManager,
      role: 'MANAGER',
      phone: '+91 98000 22222',
      active: true,
    },
  });

  // Upsert Receptionist
  await prisma.user.upsert({
    where: { email: 'receptionist@aurex.com' },
    update: { name: '', passwordHash: passwordReceptionist, role: 'RECEPTIONIST', active: true },
    create: {
      name: '',
      email: 'receptionist@aurex.com',
      passwordHash: passwordReceptionist,
      role: 'RECEPTIONIST',
      phone: '+91 98000 33333',
      active: true,
    },
  });

  console.log('✅ Verified 3 Staff Accounts (Owner, Manager, Receptionist)');

  // 2. Ensure Master Package Catalog exists with the 5 approved commercial categories (7 Tiers, GST Inclusive)
  const masterCatalog = [
    {
      name: 'Annual Membership (12 Months)',
      serviceType: 'ANNUAL_MEMBERSHIP',
      sessionCount: 0,
      price: 17500,
      validityDays: 365,
    },
    {
      name: 'Semi-Private Training (12 Sessions)',
      serviceType: 'SEMI_PRIVATE',
      sessionCount: 12,
      price: 8000,
      validityDays: 60,
    },
    {
      name: 'Semi-Private Training (20 Sessions)',
      serviceType: 'SEMI_PRIVATE',
      sessionCount: 20,
      price: 12000,
      validityDays: 90,
    },
    {
      name: 'One-on-One Personal Training (12 Sessions)',
      serviceType: 'PREMIUM',
      sessionCount: 12,
      price: 12000,
      validityDays: 60,
    },
    {
      name: 'One-on-One Personal Training (20 Sessions)',
      serviceType: 'PREMIUM',
      sessionCount: 20,
      price: 18000,
      validityDays: 90,
    },
    {
      name: 'Senior Citizens Group Program (2 Sessions/Week)',
      serviceType: 'SENIOR_CITIZENS',
      sessionCount: 8,
      price: 6000,
      validityDays: 30,
    },
    {
      name: "Women's Group Program (3 Sessions/Week)",
      serviceType: 'WOMENS_GROUP',
      sessionCount: 12,
      price: 7500,
      validityDays: 30,
    },
  ];

  // Remove obsolete packages with no enrolled clientPackages
  const obsoletePackages = await prisma.package.findMany({
    where: {
      OR: [
        { serviceType: 'LUXURY' },
        { price: { in: [24000, 42000, 46000, 48000] } },
      ],
    },
    include: { _count: { select: { clientPackages: true } } },
  });
  for (const oldPkg of obsoletePackages) {
    if (oldPkg._count.clientPackages === 0) {
      await prisma.package.delete({ where: { id: oldPkg.id } });
    }
  }

  for (const item of masterCatalog) {
    const existing = await prisma.package.findFirst({
      where: { serviceType: item.serviceType, sessionCount: item.sessionCount },
    });
    if (existing) {
      await prisma.package.update({
        where: { id: existing.id },
        data: { ...item, active: true },
      });
    } else {
      await prisma.package.create({
        data: { ...item, active: true },
      });
    }
  }

  // 3. Ensure Specialists exist
  const existingSpecs = await prisma.specialist.count();
  if (existingSpecs === 0) {
    await prisma.specialist.createMany({
      data: [
        {
          name: 'Dr. Raghav Mehta',
          email: 'raghav.mehta@aurex.com',
          phone: '+91 98111 00001',
          specialization: 'Clinical Exercise Physiologist & Spine Rehab',
          bio: 'Former sports physio with 12+ years experience in lumbar spine biomechanics & functional rehabilitation.',
          colorCode: '#10B981',
          active: true,
        },
        {
          name: 'Priya Sharma',
          email: 'priya.sharma@aurex.com',
          phone: '+91 98111 00002',
          specialization: 'Medical Fitness & Post-Cardiac Rehab',
          bio: 'ACSM Certified Clinical Exercise Specialist focused on metabolic conditioning and cardiovascular safety.',
          colorCode: '#3B82F6',
          active: true,
        },
        {
          name: 'Dr. Arjun Verma',
          email: 'arjun.verma@aurex.com',
          phone: '+91 98111 00003',
          specialization: 'Sports Biomechanics & Knee Joint Mechanics',
          bio: 'Specialist in ACL reconstruction post-rehab and functional hypertrophy.',
          colorCode: '#F59E0B',
          active: true,
        },
      ],
    });
  }

  console.log('✅ System initialization complete.');
}

main()
  .catch((e) => {
    console.error('❌ Error during system verification:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
