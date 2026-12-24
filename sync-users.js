const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function ensureStaffAccount({ email, name, role, phone, passwordEnv }) {
  const existing = await prisma.user.findUnique({ where: { email } });

  if (existing) {
    // Never reset an existing staff password during deployment/startup.
    return prisma.user.update({
      where: { email },
      data: { name, role, active: true },
    });
  }

  const initialPassword = process.env[passwordEnv];
  if (!initialPassword) {
    throw new Error(
      `Cannot create ${role} account: set ${passwordEnv} in the deployment environment first.`
    );
  }

  const passwordHash = await bcrypt.hash(initialPassword, 12);
  return prisma.user.create({
    data: {
      name,
      email,
      passwordHash,
      role,
      phone,
      active: true,
    },
  });
}

async function syncUsers() {
  console.log('🔄 Verifying the three AUREX staff accounts...');

  await ensureStaffAccount({
    email: 'owner@aurex.com',
    name: 'Prasan',
    role: 'OWNER',
    phone: '+91 98000 11111',
    passwordEnv: 'AUREX_OWNER_INITIAL_PASSWORD',
  });

  await ensureStaffAccount({
    email: 'manager@aurex.com',
    name: '',
    role: 'MANAGER',
    phone: '+91 98000 22222',
    passwordEnv: 'AUREX_MANAGER_INITIAL_PASSWORD',
  });

  await ensureStaffAccount({
    email: 'receptionist@aurex.com',
    name: '',
    role: 'RECEPTIONIST',
    phone: '+91 98000 33333',
    passwordEnv: 'AUREX_RECEPTIONIST_INITIAL_PASSWORD',
  });

  console.log('✅ Staff accounts verified. Existing passwords were preserved.');
}

if (require.main === module) {
  syncUsers()
    .catch((err) => {
      console.error('❌ Error syncing users:', err);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}

module.exports = { syncUsers };
