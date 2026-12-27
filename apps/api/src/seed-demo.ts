/**
 * Datos de demostración: negocio con usuarios, catálogo, clientes, rutas, ventas, cobros y un corte.
 * Usa los servicios reales (misma lógica que la API). Idempotente: si ya existe, no hace nada.
 *   pnpm --filter @muebles/api seed:demo
 */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { randomUUID } from 'node:crypto';
import type { Rol } from '@muebles/shared';
import { AppModule } from './app.module';
import { AuthService } from './auth/auth.service';
import type { AuthUser } from './common/auth-user';
import { AbonosService } from './cobranza/abonos.service';
import { RendicionesService } from './cobranza/rendiciones.service';
import { PrismaService } from './prisma/prisma.service';
import { UsuariosService } from './usuarios/usuarios.service';
import { GastosService } from './gastos/gastos.service';
import { CotizacionesService } from './cotizaciones/cotizaciones.service';
import { VentasService } from './ventas/ventas.service';

const PASSWORD = 'demo1234';
const DIA = 86_400_000;

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const prisma = app.get(PrismaService);
  const auth = app.get(AuthService);
  const usuarios = app.get(UsuariosService);
  const ventas = app.get(VentasService);
  const cotizaciones = app.get(CotizacionesService);
  const gastos = app.get(GastosService);
  const abonos = app.get(AbonosService);
  const rendiciones = app.get(RendicionesService);

  if (await prisma.usuario.findUnique({ where: { email: 'dueno@demo.com' } })) {
    console.log('El demo ya existe (dueno@demo.com). Nada que hacer.');
    return app.close();
  }

  // Planes (si aún no se corrió db:seed).
  const plan =
    (await prisma.plan.findUnique({ where: { nombre: 'Pro' } })) ??
    (await prisma.plan.create({ data: { nombre: 'Pro', precioMensual: 699, maxUsuarios: 20, maxClientes: 2000 } }));

  await auth.registro({ negocio: 'Mueblería Demo', nombre: 'Carlos Mendoza', email: 'dueno@demo.com', password: PASSWORD, planId: plan.id });
  const dueno = await prisma.usuario.findUniqueOrThrow({ where: { email: 'dueno@demo.com' } });
  const toAuth = (u: { id: string; negocioId: string; nombre: string; email: string; rol: string }): AuthUser => ({
    id: u.id, negocioId: u.negocioId, nombre: u.nombre, email: u.email, rol: u.rol as Rol, membresiaVigente: true,
  });
  const admin = toAuth(dueno);

  const crearU = async (nombre: string, email: string, rol: Rol) =>
    toAuth(await usuarios.crear(admin, { nombre, email, password: PASSWORD, rol, telefono: '5551234567' }).then((u) => ({ ...u, negocioId: admin.negocioId })));
  const laura = await crearU('Laura Vendedora', 'vendedor@demo.com', 'VENDEDOR');
  const pedro = await crearU('Pedro Cobrador', 'cobrador@demo.com', 'COBRADOR');
  const ana = await crearU('Ana Vende y Cobra', 'mixto@demo.com', 'VENDEDOR_COBRADOR');
  // Ejemplo de comisión por monto fijo: Pedro gana $10 por cada cobro (los demás usan el % del negocio).
  await prisma.usuario.update({ where: { id: pedro.id }, data: { comisionCobroFija: 10 } });

  const nid = admin.negocioId;
  const prod = async (nombre: string, costo: number, precioContado: number, precioCredito: number, stock: number) => {
    const p = await prisma.producto.create({ data: { negocioId: nid, nombre, costo, precioContado, precioCredito, stock } });
    // También el inventario inicial queda en la bitácora.
    await prisma.movimientoInventario.create({ data: { negocioId: nid, productoId: p.id, tipo: 'ENTRADA', cantidad: stock, stockDespues: stock, costo, usuarioId: dueno.id, nota: 'Inventario inicial' } });
    return p;
  };
  const colchon = await prod('Colchón matrimonial', 1000, 2200, 4000, 20);
  const comedor = await prod('Comedor 4 sillas', 2500, 4800, 9000, 8);
  const ropero = await prod('Ropero 3 puertas', 1800, 3500, 6500, 10);
  const litera = await prod('Litera con colchones', 2200, 4200, 7800, 6);
  const refri = await prod('Refrigerador 9 pies', 5000, 9000, 15000, 5);
  const estufa = await prod('Estufa 4 quemadores', 2000, 4000, 7200, 7);

  const rutaNorte = await prisma.ruta.create({ data: { negocioId: nid, nombre: 'Ruta Norte', cobradorId: pedro.id } });
  const rutaCentro = await prisma.ruta.create({ data: { negocioId: nid, nombre: 'Ruta Centro', cobradorId: ana.id } });

  const nombres = [
    ['María López', 'Calle Hidalgo 123, Col. Centro'],
    ['José Ramírez', 'Av. Juárez 45, Col. Norte'],
    ['Lucía Hernández', 'Calle 5 de Mayo 89'],
    ['Miguel Torres', 'Privada Los Pinos 12'],
    ['Rosa Martínez', 'Calle Morelos 301'],
    ['Juan Pérez', 'Av. Reforma 77, Col. Obrera'],
    ['Carmen Díaz', 'Calle Allende 15'],
    ['Roberto Sánchez', 'Calle Guerrero 220'],
  ];
  const clientes = [];
  for (const [i, [nombre, domicilio]] of nombres.entries()) {
    clientes.push(
      await prisma.cliente.create({
        data: { negocioId: nid, nombre, domicilio, telefono: `55${String(10000000 + i * 1111111).slice(0, 8)}`, avalNombre: i % 2 ? 'Familiar de ' + nombre.split(' ')[0] : null },
      }),
    );
  }

  const primerPago = (semanasAtras: number) => new Date(Date.now() - semanasAtras * 7 * DIA);

  // [cliente, producto, vendedor, ruta/cobrador, enganche, nPagos, montoPago, semanasAtrás, cuotasPagadas]
  const plan8 = [
    [0, colchon, laura, rutaNorte, pedro, 400, 36, 100, 6, 7],
    [1, comedor, laura, rutaNorte, pedro, 900, 54, 150, 8, 5],
    [2, ropero, ana, rutaCentro, ana, 500, 40, 150, 4, 5],
    [3, litera, laura, rutaNorte, pedro, 0, 52, 150, 10, 4],
    [4, refri, ana, rutaCentro, ana, 1500, 45, 300, 3, 4],
    [5, estufa, laura, rutaNorte, pedro, 700, 52, 125, 12, 13],
    [6, colchon, ana, rutaCentro, ana, 400, 36, 100, 1, 2],
    [7, comedor, laura, rutaNorte, pedro, 900, 54, 150, 0, 0],
  ] as const;

  for (const [ci, p, vend, ruta, cob, enganche, n, monto, semanas, pagadas] of plan8) {
    const venta = await ventas.crear(vend, {
      clienteId: clientes[ci].id,
      rutaId: ruta.id,
      cobradorId: cob.id,
      items: [{ productoId: p.id, cantidad: 1 }],
      enganche,
      numPagos: n,
      montoPago: monto,
      periodicidad: 'SEMANAL',
      fechaPrimerPago: primerPago(semanas),
      metodoEnganche: 'EFECTIVO',
    });
    // La última venta (semanas = 0) queda pendiente de entregar para mostrar el flujo.
    if (semanas > 0) await ventas.entregar(vend, venta.id, { nota: 'Entregado en domicilio' });
    for (let k = 0; k < pagadas; k++) {
      await abonos.registrar(cob, {
        ventaId: venta.id,
        monto,
        metodo: 'EFECTIVO',
        pagadoPor: k % 3 === 0 ? 'Esposa del cliente' : nombres[ci][0],
        idCliente: randomUUID(),
        fecha: new Date(primerPago(semanas).getTime() + k * 7 * DIA + 10 * 3600_000),
      });
    }
  }

  // Cotizaciones de ejemplo: una a un prospecto y otra a un cliente existente.
  const manana = new Date(Date.now() + 7 * DIA);
  await cotizaciones.crear(laura, {
    nombreCliente: 'Rosa Elena Vargas', telefonoCliente: '5598765432',
    items: [{ productoId: ropero.id, cantidad: 1 }], enganche: 300, numPagos: 40, montoPago: 150,
    periodicidad: 'SEMANAL', fechaPrimerPago: manana, vigenciaDias: 7,
  });
  await cotizaciones.crear(ana, {
    clienteId: clientes[1].id,
    items: [{ productoId: colchon.id, cantidad: 2 }], enganche: 400, numPagos: 30, montoPago: 200,
    periodicidad: 'SEMANAL', fechaPrimerPago: manana, vigenciaDias: 10, notas: 'Incluye entrega gratis',
  });

  // Corte de Ana con una diferencia de −$50 (entregó de menos).
  // Gastos: Ana carga gasolina (la aprueba el dueño al registrarla) y Pedro una pendiente de aprobar.
  await gastos.crear(ana, { categoria: 'GASOLINA', monto: 100, nota: 'Gasolina ruta centro' });
  const gAna = await prisma.gasto.findFirstOrThrow({ where: { usuarioId: ana.id } });
  await gastos.revisar(admin, gAna.id, { aprobar: true });
  await gastos.crear(pedro, { categoria: 'GASOLINA', monto: 150, nota: 'Gasolina ruta norte' });

  const pendAna = (await rendiciones.pendientes(admin)).find((x) => x.cobrador.id === ana.id);
  if (pendAna) await rendiciones.crear(admin, { cobradorId: ana.id, montoEntregado: pendAna.aEntregar - 50, nota: 'Faltaron $50 (los repone mañana)' });

  console.log('\n✔ Demo listo. Todos con contraseña:', PASSWORD);
  console.log('  Dueño:            dueno@demo.com');
  console.log('  Vendedor:         vendedor@demo.com');
  console.log('  Cobrador:         cobrador@demo.com');
  console.log('  Vende y cobra:    mixto@demo.com\n');
  await app.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
