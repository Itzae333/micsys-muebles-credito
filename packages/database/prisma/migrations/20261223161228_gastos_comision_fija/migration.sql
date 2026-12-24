-- CreateEnum
CREATE TYPE "CategoriaGasto" AS ENUM ('GASOLINA', 'CASETA', 'VIATICOS', 'MANTENIMIENTO', 'OTRO');

-- CreateEnum
CREATE TYPE "EstadoGasto" AS ENUM ('PENDIENTE', 'APROBADO', 'RECHAZADO');

-- AlterTable
ALTER TABLE "Comision" ADD COLUMN     "esFijo" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Negocio" ADD COLUMN     "comisionCobroFija" DECIMAL(10,2),
ADD COLUMN     "comisionVentaFija" DECIMAL(10,2);

-- AlterTable
ALTER TABLE "Rendicion" ADD COLUMN     "gastos" DECIMAL(10,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Usuario" ADD COLUMN     "comisionCobroFija" DECIMAL(10,2),
ADD COLUMN     "comisionVentaFija" DECIMAL(10,2);

-- CreateTable
CREATE TABLE "Gasto" (
    "id" TEXT NOT NULL,
    "negocioId" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "categoria" "CategoriaGasto" NOT NULL,
    "monto" DECIMAL(10,2) NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nota" TEXT,
    "estado" "EstadoGasto" NOT NULL DEFAULT 'PENDIENTE',
    "revisadoPorId" TEXT,
    "revisadoEn" TIMESTAMP(3),
    "motivoRechazo" TEXT,
    "rendicionId" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Gasto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Gasto_negocioId_estado_idx" ON "Gasto"("negocioId", "estado");

-- CreateIndex
CREATE INDEX "Gasto_usuarioId_fecha_idx" ON "Gasto"("usuarioId", "fecha");

-- AddForeignKey
ALTER TABLE "Gasto" ADD CONSTRAINT "Gasto_negocioId_fkey" FOREIGN KEY ("negocioId") REFERENCES "Negocio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Gasto" ADD CONSTRAINT "Gasto_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Gasto" ADD CONSTRAINT "Gasto_revisadoPorId_fkey" FOREIGN KEY ("revisadoPorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Gasto" ADD CONSTRAINT "Gasto_rendicionId_fkey" FOREIGN KEY ("rendicionId") REFERENCES "Rendicion"("id") ON DELETE SET NULL ON UPDATE CASCADE;
