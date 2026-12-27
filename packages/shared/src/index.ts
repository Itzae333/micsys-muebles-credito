import { z } from 'zod';

export * from './credito';

// ───────────── Enums ─────────────
export const Rol = z.enum(['DUENO', 'ADMIN', 'VENDEDOR', 'COBRADOR', 'VENDEDOR_COBRADOR']);
export type Rol = z.infer<typeof Rol>;

export const Periodicidad = z.enum(['SEMANAL', 'QUINCENAL', 'MENSUAL']);
export type Periodicidad = z.infer<typeof Periodicidad>;

export const MetodoPago = z.enum(['EFECTIVO', 'TRANSFERENCIA', 'TARJETA', 'OTRO']);
export type MetodoPago = z.infer<typeof MetodoPago>;

export const EstadoVenta = z.enum(['ACTIVA', 'LIQUIDADA', 'CANCELADA', 'RECUPERADA']);
export type EstadoVenta = z.infer<typeof EstadoVenta>;

/** Roles con acceso total al negocio. */
export const ROLES_ADMIN: Rol[] = ['DUENO', 'ADMIN'];
export const puedeVender = (r: Rol) => ['DUENO', 'ADMIN', 'VENDEDOR', 'VENDEDOR_COBRADOR'].includes(r);
export const puedeCobrar = (r: Rol) => ['DUENO', 'ADMIN', 'COBRADOR', 'VENDEDOR_COBRADOR'].includes(r);
export const esAdmin = (r: Rol) => ROLES_ADMIN.includes(r);

// ───────────── Auth ─────────────
export const registroSchema = z.object({
  negocio: z.string().min(2).max(120),
  nombre: z.string().min(2).max(120),
  email: z.string().email().toLowerCase(),
  password: z.string().min(8).max(100),
  planId: z.string().uuid().optional(),
});
export type RegistroInput = z.infer<typeof registroSchema>;

export const loginSchema = z.object({
  email: z.string().email().toLowerCase(),
  password: z.string().min(1),
});
export type LoginInput = z.infer<typeof loginSchema>;

// ───────────── Usuarios ─────────────
const pct = z.number().min(0).max(100);

export const crearUsuarioSchema = z.object({
  nombre: z.string().min(2).max(120),
  email: z.string().email().toLowerCase(),
  telefono: z.string().max(30).optional(),
  password: z.string().min(8).max(100),
  rol: Rol,
  comisionVentaPct: pct.nullable().optional(),
  comisionCobroPct: pct.nullable().optional(),
  /** Monto fijo por venta / por cobro; tiene prioridad sobre el porcentaje. */
  comisionVentaFija: z.number().min(0).max(1_000_000).nullable().optional(),
  comisionCobroFija: z.number().min(0).max(1_000_000).nullable().optional(),
});
export type CrearUsuarioInput = z.infer<typeof crearUsuarioSchema>;

export const actualizarUsuarioSchema = crearUsuarioSchema
  .partial()
  .extend({ activo: z.boolean().optional() });
export type ActualizarUsuarioInput = z.infer<typeof actualizarUsuarioSchema>;

// ───────────── Catálogo ─────────────
export const productoSchema = z.object({
  nombre: z.string().min(2).max(160),
  sku: z.string().max(60).nullable().optional(),
  costo: z.number().min(0),
  precioContado: z.number().min(0),
  precioCredito: z.number().min(0),
  stock: z.number().int().min(0).default(0),
  activo: z.boolean().default(true),
});
export type ProductoInput = z.infer<typeof productoSchema>;
export const actualizarProductoSchema = productoSchema.partial();

// ───────────── Inventario: surtido, entradas y ajustes ─────────────
const cantidadCompra = z.number().int().positive().max(100_000);
const costoUnitario = z.number().min(0).max(10_000_000);
/** Lista de surtido: lo que el dueño piensa comprar. */
export const crearCompraSchema = z.object({
  proveedor: z.string().max(120).nullable().optional(),
  nota: z.string().max(500).nullable().optional(),
  items: z.array(z.object({ productoId: z.string().uuid(), cantidad: cantidadCompra })).min(1).max(200),
});
export type CrearCompraInput = z.infer<typeof crearCompraSchema>;
export const actualizarCompraSchema = crearCompraSchema.partial();
/** Recepción: lo que de verdad llegó a la bodega (puede diferir de la lista, o incluir productos no listados). */
export const recibirCompraSchema = z.object({
  nota: z.string().max(500).nullable().optional(),
  items: z.array(z.object({ productoId: z.string().uuid(), cantidadRecibida: z.number().int().min(0).max(100_000), costo: costoUnitario.optional() })).min(1).max(200),
});
export type RecibirCompraInput = z.infer<typeof recibirCompraSchema>;
/** Entrada directa (sin lista previa). */
export const entradaDirectaSchema = z.object({
  proveedor: z.string().max(120).nullable().optional(),
  nota: z.string().max(500).nullable().optional(),
  items: z.array(z.object({ productoId: z.string().uuid(), cantidad: cantidadCompra, costo: costoUnitario.optional() })).min(1).max(200),
});
export type EntradaDirectaInput = z.infer<typeof entradaDirectaSchema>;
export const ajusteInventarioSchema = z.object({
  productoId: z.string().uuid(),
  stockNuevo: z.number().int().min(0).max(1_000_000),
  motivo: z.string().min(3).max(200),
});
export type AjusteInventarioInput = z.infer<typeof ajusteInventarioSchema>;

// ───────────── Clientes y rutas ─────────────
export const clienteSchema = z.object({
  nombre: z.string().min(2).max(160),
  telefono: z.string().max(30).nullable().optional(),
  domicilio: z.string().min(3).max(300),
  referenciaDomicilio: z.string().max(300).nullable().optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  avalNombre: z.string().max(160).nullable().optional(),
  avalTelefono: z.string().max(30).nullable().optional(),
  notas: z.string().max(1000).nullable().optional(),
});
export type ClienteInput = z.infer<typeof clienteSchema>;
export const actualizarClienteSchema = clienteSchema.partial();

/** Fijar la ubicación exacta (pin) de un cliente. */
export const ubicacionClienteSchema = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });

export const rutaSchema = z.object({
  nombre: z.string().min(2).max(120),
  cobradorId: z.string().uuid().nullable().optional(),
});
export type RutaInput = z.infer<typeof rutaSchema>;
export const actualizarRutaSchema = rutaSchema.partial();

// ───────────── Ventas ─────────────
export const crearVentaSchema = z.object({
  clienteId: z.string().uuid(),
  /** Si se omite, es el usuario autenticado. */
  vendedorId: z.string().uuid().optional(),
  cobradorId: z.string().uuid().nullable().optional(),
  rutaId: z.string().uuid().nullable().optional(),
  items: z
    .array(
      z.object({
        productoId: z.string().uuid(),
        cantidad: z.number().int().positive(),
        /** Precio crédito unitario; si se omite se usa el del catálogo. */
        precioCredito: z.number().positive().optional(),
      }),
    )
    .min(1),
  enganche: z.number().min(0).default(0),
  numPagos: z.number().int().min(1).max(260),
  montoPago: z.number().positive(),
  periodicidad: Periodicidad,
  fechaPrimerPago: z.coerce.date(),
  metodoEnganche: MetodoPago.default('EFECTIVO'),
});
export type CrearVentaInput = z.infer<typeof crearVentaSchema>;

// ───────────── Cotizaciones y entregas ─────────────
export const crearCotizacionSchema = z
  .object({
    /** Cliente existente; si se omite hay que dar nombreCliente (prospecto). */
    clienteId: z.string().uuid().optional(),
    nombreCliente: z.string().min(2).max(160).optional(),
    telefonoCliente: z.string().max(30).optional(),
    items: z
      .array(
        z.object({
          productoId: z.string().uuid(),
          cantidad: z.number().int().positive(),
          precioCredito: z.number().positive().optional(),
        }),
      )
      .min(1),
    enganche: z.number().min(0).default(0),
    numPagos: z.number().int().min(1).max(260),
    montoPago: z.number().positive(),
    periodicidad: Periodicidad,
    fechaPrimerPago: z.coerce.date(),
    /** Días de vigencia de la cotización. */
    vigenciaDias: z.number().int().min(1).max(90).default(7),
    notas: z.string().max(500).optional(),
  })
  .refine((v) => v.clienteId || v.nombreCliente, { message: 'Indica el cliente o el nombre del prospecto' });
export type CrearCotizacionInput = z.infer<typeof crearCotizacionSchema>;

/** Al convertir se pueden ajustar los datos que no estaban en la cotización. */
export const convertirCotizacionSchema = z.object({
  /** Obligatorio si la cotización era de un prospecto sin cliente registrado. */
  clienteId: z.string().uuid().optional(),
  rutaId: z.string().uuid().nullable().optional(),
  cobradorId: z.string().uuid().nullable().optional(),
  metodoEnganche: MetodoPago.default('EFECTIVO'),
  /** Nueva fecha de primer pago (si la original ya pasó). */
  fechaPrimerPago: z.coerce.date().optional(),
});
export type ConvertirCotizacionInput = z.infer<typeof convertirCotizacionSchema>;

export const entregarVentaSchema = z.object({
  nota: z.string().max(300).optional(),
});
export type EntregarVentaInput = z.infer<typeof entregarVentaSchema>;

export const cancelarVentaSchema = z.object({
  motivo: z.string().min(3).max(300),
  /** RECUPERADA = se recogió el mueble por impago; CANCELADA = se anuló la venta. */
  estado: z.enum(['CANCELADA', 'RECUPERADA']).default('CANCELADA'),
});
export type CancelarVentaInput = z.infer<typeof cancelarVentaSchema>;

// ───────────── Firma en pantalla ─────────────
export const ModoFirma = z.enum(['NO', 'OPCIONAL', 'OBLIGATORIA']);
export type ModoFirma = z.infer<typeof ModoFirma>;

/** PNG en data URL (el cliente lo reduce a ~400 px; ~100 KB como tope). */
export const firmaImagenSchema = z
  .string()
  .max(100_000)
  .regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/, 'Firma inválida');

export const firmarVentaSchema = z.object({
  imagen: firmaImagenSchema,
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});
export type FirmarVentaInput = z.infer<typeof firmarVentaSchema>;

export const firmasConfigSchema = z.object({ firmaCobro: ModoFirma.optional(), firmaVenta: ModoFirma.optional() });

// ───────────── Cobranza ─────────────
/** Un cobrador captura un abono en ruta: quién pagó y cuánto se recibió. */
export const registrarAbonoSchema = z.object({
  ventaId: z.string().uuid(),
  monto: z.number().positive(),
  metodo: MetodoPago.default('EFECTIVO'),
  /** Persona que entregó el dinero (titular, familiar, aval...). */
  pagadoPor: z.string().min(1).max(120),
  nota: z.string().max(500).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  /** UUID generado en el cliente: permite reintentar sin duplicar capturas offline. */
  idCliente: z.string().uuid(),
  /** Fecha real de captura (offline puede sincronizar después). */
  fecha: z.coerce.date().optional(),
  /** Firma en pantalla de quien pagó (ver ModoFirma del negocio). */
  firma: firmaImagenSchema.optional(),
});
export type RegistrarAbonoInput = z.infer<typeof registrarAbonoSchema>;

export const registrarAbonosLoteSchema = z.object({
  abonos: z.array(registrarAbonoSchema).min(1).max(200),
});

export const anularAbonoSchema = z.object({ motivo: z.string().min(3).max(300) });

export const crearRendicionSchema = z.object({
  cobradorId: z.string().uuid(),
  /** Lo que la persona entrega; si hay reembolso, lo que la empresa le paga a ella. */
  montoEntregado: z.number().min(0),
  /**
   * Solo cuando los gastos aprobados superan lo cobrado:
   * REEMBOLSAR = la empresa paga la diferencia; DIFERIR = se cierran solo los gastos que alcanzan y el resto queda para el siguiente corte.
   */
  modo: z.enum(['REEMBOLSAR', 'DIFERIR']).optional(),
  nota: z.string().max(500).optional(),
});
export type CrearRendicionInput = z.infer<typeof crearRendicionSchema>;

// ───────────── Gastos ─────────────
export const CategoriaGasto = z.enum(['GASOLINA', 'CASETA', 'VIATICOS', 'MANTENIMIENTO', 'OTRO']);
export type CategoriaGasto = z.infer<typeof CategoriaGasto>;

export const crearGastoSchema = z.object({
  categoria: CategoriaGasto.default('GASOLINA'),
  monto: z.number().positive().max(1_000_000),
  nota: z.string().max(300).optional(),
  /** Fecha del gasto (no puede ser futura); por defecto ahora. */
  fecha: z.coerce.date().optional(),
});
export type CrearGastoInput = z.infer<typeof crearGastoSchema>;

export const revisarGastoSchema = z.object({
  aprobar: z.boolean(),
  motivo: z.string().max(300).optional(),
});
export type RevisarGastoInput = z.infer<typeof revisarGastoSchema>;

// ───────────── Comisiones ─────────────
export const pagarComisionesSchema = z.object({ ids: z.array(z.string().uuid()).min(1) });

// ───────────── Membresía (administración de la plataforma) ─────────────
export const registrarPagoMembresiaSchema = z.object({
  monto: z.number().min(0),
  meses: z.number().int().min(1).max(36).default(1),
  referencia: z.string().max(200).optional(),
});
export const actualizarPlanNegocioSchema = z.object({
  planId: z.string().uuid().optional(),
  nombre: z.string().min(2).max(160).optional(),
  /** Fija la vigencia a mano (cortesías, correcciones). */
  vigenteHasta: z.coerce.date().nullable().optional(),
  estado: z.enum(['PRUEBA', 'ACTIVO', 'SUSPENDIDO', 'CANCELADO']).optional(),
});
