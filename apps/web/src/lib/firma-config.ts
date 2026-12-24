'use client';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ModoFirma } from '@muebles/shared';
import { api } from './api';

export interface ModosFirma {
  cobro: ModoFirma;
  venta: ModoFirma;
}
const CLAVE = 'abonix-firmas';

/**
 * Modo de firma del negocio. Se guarda en el dispositivo para que, sin red,
 * el cobrador siga viendo (o no) el recuadro de firma.
 */
export function useModosFirma(): ModosFirma {
  const q = useQuery({ queryKey: ['membresia'], queryFn: () => api<{ negocio: { firmaCobro: ModoFirma; firmaVenta: ModoFirma } }>('/membresia'), staleTime: 60_000 });
  const [local, setLocal] = useState<ModosFirma>({ cobro: 'NO', venta: 'NO' });
  useEffect(() => {
    try {
      const g = localStorage.getItem(CLAVE);
      if (g) setLocal(JSON.parse(g) as ModosFirma);
    } catch {
      /* sin almacenamiento local */
    }
  }, []);
  const n = q.data?.negocio;
  useEffect(() => {
    if (!n?.firmaCobro) return;
    const v = { cobro: n.firmaCobro, venta: n.firmaVenta };
    setLocal(v);
    try {
      localStorage.setItem(CLAVE, JSON.stringify(v));
    } catch {
      /* ignorar */
    }
  }, [n?.firmaCobro, n?.firmaVenta]);
  return local;
}
