import '@fontsource-variable/inter';
import '@fontsource-variable/sora';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: 'Abonix',
  description: 'Ventas a crédito, cobranza y comisiones para mueblerías',
  manifest: '/manifest.json',
};
export const viewport: Viewport = { themeColor: '#0F766E', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-MX">
      <body className="bg-fondo text-tinta antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
