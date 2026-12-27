'use client';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { SelectorUbicacion } from './mapa';
import { Button, ErrorMsg, Field, Input } from './ui';

export interface Cliente {
  id: string;
  nombre: string;
  telefono: string | null;
  domicilio: string;
  referenciaDomicilio: string | null;
  lat: number | null;
  lng: number | null;
  avalNombre: string | null;
  avalTelefono: string | null;
  notas: string | null;
}

export function ClienteForm({ inicial, onGuardado }: { inicial?: Cliente; onGuardado: (c: Cliente) => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({
    nombre: inicial?.nombre ?? '',
    telefono: inicial?.telefono ?? '',
    domicilio: inicial?.domicilio ?? '',
    referenciaDomicilio: inicial?.referenciaDomicilio ?? '',
    avalNombre: inicial?.avalNombre ?? '',
    avalTelefono: inicial?.avalTelefono ?? '',
    notas: inicial?.notas ?? '',
    lat: inicial?.lat ?? null,
    lng: inicial?.lng ?? null,
  });
  const [error, setError] = useState<unknown>();
  const [enviando, setEnviando] = useState(false);
  const [mapaAbierto, setMapaAbierto] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  function ubicar() {
    navigator.geolocation?.getCurrentPosition(
      (p) => setF((x) => ({ ...x, lat: p.coords.latitude, lng: p.coords.longitude })),
      () => setError(new Error('No se pudo obtener la ubicación')),
      { timeout: 8000 },
    );
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError(undefined);
    const vacio = (v: string) => (v.trim() ? v.trim() : null);
    const body = {
      nombre: f.nombre.trim(),
      domicilio: f.domicilio.trim(),
      telefono: vacio(f.telefono),
      referenciaDomicilio: vacio(f.referenciaDomicilio),
      avalNombre: vacio(f.avalNombre),
      avalTelefono: vacio(f.avalTelefono),
      notas: vacio(f.notas),
      lat: f.lat,
      lng: f.lng,
    };
    try {
      const c = await api<Cliente>(inicial ? `/clientes/${inicial.id}` : '/clientes', { method: inicial ? 'PATCH' : 'POST', body });
      void qc.invalidateQueries({ queryKey: ['clientes'] });
      onGuardado(c);
    } catch (err) {
      setError(err);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <>
    <form onSubmit={enviar} className="space-y-3">
      <Field label="Nombre completo"><Input required value={f.nombre} onChange={set('nombre')} /></Field>
      <Field label="Teléfono"><Input type="tel" value={f.telefono} onChange={set('telefono')} /></Field>
      <Field label="Domicilio"><Input required value={f.domicilio} onChange={set('domicilio')} /></Field>
      <Field label="Referencias del domicilio" hint="Color de casa, entre calles, tienda cercana…"><Input value={f.referenciaDomicilio} onChange={set('referenciaDomicilio')} /></Field>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Button type="button" variante="secundario" tam="sm" onClick={ubicar}>📍 Usar mi ubicación actual</Button>
        <Button type="button" variante="secundario" tam="sm" onClick={() => setMapaAbierto(true)}>🗺️ Elegir en el mapa</Button>
        {f.lat != null ? <span className="text-green-700">✓ Ubicación exacta guardada</span> : <span className="text-amber-700">Sin ubicación exacta</span>}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Aval"><Input value={f.avalNombre} onChange={set('avalNombre')} /></Field>
        <Field label="Teléfono del aval"><Input type="tel" value={f.avalTelefono} onChange={set('avalTelefono')} /></Field>
      </div>
      <Field label="Notas"><Input value={f.notas} onChange={set('notas')} /></Field>
      <ErrorMsg e={error} />
      <Button type="submit" disabled={enviando} className="w-full">{enviando ? 'Guardando…' : 'Guardar cliente'}</Button>
    </form>
    <SelectorUbicacion
      abierto={mapaAbierto}
      inicial={f.lat != null && f.lng != null ? { lat: f.lat, lng: f.lng } : null}
      domicilio={f.domicilio}
      onGuardar={(p) => setF((x) => ({ ...x, lat: p.lat, lng: p.lng }))}
      onCerrar={() => setMapaAbierto(false)}
    />
    </>
  );
}
