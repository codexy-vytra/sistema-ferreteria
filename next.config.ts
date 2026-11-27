import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // El cliente de Prisma no debe empaquetarse: se carga como dependencia externa
  // del runtime de Node. Sin esto, el bundler rompe la carga del query compiler.
  serverExternalPackages: ['@prisma/client', '@prisma/adapter-neon'],
  typedRoutes: true,
}

export default nextConfig
