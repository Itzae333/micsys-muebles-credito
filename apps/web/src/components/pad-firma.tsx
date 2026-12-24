'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { Button } from './ui';

const ANCHO_EXPORT = 400;

/**
 * Recuadro para firmar con el dedo. Devuelve un PNG (data URL) reducido a ~400 px de ancho,
 * o null si está vacío. Usa Pointer Events: funciona con dedo, lápiz y mouse.
 */
export function PadFirma({ onChange, alto = 180 }: { onChange: (png: string | null) => void; alto?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const dibujando = useRef(false);
  const [vacio, setVacio] = useState(true);

  const preparar = useCallback(() => {
    const c = ref.current;
    if (!c) return;
    const r = c.getBoundingClientRect();
    const d = window.devicePixelRatio || 1;
    c.width = Math.round(r.width * d);
    c.height = Math.round(r.height * d);
    const g = c.getContext('2d')!;
    g.scale(d, d);
    g.lineWidth = 3;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = '#0F2A2E';
  }, []);

  useEffect(() => {
    preparar();
  }, [preparar]);

  const punto = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  function inicio(e: PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    dibujando.current = true;
    const g = e.currentTarget.getContext('2d')!;
    const p = punto(e);
    g.beginPath();
    g.moveTo(p.x, p.y);
    g.lineTo(p.x + 0.1, p.y + 0.1); // un toque deja un punto
    g.stroke();
  }
  function mover(e: PointerEvent<HTMLCanvasElement>) {
    if (!dibujando.current) return;
    const g = e.currentTarget.getContext('2d')!;
    const p = punto(e);
    g.lineTo(p.x, p.y);
    g.stroke();
  }
  function fin() {
    if (!dibujando.current) return;
    dibujando.current = false;
    const c = ref.current!;
    const escala = Math.min(1, ANCHO_EXPORT / c.width);
    const o = document.createElement('canvas');
    o.width = Math.round(c.width * escala);
    o.height = Math.round(c.height * escala);
    o.getContext('2d')!.drawImage(c, 0, 0, o.width, o.height);
    setVacio(false);
    onChange(o.toDataURL('image/png'));
  }
  function limpiar() {
    preparar();
    setVacio(true);
    onChange(null);
  }

  return (
    <div>
      <div className="relative overflow-hidden rounded-lg border-2 border-dashed border-gray-300 bg-white">
        <canvas
          ref={ref}
          style={{ height: alto, touchAction: 'none' }}
          className="block w-full cursor-crosshair"
          onPointerDown={inicio}
          onPointerMove={mover}
          onPointerUp={fin}
          onPointerCancel={fin}
          aria-label="Recuadro de firma"
        />
        {vacio && <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-gray-400">Firma aquí con el dedo</span>}
        <div className="pointer-events-none absolute inset-x-6 bottom-8 border-b border-gray-300" />
      </div>
      <div className="mt-2 flex justify-end">
        <Button type="button" variante="fantasma" tam="sm" onClick={limpiar} disabled={vacio}>
          Borrar y firmar de nuevo
        </Button>
      </div>
    </div>
  );
}
