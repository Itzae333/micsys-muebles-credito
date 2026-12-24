'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useAuth } from '@/lib/auth';
import { Logo } from '@/components/brand';
import { Button, Card, ErrorMsg, Field, Input } from '@/components/ui';

export default function Login() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<unknown>();
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError(undefined);
    try {
      await login(email, password);
      router.replace('/');
    } catch (err) {
      setError(err);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center p-4">
      <div className="mb-2 flex justify-center"><Logo alto={44} /></div>
      <p className="mb-6 text-center text-sm text-gray-500">Ventas a crédito y cobranza</p>
      <Card>
        <form onSubmit={enviar} className="space-y-4">
          <Field label="Correo">
            <Input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Contraseña">
            <Input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <ErrorMsg e={error} />
          <Button type="submit" disabled={enviando} className="w-full" tam="lg">
            {enviando ? 'Entrando…' : 'Entrar'}
          </Button>
        </form>
      </Card>
      <p className="mt-4 text-center text-sm text-gray-600">
        ¿Tienes una mueblería? <Link href="/registro" className="font-medium text-brand-700 underline">Prueba 14 días gratis</Link>
      </p>
    </main>
  );
}
