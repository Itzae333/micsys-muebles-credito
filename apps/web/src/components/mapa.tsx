'use client';
/**
 * Mapas con Leaflet + OpenStreetMap (gratis, sin clave). Los mosaicos necesitan internet;
 * las coordenadas y el botón "Cómo llegar" siguen sirviendo sin él.
 */
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'react';
import type { Map as LMap, Marker } from 'leaflet';
import { Alerta, Button, Field, Input, Modal } from './ui';

export interface Punto {
  lat: number;
  lng: number;
}

/** Abre la ruta en Google Maps hacia el punto exacto (en el celular abre la app). */
export const linkComoLlegar = (p: Punto) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
/** Búsqueda por texto: ambigua (puede devolver varios lugares). Solo si no hay coordenadas. */
export const linkBuscar = (domicilio: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(domicilio)}`;

const PIN =
  '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="42" viewBox="0 0 32 42"><path d="M16 1C8 1 2 7 2 15c0 10 14 26 14 26s14-16 14-26C30 7 24 1 16 1z" fill="#0F766E" stroke="#fff" stroke-width="2"/><circle cx="16" cy="15" r="5.5" fill="#FBBF24"/></svg>';

/**
 * Mapa con un pin. Si `editable`, el pin se arrastra y un toque en el mapa lo mueve;
 * `onCambio` recibe el punto nuevo.
 */
export function Mapa({ punto, editable = false, onCambio, alto = 240, zoom = 17 }: { punto: Punto | null; editable?: boolean; onCambio?: (p: Punto) => void; alto?: number; zoom?: number }) {
  const caja = useRef<HTMLDivElement>(null);
  const mapa = useRef<LMap | null>(null);
  const pin = useRef<Marker | null>(null);
  const cb = useRef(onCambio);
  cb.current = onCambio;

  // Crea el mapa una sola vez (Leaflet toca `window`, por eso se importa aquí).
  useEffect(() => {
    let vivo = true;
    void import('leaflet').then((L) => {
      if (!vivo || !caja.current || mapa.current) return;
      const m = L.map(caja.current, { zoomControl: true, attributionControl: true }).setView(punto ? [punto.lat, punto.lng] : [23.6, -102.5], punto ? zoom : 5);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(m);
      mapa.current = m;
      const icono = L.divIcon({ html: PIN, className: '', iconSize: [32, 42], iconAnchor: [16, 41] });
      const poner = (p: Punto) => {
        if (pin.current) pin.current.setLatLng([p.lat, p.lng]);
        else {
          pin.current = L.marker([p.lat, p.lng], { icon: icono, draggable: editable }).addTo(m);
          pin.current.on('dragend', () => {
            const ll = pin.current!.getLatLng();
            cb.current?.({ lat: ll.lat, lng: ll.lng });
          });
        }
      };
      if (punto) poner(punto);
      if (editable) {
        m.on('click', (e) => {
          poner({ lat: e.latlng.lat, lng: e.latlng.lng });
          cb.current?.({ lat: e.latlng.lat, lng: e.latlng.lng });
        });
      }
      // El contenedor puede estar dentro de un modal que aún se está pintando.
      setTimeout(() => m.invalidateSize(), 200);
    });
    return () => {
      vivo = false;
      mapa.current?.remove();
      mapa.current = null;
      pin.current = null;
    };
  }, []);

  // Si el punto cambia desde fuera (GPS, resultado de búsqueda), mueve el pin y centra.
  useEffect(() => {
    const m = mapa.current;
    if (!m || !punto) return;
    void import('leaflet').then((L) => {
      if (pin.current) pin.current.setLatLng([punto.lat, punto.lng]);
      else {
        const icono = L.divIcon({ html: PIN, className: '', iconSize: [32, 42], iconAnchor: [16, 41] });
        pin.current = L.marker([punto.lat, punto.lng], { icon: icono, draggable: editable }).addTo(m);
        pin.current.on('dragend', () => {
          const ll = pin.current!.getLatLng();
          cb.current?.({ lat: ll.lat, lng: ll.lng });
        });
      }
      m.setView([punto.lat, punto.lng], Math.max(m.getZoom(), zoom));
    });
  }, [punto?.lat, punto?.lng]);

  return <div ref={caja} style={{ height: alto }} className="z-0 w-full overflow-hidden rounded-lg border border-gray-200" role="img" aria-label="Mapa de ubicación" />;
}

interface Resultado {
  display_name: string;
  lat: string;
  lon: string;
}

/**
 * Ventana para fijar la ubicación exacta de un domicilio: GPS, buscar la dirección, o mover el pin.
 * Buscar una dirección envía ese texto a OpenStreetMap (Nominatim); solo ocurre al pulsar "Buscar".
 */
export function SelectorUbicacion({ abierto, inicial, domicilio, onGuardar, onCerrar }: { abierto: boolean; inicial: Punto | null; domicilio?: string; onGuardar: (p: Punto) => void | Promise<void>; onCerrar: () => void }) {
  const [punto, setPunto] = useState<Punto | null>(inicial);
  const [consulta, setConsulta] = useState(domicilio ?? '');
  const [resultados, setResultados] = useState<Resultado[] | null>(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (abierto) {
      setPunto(inicial);
      setConsulta(domicilio ?? '');
      setResultados(null);
      setError('');
    }
  }, [abierto]);

  function miUbicacion() {
    setError('');
    if (!navigator.geolocation) return setError('Este dispositivo no permite obtener la ubicación');
    navigator.geolocation.getCurrentPosition(
      (p) => setPunto({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => setError('No se pudo obtener tu ubicación. Revisa el permiso de ubicación del navegador.'),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  async function buscar() {
    if (!consulta.trim()) return;
    setError('');
    setOcupado(true);
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=mx&q=${encodeURIComponent(consulta.trim())}`, { headers: { 'Accept-Language': 'es' } });
      const j = (await r.json()) as Resultado[];
      setResultados(j);
      if (j.length === 0) setError('No encontré esa dirección. Prueba con menos datos (calle y colonia) o mueve el pin a mano.');
    } catch {
      setError('No se pudo buscar la dirección (¿sin internet?). Puedes mover el pin a mano.');
    } finally {
      setOcupado(false);
    }
  }

  async function guardar() {
    if (!punto) return;
    setOcupado(true);
    try {
      await onGuardar(punto);
      onCerrar();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Modal abierto={abierto} titulo="Ubicación exacta del domicilio" onCerrar={onCerrar} ancho="max-w-xl">
      <div className="space-y-3">
        <p className="text-sm text-gray-600">Lo más preciso es pulsar <b>Usar mi ubicación actual</b> estando en la puerta del cliente. También puedes buscar la dirección o mover el pin a mano.</p>
        <Button type="button" variante="secundario" onClick={miUbicacion} className="w-full">📍 Usar mi ubicación actual</Button>
        <Field label="Buscar dirección" hint="Se envía este texto a OpenStreetMap para encontrar el punto; solo cuando pulsas Buscar.">
          <div className="flex gap-2">
            <Input
              value={consulta}
              onChange={(e) => setConsulta(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void buscar();
                }
              }}
              placeholder="Calle, colonia, ciudad"
            />
            <Button type="button" variante="secundario" onClick={() => void buscar()} disabled={ocupado}>Buscar</Button>
          </div>
        </Field>
        {resultados && resultados.length > 0 && (
          <ul className="max-h-36 divide-y divide-gray-100 overflow-y-auto rounded-lg border border-gray-200 text-sm">
            {resultados.map((r, i) => (
              <li key={i}>
                <button type="button" className="w-full px-3 py-2 text-left hover:bg-brand-50" onClick={() => { setPunto({ lat: Number(r.lat), lng: Number(r.lon) }); setResultados(null); }}>
                  {r.display_name}
                </button>
              </li>
            ))}
          </ul>
        )}
        {error && <Alerta>{error}</Alerta>}
        <Mapa punto={punto} editable onCambio={setPunto} alto={280} />
        <p className="text-xs text-gray-500">{punto ? `Pin en ${punto.lat.toFixed(5)}, ${punto.lng.toFixed(5)}. Arrástralo o toca el mapa para afinarlo.` : 'Aún no hay pin: usa tu ubicación, busca la dirección o toca el mapa.'}</p>
        <Button type="button" className="w-full" disabled={!punto || ocupado} onClick={() => void guardar()}>Guardar ubicación</Button>
      </div>
    </Modal>
  );
}
