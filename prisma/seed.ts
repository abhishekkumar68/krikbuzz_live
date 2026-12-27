import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@krikbuzz.live').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || 'ChangeMeAdmin123!';
  const adminName = (process.env.ADMIN_NAME || 'Match Admin').trim();

  const passwordHash = await bcrypt.hash(adminPassword, 10);

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: { role: 'admin', name: adminName, passwordHash },
    create: {
      email: adminEmail,
      name: adminName,
      passwordHash,
      role: 'admin'
    }
  });

  await prisma.match.upsert({
    where: { id: 'demo' },
    update: {},
    create: {
      id: 'demo',
      title: 'Mumbai Blaze vs Delhi Strikers',
      teamA: 'Mumbai Blaze',
      teamACode: 'MUM',
      teamB: 'Delhi Strikers',
      teamBCode: 'DEL',
      venue: 'Wankhede Night Arena',
      format: 'T20',
      status: 'live',
      currentLoop: 1,
      currentInnings: 1,
      currentSeq: 0,
      scriptIndex: 0
    }
  });

  console.log(`Seeded admin (${adminEmail}) and demo match.`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
