-- CreateEnum
CREATE TYPE "ModoFirma" AS ENUM ('NO', 'OPCIONAL', 'OBLIGATORIA');

-- AlterTable
ALTER TABLE "Negocio" ADD COLUMN     "firmaCobro" "ModoFirma" NOT NULL DEFAULT 'NO',
ADD COLUMN     "firmaVenta" "ModoFirma" NOT NULL DEFAULT 'NO';

-- CreateTable
CREATE TABLE "Firma" (
    "id" TEXT NOT NULL,
    "negocioId" TEXT NOT NULL,
    "abonoId" TEXT,
    "ventaId" TEXT,
    "firmante" TEXT NOT NULL,
    "imagen" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "capturadaPorId" TEXT NOT NULL,
    "creadaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Firma_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Firma_abonoId_key" ON "Firma"("abonoId");

-- CreateIndex
CREATE UNIQUE INDEX "Firma_ventaId_key" ON "Firma"("ventaId");

-- AddForeignKey
ALTER TABLE "Firma" ADD CONSTRAINT "Firma_negocioId_fkey" FOREIGN KEY ("negocioId") REFERENCES "Negocio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Firma" ADD CONSTRAINT "Firma_abonoId_fkey" FOREIGN KEY ("abonoId") REFERENCES "Abono"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Firma" ADD CONSTRAINT "Firma_ventaId_fkey" FOREIGN KEY ("ventaId") REFERENCES "Venta"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Firma" ADD CONSTRAINT "Firma_capturadaPorId_fkey" FOREIGN KEY ("capturadaPorId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
