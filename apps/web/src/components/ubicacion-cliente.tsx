'use client';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { linkBuscar, linkComoLlegar, Mapa, SelectorUbicacion } from './mapa';
import { Alerta, Button } from './ui';

export interface ClienteUbicable {
  id: string;
  nombre?: string;
  domicilio: string;
  lat: number | null;
  lng: number | null;
}

/** Minimapa del domicilio con "Cómo llegar"; si falta el pin exacto, avisa y deja fijarlo. */
export function UbicacionCliente({ cliente, puedeFijar = true, alto = 220 }: { cliente: ClienteUbicable; puedeFijar?: boolean; alto?: number }) {
  const qc = useQueryClient();
  const [fijando, setFijando] = useState(false);
  const [punto, setPunto] = useState(cliente.lat != null && cliente.lng != null ? { lat: cliente.lat, lng: cliente.lng } : null);

  async function guardar(p: { lat: number; lng: number }) {
    await api(`/clientes/${cliente.id}/ubicacion`, { method: 'PATCH', body: p });
    setPunto(p);
    void qc.invalidateQueries(); // la ficha y la ruta de cobranza muestran el pin nuevo
  }

  return (
    <div className="space-y-2">
      {punto ? (
        <>
          <Mapa punto={punto} alto={alto} />
          <div className="flex flex-wrap gap-2">
            <a className="inline-flex min-h-[40px] flex-1 items-center justify-center rounded-lg bg-brand-600 px-3 text-sm font-medium text-white hover:bg-brand-700" target="_blank" rel="noreferrer" href={linkComoLlegar(punto)}>
              🧭 Cómo llegar
            </a>
            {puedeFijar && <Button variante="secundario" onClick={() => setFijando(true)}>Corregir pin</Button>}
          </div>
        </>
      ) : (
        <>
          <Alerta tono="ambar">Sin ubicación exacta: el mapa solo busca el texto de la dirección y puede mostrar varios lugares.</Alerta>
          <div className="flex flex-wrap gap-2">
            {puedeFijar && <Button className="flex-1" onClick={() => setFijando(true)}>📍 Fijar ubicación</Button>}
            <a className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-gray-300 px-3 text-sm hover:bg-gray-50" target="_blank" rel="noreferrer" href={linkBuscar(cliente.domicilio)}>
              Buscar en Google Maps
            </a>
          </div>
        </>
      )}
      <SelectorUbicacion abierto={fijando} inicial={punto} domicilio={cliente.domicilio} onGuardar={guardar} onCerrar={() => setFijando(false)} />
    </div>
  );
}
