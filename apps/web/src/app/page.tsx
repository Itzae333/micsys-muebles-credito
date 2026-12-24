'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { esAdmin, puedeCobrar } from '@muebles/shared';
import { useAuth } from '@/lib/auth';
import { Cargando } from '@/components/ui';

export default function Inicio() {
  const { usuario, cargando } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (cargando) return;
    if (!usuario) router.replace('/login');
    else router.replace(esAdmin(usuario.rol) ? '/dashboard' : puedeCobrar(usuario.rol) ? '/cobranza' : '/ventas');
  }, [usuario, cargando, router]);
  return <Cargando />;
}
