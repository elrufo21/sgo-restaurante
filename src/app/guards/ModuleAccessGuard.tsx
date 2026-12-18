import { useEffect } from "react";
import { Outlet, useLocation } from "react-router";
import { useAuthStore } from "@/app/auth/store/auth.store";
import { usePermissionStore } from "@/shared/security/permissionStore";

export const routePermissions: [string, string][] = [
  ["/sales/pos", "VENTAS.POS"], ["/sales/tables", "VENTAS.MESAS"],
  ["/sales/order_notes", "VENTAS.LISTA"], ["/sales/boletas_summary", "VENTAS.RESUMEN_BOLETAS"],
  ["/sales/send_note", "VENTAS.NOTA_PEDIDO"], ["/sales", "VENTAS.VER"],
  ["/pos", "VENTAS.POS"], ["/tables", "VENTAS.MESAS"], ["/products", "MANTENIMIENTO.PRODUCTOS"],
  ["/customers", "CLIENTES.GESTIONAR"], ["/purchases", "COMPRAS.GESTIONAR"], ["/shopping", "COMPRAS.GESTIONAR"],
  ["/cash_flow_control", "CAJA.CONTROL"],
  ["/maintenance/areas", "MANTENIMIENTO.AREAS"], ["/maintenance/categories", "MANTENIMIENTO.CATEGORIAS"],
  ["/maintenance/providers", "MANTENIMIENTO.PROVEEDORES"], ["/maintenance/holidays", "MANTENIMIENTO.FERIADOS"],
  ["/maintenance/computers", "MANTENIMIENTO.COMPUTADORAS"], ["/maintenance/employees", "MANTENIMIENTO.EMPLEADOS"],
  ["/maintenance/users", "MANTENIMIENTO.USUARIOS"], ["/maintenance/tables", "MANTENIMIENTO.MESAS"],
  ["/maintenance", "MANTENIMIENTO.VER"],
  ["/configuration/permissions-users", "CONFIGURACION.PERMISOS"], ["/configuration/permissions", "CONFIGURACION.PERMISOS"], ["/configuration/billing", "CONFIGURACION.FACTURACION"],
  ["/configuration", "CONFIGURACION.VER"],
];

export function ModuleAccessGuard() {
  const token = useAuthStore((s) => s.token);
  const { pathname } = useLocation();
  const state = usePermissionStore();
  useEffect(() => { if (token) void state.load(token); }, [token, state.load]);
  if (!token || state.token !== token || state.loading) return <p role="status" className="p-4">Cargando permisos...</p>;
  if (state.error) return <div role="alert" className="p-4">No se pudieron cargar los permisos. <button onClick={() => void state.load(token)}>Reintentar</button></div>;
  const required = routePermissions.find(([path]) => pathname === path || pathname.startsWith(`${path}/`))?.[1];
  if (required && !state.permissions.includes(required)) return <p role="alert" className="p-4">No tienes permiso para acceder a esta sección.</p>;
  return <Outlet />;
}
