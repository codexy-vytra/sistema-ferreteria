-- CreateEnum
CREATE TYPE "Rol" AS ENUM ('ADMIN', 'ENCARGADO', 'VENDEDOR');

-- CreateEnum
CREATE TYPE "MedioPago" AS ENUM ('EFECTIVO', 'TRANSFERENCIA', 'TARJETA_DEBITO', 'TARJETA_CREDITO', 'MERCADO_PAGO', 'CUENTA_CORRIENTE');

-- CreateEnum
CREATE TYPE "EstadoVenta" AS ENUM ('CONFIRMADA', 'ANULADA');

-- CreateEnum
CREATE TYPE "OrigenVenta" AS ENUM ('ONLINE', 'OFFLINE_SINCRONIZADA');

-- CreateEnum
CREATE TYPE "TipoMovimientoStock" AS ENUM ('VENTA', 'ANULACION_VENTA', 'COMPRA', 'AJUSTE', 'CARGA_INICIAL', 'MERMA');

-- CreateEnum
CREATE TYPE "OrigenPrecio" AS ENUM ('CALCULADO', 'MANUAL');

-- CreateEnum
CREATE TYPE "AlcanceRegla" AS ENUM ('GLOBAL', 'CATEGORIA', 'PROVEEDOR', 'PRODUCTO');

-- CreateEnum
CREATE TYPE "ModoRedondeo" AS ENUM ('SIN_REDONDEO', 'MAS_CERCANO', 'ARRIBA', 'ABAJO', 'TERMINACION_9');

-- CreateEnum
CREATE TYPE "EstadoImportacion" AS ENUM ('BORRADOR', 'PREVISUALIZADA', 'APLICADA', 'REVERTIDA', 'ERROR');

-- CreateEnum
CREATE TYPE "AccionFilaImport" AS ENUM ('CREAR', 'ACTUALIZAR', 'SIN_CAMBIO', 'ERROR');

-- CreateEnum
CREATE TYPE "CondicionIva" AS ENUM ('CONSUMIDOR_FINAL', 'RESPONSABLE_INSCRIPTO', 'MONOTRIBUTISTA', 'EXENTO');

-- CreateEnum
CREATE TYPE "TipoMovimientoCuenta" AS ENUM ('VENTA_A_CUENTA', 'PAGO_RECIBIDO', 'AJUSTE', 'NOTA_CREDITO');

-- CreateTable
CREATE TABLE "Usuario" (
    "id" TEXT NOT NULL,
    "usuario" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "pinHash" TEXT,
    "rol" "Rol" NOT NULL DEFAULT 'VENDEDOR',
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "ultimoAccesoEn" TIMESTAMP(3),
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Sesion" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiraEn" TIMESTAMP(3) NOT NULL,
    "revocadaEn" TIMESTAMP(3),
    "userAgent" TEXT,
    "ip" TEXT,
    "creadaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Sesion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Categoria" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "activa" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Categoria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Proveedor" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "cuit" TEXT,
    "contacto" TEXT,
    "telefono" TEXT,
    "email" TEXT,
    "notas" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Proveedor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Producto" (
    "id" TEXT NOT NULL,
    "codigoInterno" TEXT NOT NULL,
    "codigoBarras" TEXT,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "textoBusqueda" TEXT NOT NULL,
    "categoriaId" TEXT,
    "unidadMedida" TEXT NOT NULL DEFAULT 'UN',
    "costo" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "costoActualizadoEn" TIMESTAMP(3),
    "costoMoneda" TEXT NOT NULL DEFAULT 'ARS',
    "precioLista" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "precioEfectivo" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "origenPrecio" "OrigenPrecio" NOT NULL DEFAULT 'CALCULADO',
    "reglaPrecioId" TEXT,
    "reglaPrecioVersion" INTEGER,
    "preciosCalculadosEn" TIMESTAMP(3),
    "stock" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "stockMinimo" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "controlaStock" BOOLEAN NOT NULL DEFAULT true,
    "popularidad" INTEGER NOT NULL DEFAULT 0,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "eliminadoEn" TIMESTAMP(3),
    "rev" BIGINT NOT NULL DEFAULT 0,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Producto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductoProveedor" (
    "id" TEXT NOT NULL,
    "productoId" TEXT NOT NULL,
    "proveedorId" TEXT NOT NULL,
    "codigoProveedor" TEXT NOT NULL,
    "nombreProveedor" TEXT,
    "costo" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "costoMoneda" TEXT NOT NULL DEFAULT 'ARS',
    "costoActualizadoEn" TIMESTAMP(3),
    "esPrincipal" BOOLEAN NOT NULL DEFAULT true,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductoProveedor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReglaPrecio" (
    "id" TEXT NOT NULL,
    "claveRegla" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "nombre" TEXT NOT NULL,
    "alcance" "AlcanceRegla" NOT NULL,
    "categoriaId" TEXT,
    "proveedorId" TEXT,
    "productoId" TEXT,
    "prioridad" INTEGER NOT NULL DEFAULT 0,
    "markupPct" DECIMAL(9,4) NOT NULL DEFAULT 0,
    "ivaPct" DECIMAL(9,4) NOT NULL DEFAULT 0,
    "descuentoEfectivoPct" DECIMAL(9,4) NOT NULL DEFAULT 0,
    "recargoFijo" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "modoRedondeo" "ModoRedondeo" NOT NULL DEFAULT 'MAS_CERCANO',
    "pasoRedondeoLista" DECIMAL(14,2) NOT NULL DEFAULT 1,
    "pasoRedondeoEfectivo" DECIMAL(14,2) NOT NULL DEFAULT 1,
    "expresion" TEXT,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "vigenteDesde" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "vigenteHasta" TIMESTAMP(3),
    "creadaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creadaPorId" TEXT,

    CONSTRAINT "ReglaPrecio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HistorialPrecio" (
    "id" TEXT NOT NULL,
    "productoId" TEXT NOT NULL,
    "costoAnterior" DECIMAL(14,4),
    "costoNuevo" DECIMAL(14,4),
    "precioListaAnterior" DECIMAL(14,2),
    "precioListaNuevo" DECIMAL(14,2),
    "precioEfectivoAnterior" DECIMAL(14,2),
    "precioEfectivoNuevo" DECIMAL(14,2),
    "motivo" TEXT NOT NULL,
    "importacionId" TEXT,
    "usuarioId" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HistorialPrecio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MovimientoStock" (
    "id" TEXT NOT NULL,
    "productoId" TEXT NOT NULL,
    "tipo" "TipoMovimientoStock" NOT NULL,
    "cantidad" DECIMAL(14,3) NOT NULL,
    "saldoResultante" DECIMAL(14,3) NOT NULL,
    "ventaId" TEXT,
    "motivo" TEXT,
    "usuarioId" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MovimientoStock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Venta" (
    "id" TEXT NOT NULL,
    "numero" SERIAL NOT NULL,
    "clientRequestId" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "clienteId" TEXT,
    "estado" "EstadoVenta" NOT NULL DEFAULT 'CONFIRMADA',
    "origen" "OrigenVenta" NOT NULL DEFAULT 'ONLINE',
    "subtotal" DECIMAL(14,2) NOT NULL,
    "descuentoTotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(14,2) NOT NULL,
    "costoTotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaCliente" TIMESTAMP(3),
    "sincronizadaEn" TIMESTAMP(3),
    "anuladaEn" TIMESTAMP(3),
    "anuladaPorId" TEXT,
    "motivoAnulacion" TEXT,
    "notas" TEXT,
    "tipoComprobante" TEXT,
    "puntoVenta" INTEGER,
    "numeroComprobante" INTEGER,
    "cae" TEXT,
    "caeVencimiento" TIMESTAMP(3),

    CONSTRAINT "Venta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ItemVenta" (
    "id" TEXT NOT NULL,
    "ventaId" TEXT NOT NULL,
    "productoId" TEXT,
    "codigoInterno" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "categoriaNombre" TEXT,
    "unidadMedida" TEXT NOT NULL DEFAULT 'UN',
    "cantidad" DECIMAL(14,3) NOT NULL,
    "precioUnitario" DECIMAL(14,2) NOT NULL,
    "precioListaSnap" DECIMAL(14,2) NOT NULL,
    "costoUnitario" DECIMAL(14,4) NOT NULL,
    "descuentoPct" DECIMAL(9,4) NOT NULL DEFAULT 0,
    "subtotal" DECIMAL(14,2) NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ItemVenta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PagoVenta" (
    "id" TEXT NOT NULL,
    "ventaId" TEXT NOT NULL,
    "medio" "MedioPago" NOT NULL,
    "monto" DECIMAL(14,2) NOT NULL,
    "recibido" DECIMAL(14,2),
    "vuelto" DECIMAL(14,2),
    "referencia" TEXT,

    CONSTRAINT "PagoVenta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cliente" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "telefono" TEXT,
    "email" TEXT,
    "notas" TEXT,
    "cuit" TEXT,
    "razonSocial" TEXT,
    "condicionIva" "CondicionIva" NOT NULL DEFAULT 'CONSUMIDOR_FINAL',
    "domicilio" TEXT,
    "saldo" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "limiteCredito" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "permiteFiado" BOOLEAN NOT NULL DEFAULT false,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Cliente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MovimientoCuentaCorriente" (
    "id" TEXT NOT NULL,
    "clienteId" TEXT NOT NULL,
    "tipo" "TipoMovimientoCuenta" NOT NULL,
    "monto" DECIMAL(14,2) NOT NULL,
    "saldoResultante" DECIMAL(14,2) NOT NULL,
    "ventaId" TEXT,
    "medio" "MedioPago",
    "detalle" TEXT,
    "usuarioId" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MovimientoCuentaCorriente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Importacion" (
    "id" TEXT NOT NULL,
    "proveedorId" TEXT,
    "archivoNombre" TEXT NOT NULL,
    "archivoHash" TEXT,
    "estado" "EstadoImportacion" NOT NULL DEFAULT 'BORRADOR',
    "mapeo" JSONB NOT NULL,
    "totalFilas" INTEGER NOT NULL DEFAULT 0,
    "filasCrear" INTEGER NOT NULL DEFAULT 0,
    "filasActualizar" INTEGER NOT NULL DEFAULT 0,
    "filasSinCambio" INTEGER NOT NULL DEFAULT 0,
    "filasError" INTEGER NOT NULL DEFAULT 0,
    "umbralVariacion" DECIMAL(9,4) NOT NULL DEFAULT 0.3,
    "creadaPorId" TEXT NOT NULL,
    "creadaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aplicadaEn" TIMESTAMP(3),
    "revertidaEn" TIMESTAMP(3),
    "error" TEXT,

    CONSTRAINT "Importacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FilaImportacion" (
    "id" TEXT NOT NULL,
    "importacionId" TEXT NOT NULL,
    "nroFila" INTEGER NOT NULL,
    "crudo" JSONB NOT NULL,
    "codigoProveedor" TEXT,
    "codigoInterno" TEXT,
    "nombreArchivo" TEXT,
    "productoId" TEXT,
    "accion" "AccionFilaImport" NOT NULL DEFAULT 'SIN_CAMBIO',
    "costoAnterior" DECIMAL(14,4),
    "costoNuevo" DECIMAL(14,4),
    "variacionPct" DECIMAL(9,4),
    "precioListaPreview" DECIMAL(14,2),
    "precioEfectivoPreview" DECIMAL(14,2),
    "incluida" BOOLEAN NOT NULL DEFAULT true,
    "aplicada" BOOLEAN NOT NULL DEFAULT false,
    "error" TEXT,

    CONSTRAINT "FilaImportacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MapeoImportProveedor" (
    "id" TEXT NOT NULL,
    "proveedorId" TEXT NOT NULL,
    "mapeo" JSONB NOT NULL,
    "hoja" TEXT,
    "filaEncabezado" INTEGER NOT NULL DEFAULT 1,
    "separadorDecimal" TEXT NOT NULL DEFAULT ',',
    "separadorMiles" TEXT NOT NULL DEFAULT '.',
    "delimitadorCsv" TEXT NOT NULL DEFAULT ';',
    "codificacion" TEXT NOT NULL DEFAULT 'utf-8',
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MapeoImportProveedor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Configuracion" (
    "clave" TEXT NOT NULL,
    "valor" JSONB NOT NULL,
    "descripcion" TEXT,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,
    "actualizadoPorId" TEXT,

    CONSTRAINT "Configuracion_pkey" PRIMARY KEY ("clave")
);

-- CreateTable
CREATE TABLE "Auditoria" (
    "id" TEXT NOT NULL,
    "entidad" TEXT NOT NULL,
    "entidadId" TEXT NOT NULL,
    "accion" TEXT NOT NULL,
    "antes" JSONB,
    "despues" JSONB,
    "usuarioId" TEXT,
    "ip" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Auditoria_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_usuario_key" ON "Usuario"("usuario");

-- CreateIndex
CREATE INDEX "Usuario_activo_idx" ON "Usuario"("activo");

-- CreateIndex
CREATE UNIQUE INDEX "Sesion_tokenHash_key" ON "Sesion"("tokenHash");

-- CreateIndex
CREATE INDEX "Sesion_usuarioId_expiraEn_idx" ON "Sesion"("usuarioId", "expiraEn");

-- CreateIndex
CREATE UNIQUE INDEX "Categoria_nombre_key" ON "Categoria"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "Categoria_slug_key" ON "Categoria"("slug");

-- CreateIndex
CREATE INDEX "Categoria_activa_orden_idx" ON "Categoria"("activa", "orden");

-- CreateIndex
CREATE UNIQUE INDEX "Proveedor_nombre_key" ON "Proveedor"("nombre");

-- CreateIndex
CREATE INDEX "Proveedor_activo_idx" ON "Proveedor"("activo");

-- CreateIndex
CREATE UNIQUE INDEX "Producto_codigoInterno_key" ON "Producto"("codigoInterno");

-- CreateIndex
CREATE UNIQUE INDEX "Producto_codigoBarras_key" ON "Producto"("codigoBarras");

-- CreateIndex
CREATE INDEX "Producto_rev_idx" ON "Producto"("rev");

-- CreateIndex
CREATE INDEX "Producto_categoriaId_activo_idx" ON "Producto"("categoriaId", "activo");

-- CreateIndex
CREATE INDEX "Producto_activo_eliminadoEn_idx" ON "Producto"("activo", "eliminadoEn");

-- CreateIndex
CREATE INDEX "Producto_costoActualizadoEn_idx" ON "Producto"("costoActualizadoEn");

-- CreateIndex
CREATE INDEX "Producto_nombre_idx" ON "Producto"("nombre");

-- CreateIndex
CREATE INDEX "ProductoProveedor_productoId_esPrincipal_idx" ON "ProductoProveedor"("productoId", "esPrincipal");

-- CreateIndex
CREATE UNIQUE INDEX "ProductoProveedor_proveedorId_codigoProveedor_key" ON "ProductoProveedor"("proveedorId", "codigoProveedor");

-- CreateIndex
CREATE UNIQUE INDEX "ProductoProveedor_productoId_proveedorId_key" ON "ProductoProveedor"("productoId", "proveedorId");

-- CreateIndex
CREATE INDEX "ReglaPrecio_activa_alcance_prioridad_idx" ON "ReglaPrecio"("activa", "alcance", "prioridad");

-- CreateIndex
CREATE UNIQUE INDEX "ReglaPrecio_claveRegla_version_key" ON "ReglaPrecio"("claveRegla", "version");

-- CreateIndex
CREATE INDEX "HistorialPrecio_productoId_creadoEn_idx" ON "HistorialPrecio"("productoId", "creadoEn");

-- CreateIndex
CREATE INDEX "HistorialPrecio_importacionId_idx" ON "HistorialPrecio"("importacionId");

-- CreateIndex
CREATE INDEX "MovimientoStock_productoId_creadoEn_idx" ON "MovimientoStock"("productoId", "creadoEn");

-- CreateIndex
CREATE INDEX "MovimientoStock_ventaId_idx" ON "MovimientoStock"("ventaId");

-- CreateIndex
CREATE INDEX "MovimientoStock_tipo_creadoEn_idx" ON "MovimientoStock"("tipo", "creadoEn");

-- CreateIndex
CREATE UNIQUE INDEX "Venta_numero_key" ON "Venta"("numero");

-- CreateIndex
CREATE UNIQUE INDEX "Venta_clientRequestId_key" ON "Venta"("clientRequestId");

-- CreateIndex
CREATE INDEX "Venta_fecha_idx" ON "Venta"("fecha");

-- CreateIndex
CREATE INDEX "Venta_usuarioId_fecha_idx" ON "Venta"("usuarioId", "fecha");

-- CreateIndex
CREATE INDEX "Venta_estado_fecha_idx" ON "Venta"("estado", "fecha");

-- CreateIndex
CREATE INDEX "Venta_clienteId_fecha_idx" ON "Venta"("clienteId", "fecha");

-- CreateIndex
CREATE INDEX "ItemVenta_ventaId_orden_idx" ON "ItemVenta"("ventaId", "orden");

-- CreateIndex
CREATE INDEX "ItemVenta_productoId_idx" ON "ItemVenta"("productoId");

-- CreateIndex
CREATE INDEX "PagoVenta_ventaId_idx" ON "PagoVenta"("ventaId");

-- CreateIndex
CREATE INDEX "PagoVenta_medio_idx" ON "PagoVenta"("medio");

-- CreateIndex
CREATE INDEX "Cliente_activo_nombre_idx" ON "Cliente"("activo", "nombre");

-- CreateIndex
CREATE INDEX "Cliente_cuit_idx" ON "Cliente"("cuit");

-- CreateIndex
CREATE INDEX "MovimientoCuentaCorriente_clienteId_creadoEn_idx" ON "MovimientoCuentaCorriente"("clienteId", "creadoEn");

-- CreateIndex
CREATE INDEX "MovimientoCuentaCorriente_ventaId_idx" ON "MovimientoCuentaCorriente"("ventaId");

-- CreateIndex
CREATE INDEX "Importacion_proveedorId_creadaEn_idx" ON "Importacion"("proveedorId", "creadaEn");

-- CreateIndex
CREATE INDEX "Importacion_estado_idx" ON "Importacion"("estado");

-- CreateIndex
CREATE INDEX "FilaImportacion_importacionId_accion_idx" ON "FilaImportacion"("importacionId", "accion");

-- CreateIndex
CREATE UNIQUE INDEX "FilaImportacion_importacionId_nroFila_key" ON "FilaImportacion"("importacionId", "nroFila");

-- CreateIndex
CREATE UNIQUE INDEX "MapeoImportProveedor_proveedorId_key" ON "MapeoImportProveedor"("proveedorId");

-- CreateIndex
CREATE INDEX "Auditoria_entidad_entidadId_creadoEn_idx" ON "Auditoria"("entidad", "entidadId", "creadoEn");

-- CreateIndex
CREATE INDEX "Auditoria_usuarioId_creadoEn_idx" ON "Auditoria"("usuarioId", "creadoEn");

-- AddForeignKey
ALTER TABLE "Sesion" ADD CONSTRAINT "Sesion_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Producto" ADD CONSTRAINT "Producto_categoriaId_fkey" FOREIGN KEY ("categoriaId") REFERENCES "Categoria"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Producto" ADD CONSTRAINT "Producto_reglaPrecioId_fkey" FOREIGN KEY ("reglaPrecioId") REFERENCES "ReglaPrecio"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductoProveedor" ADD CONSTRAINT "ProductoProveedor_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Producto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductoProveedor" ADD CONSTRAINT "ProductoProveedor_proveedorId_fkey" FOREIGN KEY ("proveedorId") REFERENCES "Proveedor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReglaPrecio" ADD CONSTRAINT "ReglaPrecio_categoriaId_fkey" FOREIGN KEY ("categoriaId") REFERENCES "Categoria"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReglaPrecio" ADD CONSTRAINT "ReglaPrecio_proveedorId_fkey" FOREIGN KEY ("proveedorId") REFERENCES "Proveedor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReglaPrecio" ADD CONSTRAINT "ReglaPrecio_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Producto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReglaPrecio" ADD CONSTRAINT "ReglaPrecio_creadaPorId_fkey" FOREIGN KEY ("creadaPorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HistorialPrecio" ADD CONSTRAINT "HistorialPrecio_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Producto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HistorialPrecio" ADD CONSTRAINT "HistorialPrecio_importacionId_fkey" FOREIGN KEY ("importacionId") REFERENCES "Importacion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HistorialPrecio" ADD CONSTRAINT "HistorialPrecio_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovimientoStock" ADD CONSTRAINT "MovimientoStock_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Producto"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovimientoStock" ADD CONSTRAINT "MovimientoStock_ventaId_fkey" FOREIGN KEY ("ventaId") REFERENCES "Venta"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovimientoStock" ADD CONSTRAINT "MovimientoStock_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Venta" ADD CONSTRAINT "Venta_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Venta" ADD CONSTRAINT "Venta_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Venta" ADD CONSTRAINT "Venta_anuladaPorId_fkey" FOREIGN KEY ("anuladaPorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemVenta" ADD CONSTRAINT "ItemVenta_ventaId_fkey" FOREIGN KEY ("ventaId") REFERENCES "Venta"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemVenta" ADD CONSTRAINT "ItemVenta_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Producto"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PagoVenta" ADD CONSTRAINT "PagoVenta_ventaId_fkey" FOREIGN KEY ("ventaId") REFERENCES "Venta"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovimientoCuentaCorriente" ADD CONSTRAINT "MovimientoCuentaCorriente_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovimientoCuentaCorriente" ADD CONSTRAINT "MovimientoCuentaCorriente_ventaId_fkey" FOREIGN KEY ("ventaId") REFERENCES "Venta"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovimientoCuentaCorriente" ADD CONSTRAINT "MovimientoCuentaCorriente_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Importacion" ADD CONSTRAINT "Importacion_proveedorId_fkey" FOREIGN KEY ("proveedorId") REFERENCES "Proveedor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Importacion" ADD CONSTRAINT "Importacion_creadaPorId_fkey" FOREIGN KEY ("creadaPorId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FilaImportacion" ADD CONSTRAINT "FilaImportacion_importacionId_fkey" FOREIGN KEY ("importacionId") REFERENCES "Importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FilaImportacion" ADD CONSTRAINT "FilaImportacion_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Producto"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MapeoImportProveedor" ADD CONSTRAINT "MapeoImportProveedor_proveedorId_fkey" FOREIGN KEY ("proveedorId") REFERENCES "Proveedor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Auditoria" ADD CONSTRAINT "Auditoria_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ===========================================================================
-- SQL manual: lo que Prisma no modela y el sistema necesita.
-- Agregado a mano con `migrate dev --create-only`.
-- ===========================================================================

-- Busqueda difusa y sin acentos en el fallback de servidor.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

-- ---------------------------------------------------------------------------
-- Producto.rev: secuencia monotona global asignada por trigger.
--
-- Es la base de los deltas que mantienen sincronizadas las 3 PCs del mostrador.
-- Va en un trigger y no en la aplicacion a proposito: asi NINGUNA escritura
-- puede olvidarse de versionar, venga de la app, de un script de importacion
-- o de Prisma Studio. Los timestamps no sirven para esto porque los relojes
-- mienten; una secuencia no.
-- ---------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS producto_rev_seq;

CREATE OR REPLACE FUNCTION set_producto_rev() RETURNS trigger AS $$
BEGIN
  NEW.rev := nextval('producto_rev_seq');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_producto_rev
  BEFORE INSERT OR UPDATE ON "Producto"
  FOR EACH ROW EXECUTE FUNCTION set_producto_rev();

-- ---------------------------------------------------------------------------
-- Indices de busqueda del fallback de servidor (pg_trgm).
-- La busqueda normal corre en el cliente; esto cubre el arranque en frio,
-- IndexedDB caido y las pantallas de administracion.
-- ---------------------------------------------------------------------------
CREATE INDEX "idx_producto_texto_trgm"
  ON "Producto" USING GIN ("textoBusqueda" gin_trgm_ops);

CREATE INDEX "idx_producto_codigo_pattern"
  ON "Producto" ("codigoInterno" text_pattern_ops);

-- ---------------------------------------------------------------------------
-- Ultima red contra el stock negativo.
--
-- El camino normal ya es seguro: el descuento de stock se hace con
-- UPDATE ... WHERE stock >= cantidad dentro de una transaccion, que es atomico
-- aun con las 3 cajas vendiendo el mismo articulo al mismo tiempo. Este CHECK
-- existe para el dia que alguien corra un UPDATE a mano mal escrito.
--
-- Si se habilita la configuracion `permitirVenderSinStock`, esta restriccion
-- se elimina con una migracion propia.
-- ---------------------------------------------------------------------------
ALTER TABLE "Producto"
  ADD CONSTRAINT "chk_producto_stock_no_negativo" CHECK ("stock" >= 0);
