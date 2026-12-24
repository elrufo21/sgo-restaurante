import AccountingDashboard from "./pages/AccountingDashboard";
import BoletasSummaryPage from "@/app/boletasSummary/pages/BoletasSummaryPage";

export default [
  { path: "accounting", element: <AccountingDashboard />, handle: { breadcrumb: [{ label: "Contabilidad" }] } },
  { path: "accounting/boletas_summary", element: <BoletasSummaryPage />, handle: { breadcrumb: [{ label: "Contabilidad", to: "/accounting" }, { label: "Resumen de boletas" }] } },
  { path: "accounting/credit-notes", lazy: async () => ({ Component: (await import("./pages/CreditNotesPage")).default }), handle: { breadcrumb: [{ label: "Contabilidad", to: "/accounting" }, { label: "Notas de crédito" }] } },
  { path: "accounting/credit-notes/:id", lazy: async () => ({ Component: (await import("./pages/CreditNoteDetailPage")).default }), handle: { breadcrumb: [{ label: "Contabilidad", to: "/accounting" }, { label: "Notas de crédito", to: "/accounting/credit-notes" }, { label: "Detalle" }] } },
  { path: "accounting/sire-ventas", lazy: async () => ({ Component: (await import("./pages/SireVentasPage")).default }), handle: { breadcrumb: [{ label: "Contabilidad", to: "/accounting" }, { label: "SIRE ventas" }] } },
  { path: "accounting/sire-compras", lazy: async () => ({ Component: (await import("./pages/SireComprasPage")).default }), handle: { breadcrumb: [{ label: "Contabilidad", to: "/accounting" }, { label: "SIRE compras" }] } },
  { path: "accounting/invoice-dispatch", lazy: async () => ({ Component: (await import("./pages/InvoiceDispatchPage")).default }), handle: { breadcrumb: [{ label: "Contabilidad", to: "/accounting" }, { label: "Facturas pendientes" }] } },
  { path: "accounting/pdt-company", lazy: async () => ({ Component: (await import("./pages/PdtCompanyPage")).default }), handle: { breadcrumb: [{ label: "Contabilidad", to: "/accounting" }, { label: "PDT Empresa" }] } },
];
