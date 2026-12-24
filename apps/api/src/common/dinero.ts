import { Prisma } from '@muebles/database';

/** Decimal/number/string de la BD → centavos enteros. */
export const cents = (v: Prisma.Decimal | number | string | null | undefined): number =>
  v == null ? 0 : Math.round(Number(v) * 100);

/** Centavos → Decimal (para guardar). */
export const dec = (c: number): Prisma.Decimal => new Prisma.Decimal(c).div(100);

export const sumaCents = (xs: Array<Prisma.Decimal | number | string | null | undefined>): number =>
  xs.reduce<number>((s, x) => s + cents(x), 0);
