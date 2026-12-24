'use client';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { ROL_NOMBRE } from '@/lib/format';
import { ComisionInput, aBody, leerComision, textoComision } from '@/components/comision-input';
import type { ValorComision } from '@/components/comision-input';
import { Badge, Button, Card, Cargando, ErrorMsg, Field, Input, Modal, Select, Tabla, Td, Titulo } from '@/components/ui';

interface U { id: string; nombre: string; email: string; telefono: string | null; rol: string; activo: boolean; comisionVentaPct: string | null; comisionCobroPct: string | null; comisionVentaFija: string | null; comisionCobroFija: string | null }
const vacio = { nombre: '', email: '', telefono: '', password: '', rol: 'VENDEDOR' };
const sinCom: ValorComision = { modo: '', valor: '' };

export default function Usuarios() {
  const { usuario } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['usuarios'], queryFn: () => api<U[]>('/usuarios') });
  const [edit, setEdit] = useState<U | 'nuevo' | null>(null);
  const [f, setF] = useState(vacio);
  const [cv, setCv] = useState<ValorComision>(sinCom);
  const [cc, setCc] = useState<ValorComision>(sinCom);
  const [error, setError] = useState<unknown>();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const roles = usuario?.rol === 'DUENO' ? Object.keys(ROL_NOMBRE) : Object.keys(ROL_NOMBRE).filter((r) => r !== 'DUENO' && r !== 'ADMIN');

  function abrir(u: U | 'nuevo') {
    setError(undefined);
    setEdit(u);
    setF(u === 'nuevo' ? vacio : { nombre: u.nombre, email: u.email, telefono: u.telefono ?? '', password: '', rol: u.rol });
    setCv(u === 'nuevo' ? sinCom : leerComision(u.comisionVentaPct, u.comisionVentaFija));
    setCc(u === 'nuevo' ? sinCom : leerComision(u.comisionCobroPct, u.comisionCobroFija));
  }
  async function guardar(e: FormEvent) {
    e.preventDefault();
    const nuevo = edit === 'nuevo';
    const v = aBody(cv);
    const c = aBody(cc);
    const body: Record<string, unknown> = { nombre: f.nombre, email: f.email, telefono: f.telefono || undefined, rol: f.rol, comisionVentaPct: v.pct, comisionVentaFija: v.fija, comisionCobroPct: c.pct, comisionCobroFija: c.fija };
    if (f.password) body.password = f.password;
    try {
      await api(nuevo ? '/usuarios' : `/usuarios/${(edit as U).id}`, { method: nuevo ? 'POST' : 'PATCH', body });
      setEdit(null);
      void qc.invalidateQueries({ queryKey: ['usuarios'] });
    } catch (err) { setError(err); }
  }
  async function alternar(u: U) {
    try { await api(`/usuarios/${u.id}`, { method: 'PATCH', body: { activo: !u.activo } }); void qc.invalidateQueries({ queryKey: ['usuarios'] }); } catch (err) { alert((err as Error).message); }
  }

  return (
    <>
      <Titulo acciones={<Button onClick={() => abrir('nuevo')}>+ Nuevo usuario</Button>}>Usuarios</Titulo>
      <ErrorMsg e={q.error} />
      {q.isLoading && <Cargando />}
      <Card className="!p-0">
        <Tabla cabeceras={['Nombre', 'Correo', 'Rol', 'Com. venta', 'Com. cobro', 'Estado', '']}>
          {q.data?.map((u) => (
            <tr key={u.id} className={u.activo ? '' : 'text-gray-400'}>
              <Td>{u.nombre}</Td><Td>{u.email}</Td><Td>{ROL_NOMBRE[u.rol]}</Td>
              <Td>{textoComision(u.comisionVentaPct, u.comisionVentaFija)}</Td>
              <Td>{textoComision(u.comisionCobroPct, u.comisionCobroFija)}</Td>
              <Td><Badge tono={u.activo ? 'verde' : 'gris'}>{u.activo ? 'activo' : 'inactivo'}</Badge></Td>
              <Td className="space-x-2 whitespace-nowrap text-right">
                <button className="text-brand-700 hover:underline" onClick={() => abrir(u)}>Editar</button>
                {u.id !== usuario?.id && <button className="text-gray-600 hover:underline" onClick={() => alternar(u)}>{u.activo ? 'Desactivar' : 'Activar'}</button>}
              </Td>
            </tr>
          ))}
        </Tabla>
      </Card>
      <Modal abierto={!!edit} titulo={edit === 'nuevo' ? 'Nuevo usuario' : 'Editar usuario'} onCerrar={() => setEdit(null)}>
        <form onSubmit={guardar} className="space-y-3">
          <Field label="Nombre"><Input required value={f.nombre} onChange={set('nombre')} /></Field>
          <Field label="Correo (para entrar)"><Input type="email" required value={f.email} onChange={set('email')} /></Field>
          <Field label="Teléfono"><Input value={f.telefono} onChange={set('telefono')} /></Field>
          <Field label={edit === 'nuevo' ? 'Contraseña' : 'Nueva contraseña (opcional)'} hint="Mínimo 8 caracteres"><Input type="password" minLength={8} required={edit === 'nuevo'} value={f.password} onChange={set('password')} /></Field>
          <Field label="Rol">
            <Select value={f.rol} onChange={set('rol')} disabled={edit !== 'nuevo' && (edit as U)?.id === usuario?.id}>
              {roles.map((r) => <option key={r} value={r}>{ROL_NOMBRE[r]}</option>)}
            </Select>
          </Field>
          <ComisionInput label="Comisión por venta" valor={cv} onChange={setCv} />
          <ComisionInput label="Comisión por cobro (cada abono)" valor={cc} onChange={setCc} />
          <ErrorMsg e={error} />
          <Button type="submit" className="w-full">Guardar</Button>
        </form>
      </Modal>
    </>
  );
}
