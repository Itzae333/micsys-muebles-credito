'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { esAdmin, puedeCobrar, puedeVender } from '@muebles/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fechaDia, ROL_NOMBRE } from '@/lib/format';
import { sincronizar, usePendientes } from '@/lib/offline';
import { Icono, Logo } from './brand';
import type { NombreIcono } from './brand';
import { Alerta, Button, Cargando } from './ui';

interface Item {
  href: string;
  texto: string;
  icono: NombreIcono;
  visible: (rol: Parameters<typeof esAdmin>[0]) => boolean;
}

const ITEMS: Item[] = [
  { href: '/dashboard', texto: 'Resumen', icono: 'resumen', visible: esAdmin },
  { href: '/cobranza', texto: 'Cobranza', icono: 'cobranza', visible: puedeCobrar },
  { href: '/ventas', texto: 'Ventas', icono: 'ventas', visible: () => true },
  { href: '/cotizaciones', texto: 'Cotizaciones', icono: 'cotizaciones', visible: (r) => puedeVender(r) },
  { href: '/clientes', texto: 'Clientes', icono: 'clientes', visible: () => true },
  { href: '/rendiciones', texto: 'Cortes', icono: 'cortes', visible: (r) => puedeCobrar(r) || puedeVender(r) },
  { href: '/gastos', texto: 'Gastos', icono: 'gastos', visible: () => true },
  { href: '/comisiones', texto: 'Comisiones', icono: 'comisiones', visible: () => true },
  { href: '/cartera', texto: 'Cartera vencida', icono: 'cartera', visible: esAdmin },
  { href: '/abonos', texto: 'Cobros', icono: 'cobros', visible: () => true },
  { href: '/productos', texto: 'Productos', icono: 'productos', visible: () => true },
  { href: '/inventario', texto: 'Inventario', icono: 'productos', visible: esAdmin },
  { href: '/rutas', texto: 'Rutas', icono: 'rutas', visible: esAdmin },
  { href: '/usuarios', texto: 'Usuarios', icono: 'usuarios', visible: esAdmin },
  { href: '/membresia', texto: 'Membresía', icono: 'membresia', visible: esAdmin },
];

/** Accesos de la barra inferior, en orden de prioridad (se muestran los 4 primeros que el rol puede ver). */
const RAPIDOS = ['/dashboard', '/cobranza', '/ventas', '/clientes', '/cotizaciones', '/gastos'];

export function Shell({ children }: { children: ReactNode }) {
  const { usuario, cargando, logout } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const [menu, setMenu] = useState(false);
  const pendientes = usePendientes();

  useEffect(() => {
    if (!cargando && !usuario) router.replace('/login');
  }, [cargando, usuario, router]);

  // Sincroniza cobros capturados sin red al volver la conexión y cada 30 s.
  useEffect(() => {
    if (!usuario) return;
    void sincronizar();
    const f = () => void sincronizar();
    window.addEventListener('online', f);
    const t = setInterval(f, 30_000);
    return () => {
      window.removeEventListener('online', f);
      clearInterval(t);
    };
  }, [usuario]);

  useEffect(() => setMenu(false), [path]);

  const mem = useQuery({ queryKey: ['membresia'], queryFn: () => api<{ negocio: { vigente: boolean; estado: string; vigenteHasta: string | null } }>('/membresia'), enabled: !!usuario });

  if (cargando || !usuario) return <Cargando />;
  const items = ITEMS.filter((i) => i.visible(usuario.rol));
  const rapidos = RAPIDOS.map((h) => items.find((i) => i.href === h)).filter((i): i is Item => !!i).slice(0, 4);
  const diasRestantes = mem.data?.negocio.vigenteHasta ? Math.ceil((new Date(mem.data.negocio.vigenteHasta).getTime() - Date.now()) / 86_400_000) : null;

  const Nav = ({ onClick }: { onClick?: () => void }) => (
    <nav className="flex flex-col gap-0.5">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          onClick={onClick}
          className={`flex items-center gap-3 rounded-lg px-3 py-3 text-base lg:py-2 lg:text-sm ${path.startsWith(i.href) ? 'bg-brand-50 font-medium text-brand-700' : 'text-gray-700 hover:bg-gray-100'}`}
        >
          <Icono nombre={i.icono} />
          {i.texto}
        </Link>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen lg:flex">
      <aside className="hidden w-60 shrink-0 border-r border-gray-200 bg-white p-4 lg:block">
        <div className="mb-6">
          <Logo alto={30} />
          <div className="mt-2 truncate text-xs text-gray-500">{usuario.negocio.nombre}</div>
        </div>
        <Nav />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-gray-200 bg-white px-4 py-2.5">
          <button className="-ml-2 flex h-11 w-11 items-center justify-center rounded-lg text-2xl hover:bg-gray-100 lg:hidden" onClick={() => setMenu(true)} aria-label="Menú">
            ☰
          </button>
          <div className="min-w-0 flex-1 truncate text-sm font-medium lg:hidden">{usuario.negocio.nombre}</div>
          <div className="ml-auto flex items-center gap-3">
            {pendientes.length > 0 && (
              <Link href="/cobranza" className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-900">
                {pendientes.length} cobro(s) sin sincronizar
              </Link>
            )}
            <div className="hidden text-right text-xs sm:block">
              <div className="font-medium">{usuario.nombre}</div>
              <div className="text-gray-500">{ROL_NOMBRE[usuario.rol]}</div>
            </div>
            <Button variante="secundario" tam="sm" onClick={logout}>
              Salir
            </Button>
          </div>
        </header>

        {mem.data && !mem.data.negocio.vigente && (
          <div className="px-4 pt-4">
            <Alerta>
              Tu membresía no está vigente: el sistema está en <b>solo lectura</b>. <Link href="/membresia" className="underline">Ver membresía</Link>
            </Alerta>
          </div>
        )}
        {mem.data?.negocio.vigente && diasRestantes !== null && diasRestantes <= 5 && esAdmin(usuario.rol) && (
          <div className="px-4 pt-4">
            <Alerta tono="ambar">
              Tu {mem.data.negocio.estado === 'PRUEBA' ? 'periodo de prueba' : 'membresía'} vence el {fechaDia(mem.data.negocio.vigenteHasta)} ({diasRestantes} día(s)).{' '}
              <Link href="/membresia" className="underline">Ver detalles</Link>
            </Alerta>
          </div>
        )}

        <main className="flex-1 p-4 pb-28 sm:p-6 lg:pb-6">{children}</main>
      </div>

      {/* Barra inferior (solo móvil): lo que más se usa en la calle, a un toque. */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Principal">
        {rapidos.map((i) => {
          const activo = path.startsWith(i.href);
          return (
            <Link key={i.href} href={i.href} className={`flex min-h-[56px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] ${activo ? 'font-semibold text-brand-700' : 'text-gray-600'}`}>
              <Icono nombre={i.icono} width={22} height={22} />
              {i.texto}
            </Link>
          );
        })}
        <button onClick={() => setMenu(true)} className="flex min-h-[56px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] text-gray-600">
          <span className="text-xl leading-none">☰</span>
          Más
        </button>
      </nav>

      {menu && (
        <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setMenu(false)}>
          <div className="absolute inset-0 bg-black/40" />
          <div className="absolute left-0 top-0 h-full w-72 max-w-[85vw] overflow-y-auto bg-white p-4 pb-[env(safe-area-inset-bottom)]" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4"><Logo alto={28} /></div>
            <Nav onClick={() => setMenu(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
