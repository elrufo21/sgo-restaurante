export const permissionGroups = [
  { title: "Ventas", permissions: [
    ["VENTAS.VER", "Ventas", "Acceso general a ventas."],
    ["VENTAS.POS", "Punto de venta", "Registrar y cobrar ventas."],
    ["VENTAS.MESAS", "Mesas", "Registrar pedidos y gestionar mesas."],
    ["VENTAS.LISTA", "Notas de pedido", "Consultar notas de pedido."],
    ["VENTAS.NOTA_PEDIDO", "Notas de venta", "Consultar notas de venta."],
    ["VENTAS.RESUMEN_BOLETAS", "Resumen de boletas", "Consultar y enviar resúmenes."],
    ["VENTAS.ANULAR", "Anular comprobantes", "Anular comprobantes emitidos."],
  ] },
  { title: "Caja", permissions: [
    ["CAJA.VER", "Caja", "Acceso general a caja."],
    ["CAJA.CONTROL", "Control de caja", "Consultar movimientos y arqueos."],
    ["CAJA.APERTURA", "Apertura y cierre", "Abrir y cerrar caja."],
    ["CAJA.GESTIONAR", "Gestionar caja", "Modificar movimientos de caja."],
  ] },
  { title: "Operaciones", permissions: [
    ["COMPRAS.GESTIONAR", "Compras", "Gestionar compras."],
    ["CLIENTES.GESTIONAR", "Clientes", "Gestionar clientes."],
  ] },
  { title: "Mantenimiento", permissions: [
    ["MANTENIMIENTO.VER", "Mantenimiento", "Acceso general a los catálogos."],
    ["MANTENIMIENTO.AREAS", "Áreas", "Gestionar áreas."],
    ["MANTENIMIENTO.CATEGORIAS", "Categorías", "Gestionar categorías."],
    ["MANTENIMIENTO.PROVEEDORES", "Proveedores", "Gestionar proveedores."],
    ["MANTENIMIENTO.FERIADOS", "Feriados", "Gestionar feriados."],
    ["MANTENIMIENTO.COMPUTADORAS", "Computadoras", "Gestionar equipos."],
    ["MANTENIMIENTO.PRODUCTOS", "Productos", "Gestionar productos."],
    ["MANTENIMIENTO.EMPLEADOS", "Empleados", "Gestionar empleados."],
    ["MANTENIMIENTO.USUARIOS", "Usuarios", "Gestionar usuarios."],
    ["MANTENIMIENTO.MESAS", "Mesas", "Gestionar mesas."],
  ] },
  { title: "Configuración", permissions: [
    ["CONFIGURACION.VER", "Configuración", "Acceso general a configuración."],
    ["CONFIGURACION.FACTURACION", "Facturación", "Configurar facturación electrónica."],
    ["CONFIGURACION.PERMISOS", "Permisos", "Administrar permisos por área y usuario."],
  ] },
] as const;

export const allPermissionCodes = permissionGroups.flatMap((group) => group.permissions.map(([code]) => code));
