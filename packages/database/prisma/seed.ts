import { PrismaClient } from '../src/generated/client';

const prisma = new PrismaClient();

async function main() {
  await prisma.plan.upsert({
    where: { nombre: 'Básico' },
    update: {},
    create: { nombre: 'Básico', precioMensual: 299, maxUsuarios: 5, maxClientes: 300, maxVentasMes: 100 },
  });
  await prisma.plan.upsert({
    where: { nombre: 'Pro' },
    update: {},
    create: { nombre: 'Pro', precioMensual: 699, maxUsuarios: 20, maxClientes: 2000, maxVentasMes: null },
  });
  console.log('Seed OK: planes creados (precios provisionales).');
}

main().finally(() => prisma.$disconnect());
