'use client';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Button, Card, Cargando, ErrorMsg, Field, Input, Modal, Select, Tabla, Td, Titulo } from '@/components/ui';

interface Ruta { id: string; nombre: string; cobrador: { id: string; nombre: string } | null; _count: { ventas: number } }

export default function Rutas() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['rutas-admin'], queryFn: () => api<Ruta[]>('/rutas') });
  const users = useQuery({ queryKey: ['usuarios-basico'], queryFn: () => api<Array<{ id: string; nombre: string; rol: string }>>('/usuarios/basico') });
  const [edit, setEdit] = useState<Ruta | 'nueva' | null>(null);
  const [nombre, setNombre] = useState('');
  const [cobradorId, setCobradorId] = useState('');
  const [error, setError] = useState<unknown>();

  const abrir = (r: Ruta | 'nueva') => { setError(undefined); setEdit(r); setNombre(r === 'nueva' ? '' : r.nombre); setCobradorId(r === 'nueva' ? '' : (r.cobrador?.id ?? '')); };
  async function guardar(e: FormEvent) {
    e.preventDefault();
    try {
      await api(edit === 'nueva' ? '/rutas' : `/rutas/${(edit as Ruta).id}`, { method: edit === 'nueva' ? 'POST' : 'PATCH', body: { nombre, cobradorId: cobradorId || null } });
      setEdit(null);
      void qc.invalidateQueries({ queryKey: ['rutas-admin'] });
      void qc.invalidateQueries({ queryKey: ['rutas'] });
    } catch (err) { setError(err); }
  }
  return (
    <>
      <Titulo acciones={<Button onClick={() => abrir('nueva')}>+ Nueva ruta</Button>}>Rutas de cobranza</Titulo>
      <ErrorMsg e={q.error} />
      {q.isLoading && <Cargando />}
      <Card className="!p-0">
        <Tabla cabeceras={['Ruta', 'Cobrador', 'Cuentas activas', '']} vacio={q.data?.length === 0 ? 'Aún no hay rutas' : undefined}>
          {q.data?.map((r) => (
            <tr key={r.id}>
              <Td>{r.nombre}</Td><Td>{r.cobrador?.nombre ?? 'Sin cobrador'}</Td><Td>{r._count.ventas}</Td>
              <Td className="text-right"><button className="text-brand-700 hover:underline" onClick={() => abrir(r)}>Editar</button></Td>
            </tr>
          ))}
        </Tabla>
      </Card>
      <Modal abierto={!!edit} titulo={edit === 'nueva' ? 'Nueva ruta' : 'Editar ruta'} onCerrar={() => setEdit(null)}>
        <form onSubmit={guardar} className="space-y-3">
          <Field label="Nombre"><Input required value={nombre} onChange={(e) => setNombre(e.target.value)} /></Field>
          <Field label="Cobrador responsable">
            <Select value={cobradorId} onChange={(e) => setCobradorId(e.target.value)}>
              <option value="">Sin asignar</option>
              {users.data?.filter((u) => u.rol !== 'VENDEDOR').map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
            </Select>
          </Field>
          <ErrorMsg e={error} />
          <Button type="submit" className="w-full">Guardar</Button>
        </form>
      </Modal>
    </>
  );
}
