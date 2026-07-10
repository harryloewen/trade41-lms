import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  for (const value of ['LG1', 'GreenA']) await prisma.groupType.upsert({ where: { value }, update: {}, create: { value } });
  for (const value of ['Certificate', 'Grade']) await prisma.resultType.upsert({ where: { value }, update: {}, create: { value } });
  for (const item of [{ value: 'китоби Headway', amount: 100 }, { value: 'пардохти моҳона', amount: 300 }]) await prisma.receiptReason.upsert({ where: { value: item.value }, update: {}, create: item });
  for (const name of ['Руси 1', 'Руси 2']) await prisma.bookTitle.upsert({ where: { name }, update: {}, create: { name } });
}
main().finally(() => prisma.$disconnect());
