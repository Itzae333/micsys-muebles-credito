'use client';
/**
 * Cobranza sin internet: los abonos se guardan en IndexedDB (Dexie) y se sincronizan al volver la red.
 * El `idCliente` (UUID) hace que reintentar nunca duplique un cobro en el servidor.
 */
import Dexie from 'dexie';
import type { Table } from 'dexie';
import { useLiveQuery } from 'dexie-react-hooks';
import type { RegistrarAbonoInput } from '@muebles/shared';
import { ApiError, api } from './api';

export interface AbonoPendiente {
  idCliente: string;
  payload: Omit<RegistrarAbonoInput, 'fecha'> & { fecha: string };
  /** Datos solo para mostrar mientras está pendiente. */
  etiqueta: { cliente: string; folio: number };
  creadoEn: number;
  error?: string;
}

class MueblesDB extends Dexie {
  abonos!: Table<AbonoPendiente, string>;
  constructor() {
    super('muebles-offline');
    this.version(1).stores({ abonos: 'idCliente, creadoEn' });
  }
}

let _db: MueblesDB | null = null;
const db = () => (_db ??= new MueblesDB());

export interface ResultadoAbono {
  enCola: boolean;
  folioRecibo?: number;
  abonoId?: string;
  duplicado?: boolean;
}

/** Intenta enviar el abono; si no hay red lo deja en cola local. Errores de negocio sí se propagan. */
export async function enviarAbono(
  payload: Omit<RegistrarAbonoInput, 'idCliente' | 'fecha'>,
  etiqueta: AbonoPendiente['etiqueta'],
): Promise<ResultadoAbono> {
  const idCliente = crypto.randomUUID();
  const completo = { ...payload, idCliente, fecha: new Date().toISOString() };
  try {
    const r = await api<{ id: string; folioRecibo: number; duplicado: boolean }>('/abonos', { body: completo });
    return { enCola: false, folioRecibo: r.folioRecibo, abonoId: r.id, duplicado: r.duplicado };
  } catch (e) {
    if (e instanceof ApiError && e.esRed) {
      await db().abonos.put({ idCliente, payload: completo, etiqueta, creadoEn: Date.now() });
      return { enCola: true };
    }
    throw e;
  }
}

let sincronizando = false;

/** Envía la cola. Devuelve cuántos se sincronizaron. */
export async function sincronizar(): Promise<number> {
  if (sincronizando) return 0;
  sincronizando = true;
  try {
    const cola = await db().abonos.orderBy('creadoEn').toArray();
    if (!cola.length) return 0;
    const r = await api<{ resultados: Array<{ idCliente: string; ok: boolean; error?: string }> }>('/abonos/lote', {
      // Lotes chicos: cada cobro puede llevar una firma (PNG) y el cuerpo no debe crecer sin límite.
      body: { abonos: cola.slice(0, 20).map((c) => c.payload) },
    });
    let ok = 0;
    for (const x of r.resultados) {
      if (x.ok) {
        await db().abonos.delete(x.idCliente);
        ok++;
      } else {
        await db().abonos.update(x.idCliente, { error: x.error });
      }
    }
    return ok;
  } catch {
    return 0; // sigue sin red: reintenta después
  } finally {
    sincronizando = false;
  }
}

export const descartarPendiente = (idCliente: string) => db().abonos.delete(idCliente);

export function usePendientes(): AbonoPendiente[] {
  return useLiveQuery(() => (typeof indexedDB === 'undefined' ? [] : db().abonos.orderBy('creadoEn').toArray()), [], []) ?? [];
}
