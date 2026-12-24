'use client';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { Rol } from '@muebles/shared';
import { api, getToken, setToken } from './api';

export interface Usuario {
  id: string;
  nombre: string;
  email: string;
  rol: Rol;
  negocio: { id: string; nombre: string; estado: string; vigenteHasta: string | null; plan: string };
}

interface Ctx {
  usuario: Usuario | null;
  cargando: boolean;
  login: (email: string, password: string) => Promise<void>;
  registro: (d: { negocio: string; nombre: string; email: string; password: string; planId?: string }) => Promise<void>;
  logout: () => void;
  recargar: () => Promise<void>;
}

const AuthCtx = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [cargando, setCargando] = useState(true);

  const recargar = useCallback(async () => {
    if (!getToken()) {
      setUsuario(null);
      setCargando(false);
      return;
    }
    try {
      setUsuario(await api<Usuario>('/auth/me'));
    } catch (e) {
      // Sin red conservamos la sesión; el token sigue siendo válido.
      if ((e as { status?: number }).status !== 0) setUsuario(null);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void recargar();
  }, [recargar]);

  const abrir = async (path: string, body: unknown) => {
    const r = await api<{ token: string; usuario: Usuario }>(path, { body, sinAuth: true });
    setToken(r.token);
    setUsuario(r.usuario);
  };

  return (
    <AuthCtx.Provider
      value={{
        usuario,
        cargando,
        recargar,
        login: (email, password) => abrir('/auth/login', { email, password }),
        registro: (d) => abrir('/auth/registro', d),
        logout: () => {
          setToken(null);
          setUsuario(null);
          location.href = '/login';
        },
      }}
    >
      {children}
    </AuthCtx.Provider>
  );
}

export function useAuth() {
  const c = useContext(AuthCtx);
  if (!c) throw new Error('useAuth fuera de AuthProvider');
  return c;
}
