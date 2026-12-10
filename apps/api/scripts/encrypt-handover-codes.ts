/**
 * One-off: encrypts any handover codes still stored as plaintext (rows written before encryption).
 * Safe to re-run. Usage: HANDOVER_CODE_KEY=... DATABASE_URL=... npx tsx scripts/encrypt-handover-codes.ts
 */
import { PrismaClient } from '@prisma/client';
import { encryptHandoverCode, isEncryptedHandoverCode } from '../src/common/security/shipment-secrets.js';

const prisma = new PrismaClient();

async function main() {
  let upgraded = 0;
  for (;;) {
    const rows = await prisma.shipment.findMany({
      where: {
        OR: [
          { AND: [{ otpPickup: { not: null } }, { NOT: { otpPickup: { startsWith: 'v1:' } } }] },
          { AND: [{ otpDelivery: { not: null } }, { NOT: { otpDelivery: { startsWith: 'v1:' } } }] },
        ],
      },
      select: { id: true, otpPickup: true, otpDelivery: true },
      take: 500,
    });
    if (rows.length === 0) break;
    const before = upgraded;
    for (const r of rows) {
      for (const field of ['otpPickup', 'otpDelivery'] as const) {
        const stored = r[field];
        if (stored && !isEncryptedHandoverCode(stored)) {
          // Guarded on the old value so a concurrent reset is never overwritten.
          const res = await prisma.shipment.updateMany({ where: { id: r.id, [field]: stored }, data: { [field]: encryptHandoverCode(stored, r.id, field) } });
          upgraded += res.count;
        }
      }
    }
    if (upgraded === before) break; // nothing changed (rows kept changing underneath us): stop rather than spin
  }
  console.log(`Encrypted ${upgraded} handover code(s).`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
