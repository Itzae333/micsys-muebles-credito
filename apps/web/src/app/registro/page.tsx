'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { money } from '@/lib/format';
import { Logo } from '@/components/brand';
import { Button, Card, ErrorMsg, Field, Input } from '@/components/ui';

interface Plan {
  id: string;
  nombre: string;
  precioMensual: string;
  maxUsuarios: number | null;
  maxClientes: number | null;
  maxVentasMes: number | null;
}

export default function Registro() {
  const { registro } = useAuth();
  const router = useRouter();
  const planes = useQuery({ queryKey: ['planes'], queryFn: () => api<Plan[]>('/planes', { sinAuth: true }) });
  const [f, setF] = useState({ negocio: '', nombre: '', email: '', password: '', planId: '' });
  const [error, setError] = useState<unknown>();
  const [enviando, setEnviando] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError(undefined);
    try {
      await registro({ ...f, planId: f.planId || undefined });
      router.replace('/');
    } catch (err) {
      setError(err);
    } finally {
      setEnviando(false);
    }
  }

  const lim = (n: number | null, t: string) => (n == null ? `${t} ilimitados` : `${n} ${t}`);

  return (
    <main className="mx-auto min-h-screen max-w-lg p-4 py-10">
      <div className="mb-3 flex justify-center"><Logo alto={40} /></div>
      <h1 className="mb-1 text-center text-2xl font-bold text-brand-700">Crea tu cuenta</h1>
      <p className="mb-6 text-center text-sm text-gray-500">14 días de prueba, sin tarjeta.</p>
      <Card>
        <form onSubmit={enviar} className="space-y-4">
          <Field label="Nombre de tu mueblería"><Input required value={f.negocio} onChange={set('negocio')} /></Field>
          <Field label="Tu nombre"><Input required value={f.nombre} onChange={set('nombre')} /></Field>
          <Field label="Correo"><Input type="email" required value={f.email} onChange={set('email')} /></Field>
          <Field label="Contraseña" hint="Mínimo 8 caracteres"><Input type="password" required minLength={8} value={f.password} onChange={set('password')} /></Field>
          <fieldset>
            <legend className="mb-1 text-sm font-medium text-gray-700">Plan</legend>
            <div className="space-y-2">
              {planes.data?.map((p, i) => (
                <label key={p.id} className="flex cursor-pointer items-start gap-3 rounded-lg border border-gray-200 p-3 has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
                  <input type="radio" name="plan" className="mt-1" checked={(f.planId || planes.data![0].id) === p.id} onChange={() => setF({ ...f, planId: p.id })} defaultChecked={i === 0} />
                  <span className="text-sm">
                    <b>{p.nombre}</b> — {money(p.precioMensual)}/mes
                    <span className="block text-xs text-gray-500">
                      {lim(p.maxUsuarios, 'usuarios')} · {lim(p.maxClientes, 'clientes')} · {lim(p.maxVentasMes, 'ventas/mes')}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <ErrorMsg e={error} />
          <Button type="submit" disabled={enviando} className="w-full" tam="lg">{enviando ? 'Creando…' : 'Crear cuenta'}</Button>
        </form>
      </Card>
      <p className="mt-4 text-center text-sm text-gray-600">
        ¿Ya tienes cuenta? <Link href="/login" className="font-medium text-brand-700 underline">Entrar</Link>
      </p>
    </main>
  );
}
