import { useEffect } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { useAuthStore } from "@/app/auth/store/auth.store";
import { usePermissionStore } from "@/shared/security/permissionStore";
import { initialViews } from "@/shared/security/initialViews";

export const routePermissions: [string, string][] = [
  ["/sales/pos", "VENTAS.POS"], ["/sales/tables", "VENTAS.MESAS"],
  ["/sales/order_notes", "VENTAS.LISTA"], ["/sales/boletas_summary", "VENTAS.RESUMEN_BOLETAS"],
  ["/sales/send_note", "VENTAS.NOTA_PEDIDO"], ["/sales/small_cash", "CAJA.GESTIONAR"], ["/sales", "VENTAS.VER"],
  ["/pos", "VENTAS.POS"], ["/tables", "VENTAS.MESAS"], ["/products", "MANTENIMIENTO.PRODUCTOS"],
  ["/customers", "CLIENTES.GESTIONAR"], ["/purchases", "COMPRAS.GESTIONAR"], ["/shopping", "COMPRAS.GESTIONAR"],
  ["/reports/sales", "VENTAS.VER"],
  ["/reports/sales-products", "VENTAS.VER"],
  ["/cash_flow_control", "CAJA.CONTROL"], ["/petty-cash-movements", "CAJA.GESTIONAR"],
  ["/accounting/boletas_summary", "VENTAS.RESUMEN_BOLETAS"],
  ["/accounting/credit-notes", "CONFIGURACION.FACTURACION"],
  ["/accounting", "CONFIGURACION.FACTURACION"],
  ["/maintenance/areas", "MANTENIMIENTO.AREAS"], ["/maintenance/categories", "MANTENIMIENTO.CATEGORIAS"],
  ["/maintenance/providers", "MANTENIMIENTO.PROVEEDORES"], ["/maintenance/holidays", "MANTENIMIENTO.FERIADOS"],
  ["/maintenance/computers", "MANTENIMIENTO.COMPUTADORAS"], ["/maintenance/employees", "MANTENIMIENTO.EMPLEADOS"],
  ["/maintenance/users", "MANTENIMIENTO.USUARIOS"], ["/maintenance/tables", "MANTENIMIENTO.MESAS"],
  ["/maintenance", "MANTENIMIENTO.VER"],
  ["/configuration/permissions-users", "CONFIGURACION.PERMISOS"], ["/configuration/permissions", "CONFIGURACION.PERMISOS"], ["/configuration/billing", "CONFIGURACION.FACTURACION"], ["/configuration/comprobantes", "CONFIGURACION.FACTURACION"],
  ["/configuration", "CONFIGURACION.VER"],
];

export const navigationPaths = [
  "/sales/pos",
  "/sales/tables",
  "/sales/order_notes",
  "/cash_flow_control",
  "/petty-cash-movements",
  "/reports/sales",
  "/reports/sales-products",
  "/accounting",
  "/sales/boletas_summary",
  "/maintenance",
  "/configuration",
];

export function canAccessNavigation(path: string, permissions: string[]) {
  const required = routePermissions.find(([route]) => route === path)?.[1];
  return !required || permissions.includes(required);
}

export function DefaultHome() {
  const permissions = usePermissionStore((state) => state.permissions);
  const configured = usePermissionStore((state) => state.initialView);
  const preferred = configured && initialViews.some(([path]) => path === configured) ? configured : "/sales/tables";
  const destination = canAccessNavigation(preferred, permissions)
    ? preferred
    : [...navigationPaths, ...initialViews.map(([path]) => path)].find((path) => canAccessNavigation(path, permissions));
  if (!destination) {
    return <p role="alert" className="p-4">No tienes módulos disponibles. Solicita acceso al administrador.</p>;
  }
  return <Navigate to={destination} replace />;
}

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
