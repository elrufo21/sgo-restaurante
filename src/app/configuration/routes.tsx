import ConfigurationGate from "./ConfigurationGate";
import BillingSettingsPage from "./pages/BillingSettingsPage";
import ConfigurationDashboard from "./pages/ConfigurationDashboard";
import PermissionsSettingsPage from "./pages/PermissionsSettingsPage";
import ComprobantesSettingsPage from "./pages/ComprobantesSettingsPage";

export default [{ element: <ConfigurationGate />, children: [
  { path: "configuration/comprobantes", element: <ComprobantesSettingsPage />, handle: { breadcrumb: [{ label: "Configuración", to: "/configuration" }, { label: "Validación de comprobantes" }] } },
  { path: "configuration/permissions", element: <PermissionsSettingsPage mode="area" />, handle: { breadcrumb: [{ label: "Configuración", to: "/configuration" }, { label: "Permisos por área" }] } },
  { path: "configuration/permissions-users", element: <PermissionsSettingsPage mode="user" />, handle: { breadcrumb: [{ label: "Configuración", to: "/configuration" }, { label: "Permisos por usuario" }] } },
  {
    path: "configuration",
    element: <ConfigurationDashboard />,
    handle: {
      breadcrumb: [{ label: "Configuración" }],
    },
  },
  {
    path: "configuration/billing",
    element: <BillingSettingsPage />,
    handle: {
      breadcrumb: [
        { label: "Configuración", to: "/configuration" },
        { label: "Facturación" },
      ],
    },
  },
]}];

