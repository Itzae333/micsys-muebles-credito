import withPWA from '@ducanh2912/next-pwa';

/** @type {import('next').NextConfig} */
// El lint se corre desde la raíz (eslint.config.mjs), no durante el build.
const nextConfig = { eslint: { ignoreDuringBuilds: true } };

// PWA: el cobrador en ruta debe poder capturar abonos sin internet (se sincronizan con Dexie).
export default withPWA({
  dest: 'public',
  cacheOnFrontEndNav: true,
  reloadOnOnline: false,
  swcMinify: true,
  disable: process.env.NODE_ENV === 'development',
})(nextConfig);
