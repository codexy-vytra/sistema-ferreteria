import type { Metadata, Viewport } from 'next'
import { Fira_Sans } from 'next/font/google'
import { ProveedorTema, SCRIPT_TEMA_INICIAL } from '@/shared/ui/tema'
import './globals.css'

/**
 * Fira Sans: una grotesca de lectura rápida, con cifras claras y una 1 que no
 * se confunde con una l. Importa cuando lo que se lee todo el día son códigos
 * y precios.
 *
 * Se sirve desde el propio dominio (next/font la descarga en el build), así
 * que no depende de Google en tiempo de ejecución y sigue andando sin internet
 * —que es justamente lo que el sistema tiene que soportar—.
 */
const fira = Fira_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--fuente-base',
})

export const metadata: Metadata = {
  title: 'Mi Ferretería',
  description: 'Consulta de precios, stock y ventas',
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Sin maximumScale: impedir el zoom deja afuera a quien necesita agrandar.
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR" suppressHydrationWarning>
      <head>
        {/*
          Fija el tema antes del primer pintado. Sin esto, cada carga arranca
          en claro y salta a oscuro cuando React toma el control: un fogonazo
          blanco en la cara, de noche, varias veces por turno.
        */}
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA_INICIAL }} />
      </head>
      {/*
        Las extensiones del navegador le agregan atributos al `body` antes de
        que React arranque --ColorZilla le pone `cz-shortcut-listen`-- y React
        lo reporta como que el servidor y el cliente no coinciden. No es un
        problema del programa y no hay forma de evitarlo desde acá: lo unico
        que se puede hacer es no avisar por ESTE elemento.

        Va solo en el `body` y no en los de adentro: adentro, una diferencia
        entre servidor y cliente si es un error nuestro --una fecha formateada
        con la zona horaria del navegador, por ejemplo-- y hay que verlo.
      */}
      <body
        suppressHydrationWarning
        className={`${fira.variable} min-h-dvh font-[family-name:var(--fuente-base)] antialiased`}
      >
        <ProveedorTema>{children}</ProveedorTema>
      </body>
    </html>
  )
}
