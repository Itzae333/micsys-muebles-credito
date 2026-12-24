const BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api/v1';
const KEY = 'muebles_token';

export const getToken = () => (typeof window === 'undefined' ? null : localStorage.getItem(KEY));
export const setToken = (t: string | null) => {
  if (t) localStorage.setItem(KEY, t);
  else localStorage.removeItem(KEY);
};

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public detalle?: unknown,
  ) {
    super(message);
  }
  /** Sin conexión / servidor inaccesible (distinto de un error de negocio). */
  get esRed() {
    return this.status === 0;
  }
}

type Opciones = { method?: string; body?: unknown; headers?: Record<string, string>; sinAuth?: boolean };

export async function api<T = unknown>(path: string, o: Opciones = {}): Promise<T> {
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method: o.method ?? (o.body ? 'POST' : 'GET'),
      headers: {
        ...(o.body ? { 'content-type': 'application/json' } : {}),
        ...(token && !o.sinAuth ? { authorization: `Bearer ${token}` } : {}),
        ...o.headers,
      },
      body: o.body ? JSON.stringify(o.body) : undefined,
    });
  } catch {
    throw new ApiError('Sin conexión con el servidor', 0);
  }
  const texto = await res.text();
  const data = texto ? JSON.parse(texto) : null;
  if (!res.ok) {
    if (res.status === 401 && !o.sinAuth && typeof window !== 'undefined') {
      setToken(null);
      if (!location.pathname.startsWith('/login')) location.href = '/login';
    }
    const msg = Array.isArray(data?.message) ? data.message.join(', ') : (data?.message ?? 'Error del servidor');
    throw new ApiError(msg, res.status, data);
  }
  return data as T;
}

export const qs = (p: Record<string, string | number | undefined | null>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== null && v !== '') s.set(k, String(v));
  const r = s.toString();
  return r ? `?${r}` : '';
};
