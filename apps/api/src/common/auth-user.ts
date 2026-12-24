import type { Rol } from '@muebles/shared';

export interface AuthUser {
  id: string;
  negocioId: string;
  nombre: string;
  email: string;
  rol: Rol;
  /** Estado de la membresía del negocio al momento de la petición. */
  membresiaVigente: boolean;
}
