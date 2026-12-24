-- CreateEnum
CREATE TYPE "EstadoCotizacion" AS ENUM ('VIGENTE', 'CONVERTIDA', 'CANCELADA');

-- AlterTable
ALTER TABLE "Negocio" ADD COLUMN     "folioCotizacion" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Venta" ADD COLUMN     "entregadaEn" TIMESTAMP(3),
ADD COLUMN     "entregadaPorId" TEXT,
ADD COLUMN     "notaEntrega" TEXT;

-- CreateTable
CREATE TABLE "Cotizacion" (
    "id" TEXT NOT NULL,
    "negocioId" TEXT NOT NULL,
    "folio" INTEGER NOT NULL,
    "clienteId" TEXT,
    "nombreCliente" TEXT NOT NULL,
    "telefonoCliente" TEXT,
    "vendedorId" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "vigenteHasta" TIMESTAMP(3) NOT NULL,
    "total" DECIMAL(10,2) NOT NULL,
    "enganche" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "numPagos" INTEGER NOT NULL,
    "montoPago" DECIMAL(10,2) NOT NULL,
    "periodicidad" "Periodicidad" NOT NULL,
    "fechaPrimerPago" TIMESTAMP(3) NOT NULL,
    "notas" TEXT,
    "estado" "EstadoCotizacion" NOT NULL DEFAULT 'VIGENTE',
    "ventaId" TEXT,

    CONSTRAINT "Cotizacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CotizacionItem" (
    "id" TEXT NOT NULL,
    "cotizacionId" TEXT NOT NULL,
    "productoId" TEXT NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "precioCredito" DECIMAL(10,2) NOT NULL,

    CONSTRAINT "CotizacionItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Cotizacion_ventaId_key" ON "Cotizacion"("ventaId");

-- CreateIndex
CREATE INDEX "Cotizacion_negocioId_estado_idx" ON "Cotizacion"("negocioId", "estado");

-- CreateIndex
CREATE UNIQUE INDEX "Cotizacion_negocioId_folio_key" ON "Cotizacion"("negocioId", "folio");

-- AddForeignKey
ALTER TABLE "Venta" ADD CONSTRAINT "Venta_entregadaPorId_fkey" FOREIGN KEY ("entregadaPorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cotizacion" ADD CONSTRAINT "Cotizacion_negocioId_fkey" FOREIGN KEY ("negocioId") REFERENCES "Negocio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cotizacion" ADD CONSTRAINT "Cotizacion_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cotizacion" ADD CONSTRAINT "Cotizacion_vendedorId_fkey" FOREIGN KEY ("vendedorId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cotizacion" ADD CONSTRAINT "Cotizacion_ventaId_fkey" FOREIGN KEY ("ventaId") REFERENCES "Venta"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CotizacionItem" ADD CONSTRAINT "CotizacionItem_cotizacionId_fkey" FOREIGN KEY ("cotizacionId") REFERENCES "Cotizacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CotizacionItem" ADD CONSTRAINT "CotizacionItem_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Producto"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
