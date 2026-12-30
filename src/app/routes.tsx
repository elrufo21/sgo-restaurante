import { Navigate, RouterProvider, createBrowserRouter } from "react-router";
import cashFlowRoutes from "@/app/cashFlow/routes";
import maintenanceRoutes from "@/app/maintenance/routes";
import productRoutes from "@/app/products/routes";
import customerRoutes from "./customers/routes";
import salesRoutes from "./sales/routes";
import posRoutes from "./pos/routes";
import purchansesRoutes from "./purchases/routes";
import shoppingRoutes from "./shopping/routes";
import sendNoteRoutes from "./sendNote/routes";
import boletasSummaryRoutes from "./boletasSummary/routes";
import configurationRoutes from "./configuration/routes";
import tablesRoutes from "./tables/routes";
import accountingRoutes from "./accounting/routes";
import MainLayout from "./layout/MainLayout";
import { RedirectIfAuthenticated, RequireAuth } from "./guards/AuthGuard";
import LoginPage from "@/app/auth/pages/LoginPage";
import { RouteErrorBoundary } from "./RouteErrorBoundary";
import { DefaultHome, ModuleAccessGuard } from "./guards/ModuleAccessGuard";

const router = createBrowserRouter([
  {
    path: "/login",
    errorElement: <RouteErrorBoundary />,
    element: (
      <RedirectIfAuthenticated>
        <LoginPage />
      </RedirectIfAuthenticated>
    ),
  },
  {
    path: "/",
    errorElement: <RouteErrorBoundary />,
    hydrateFallbackElement: (
      <p role="status" className="p-4 text-sm text-slate-600">Cargando…</p>
    ),
    element: (
      <RequireAuth>
        <MainLayout />
      </RequireAuth>
    ),
    children: [
      { element: <ModuleAccessGuard />, children: [
      { index: true, element: <DefaultHome /> },
      ...productRoutes,
      ...customerRoutes,
      ...salesRoutes,
      { path: "reports/sales", lazy: async () => ({ Component: (await import("@/app/reports/pages/SalesReportPage")).default }), handle: { breadcrumb: [{ label: "Reporte de ventas" }] } },
      { path: "reports/sales-products", lazy: async () => ({ Component: (await import("@/app/reports/pages/ProductSalesReportPage")).default }), handle: { breadcrumb: [{ label: "Resumen de ventas por producto" }] } },
      ...posRoutes, // legacy direct routes (kept for compatibility if needed)
      ...purchansesRoutes, // legacy direct routes
      ...shoppingRoutes, // legacy direct routes
      ...sendNoteRoutes, // legacy direct routes
      ...boletasSummaryRoutes,
      ...tablesRoutes,
      ...accountingRoutes,
      { path: "tables", element: <Navigate to="/sales/tables" replace /> },
      ...configurationRoutes,
      ...maintenanceRoutes,
      ...cashFlowRoutes,
      { path: "*", element: <h1>404 - Not Found</h1> },
      ] },
    ],
  },
  { path: "*", element: <Navigate to="/login" replace /> },
]);

export default function Router() {
  return <RouterProvider router={router} />;
}
