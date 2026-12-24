'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { puedeVender } from '@muebles/shared';
import { api, qs } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { ClienteForm } from '@/components/cliente-form';
import type { Cliente } from '@/components/cliente-form';
import { Button, Card, Cargando, ErrorMsg, Input, Modal, Tabla, Td, Titulo } from '@/components/ui';

export default function Clientes() {
  const { usuario } = useAuth();
  const [q, setQ] = useState('');
  const [nuevo, setNuevo] = useState(false);
  const lista = useQuery({ queryKey: ['clientes', q], queryFn: () => api<Cliente[]>(`/clientes${qs({ q })}`) });
  return (
    <>
      <Titulo acciones={usuario && puedeVender(usuario.rol) && <Button onClick={() => setNuevo(true)}>+ Nuevo cliente</Button>}>Clientes</Titulo>
      <Input placeholder="Buscar por nombre, teléfono o domicilio…" value={q} onChange={(e) => setQ(e.target.value)} className="mb-3" />
      <ErrorMsg e={lista.error} />
      {lista.isLoading && <Cargando />}
      <Card className="!p-0">
        <Tabla cabeceras={['Nombre', 'Teléfono', 'Domicilio', 'Aval']} vacio={lista.data?.length === 0 ? 'Sin clientes' : undefined}>
          {lista.data?.map((c) => (
            <tr key={c.id} className="hover:bg-gray-50">
              <Td><Link href={`/clientes/${c.id}`} className="font-medium text-brand-700 hover:underline">{c.nombre}</Link></Td>
              <Td>{c.telefono ?? '—'}</Td>
              <Td>{c.domicilio}</Td>
              <Td>{c.avalNombre ?? '—'}</Td>
            </tr>
          ))}
        </Tabla>
      </Card>
      <Modal abierto={nuevo} titulo="Nuevo cliente" onCerrar={() => setNuevo(false)}>
        <ClienteForm onGuardado={() => setNuevo(false)} />
      </Modal>
    </>
  );
}
