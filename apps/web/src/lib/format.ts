const mxn = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
export const money = (n: number | string | null | undefined) => mxn.format(Number(n ?? 0));

export const fecha = (d: string | Date | null | undefined) =>
  d ? new Date(d).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'America/Mexico_City' }) : '—';

export const fechaHora = (d: string | Date | null | undefined) =>
  d
    ? new Date(d).toLocaleString('es-MX', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Mexico_City' })
    : '—';

/** Fechas de calendario (cuotas) vienen a medianoche UTC: se muestran sin corrimiento de zona. */
export const fechaDia = (d: string | Date | null | undefined) =>
  d ? new Date(d).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—';

export const hoyISO = () => {
  const d = new Date(Date.now() - 6 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
};

export const ROL_NOMBRE: Record<string, string> = {
  DUENO: 'Dueño',
  ADMIN: 'Administrador',
  VENDEDOR: 'Vendedor',
  COBRADOR: 'Cobrador',
  VENDEDOR_COBRADOR: 'Vendedor y cobrador',
};
