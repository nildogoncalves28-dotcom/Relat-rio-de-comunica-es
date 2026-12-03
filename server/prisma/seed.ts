import { hashPassword } from '../src/services/authentication/password.ts';
import { PrismaClient } from '@prisma/client';
import { SEED_AIRPORTS } from './seed-data.ts';
import { SEED_FLIGHTS } from './seed-flights.ts';
import { parseFlights } from '../src/services/routes-classification/flights.ts';

const prisma = new PrismaClient();

async function main() {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) throw new Error('Defina ADMIN_EMAIL e ADMIN_PASSWORD (>= 10 caracteres) no .env antes de executar o seed.');
  await prisma.user.upsert({
    where: { email: email.toLowerCase() },
    create: { email: email.toLowerCase(), name: process.env.ADMIN_NAME ?? 'Administrador', role: 'ADMIN', passwordHash: await hashPassword(password) },
    update: {},
  });
  for (const a of SEED_AIRPORTS) await prisma.airport.upsert({ where: { code: a.code }, create: a, update: { city: a.city } });
  const { flights } = parseFlights(SEED_FLIGHTS);
  for (const [flightNo, f] of Object.entries(flights)) await prisma.flightRoute.upsert({ where: { flightNo }, create: { flightNo, ...f }, update: {} });
  await prisma.appSetting.upsert({ where: { key: 'homeCountry' }, create: { key: 'homeCountry', value: 'AO' }, update: {} });
  await prisma.appSetting.upsert({ where: { key: 'regionalRegions' }, create: { key: 'regionalRegions', value: [] }, update: {} });
  console.log('Seed concluído (administrador, aeroportos e lista de voos). Nenhum dado de comunicações foi criado.');
}
main().finally(() => prisma.$disconnect());
