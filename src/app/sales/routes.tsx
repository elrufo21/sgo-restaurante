import SalesDashboard from "./pages/SalesDashboard";
import POSPage from "@/app/pos/pages/POSPage";
import SendNoteList from "@/app/sendNote/pages/sendNoteList";
import SendNoteCreate from "@/app/sendNote/pages/sendNoteCreate";
import SendNoteEdit from "@/app/sendNote/pages/sendNoteEdit";
import OrderNotesList from "@/app/orderNotes/pages/orderNotesList";
import PurchanseList from "@/app/purchases/pages/purchanseList";
import PurchanseCreate from "@/app/purchases/pages/purchanseCreate";
import PurchanseEdit from "@/app/purchases/pages/purchanseEdit";
import SmallCashPage from "./pages/SmallCashPage";
import KitchenOrdersPage from "./pages/KitchenOrdersPage";
import ServiceBillingPage from "./pages/ServiceBillingPage";
import ServiceBillingListPage from "./pages/ServiceBillingListPage";
import SireVentasRegistrosPage from "./pages/SireVentasRegistrosPage";

const loadPaymentPage = async () => ({
  Component: (await import("@/app/pos/pages/PaymentPage")).default,
});

export default [
  {
    path: "sales",
    element: <SalesDashboard />,
    handle: {
      breadcrumb: [{ label: "Ventas" }],
    },
  },

  // Ventas (listado, crear, editar)
  {
    path: "sales/purchases",
    element: <PurchanseList />,
    handle: {
      breadcrumb: [
        { label: "Ventas", to: "/sales" },
        { label: "Ventas" },
      ],
    },
  },
  {
    path: "sales/purchases/create",
    element: <PurchanseCreate />,
    handle: {
      breadcrumb: [
        { label: "Ventas", to: "/sales" },
        { label: "Ventas", to: "/sales/purchases" },
        { label: "Registrar venta" },
      ],
    },
  },
  {
    path: "sales/purchases/:id/edit",
    element: <PurchanseEdit />,
    handle: {
      breadcrumb: [
        { label: "Ventas", to: "/sales" },
        { label: "Ventas", to: "/sales/purchases" },
        { label: "Editar venta" },
      ],
    },
  },

  // Punto de venta
  {
    path: "sales/pos",
    element: <POSPage key="pos-sale" />,
    handle: {
      breadcrumb: [
        { label: "Ventas", to: "/sales" },
        { label: "Punto de venta" },
      ],
    },
  },
  {
    path: "sales/pos/payment",
    lazy: loadPaymentPage,
    handle: {
      breadcrumb: [
        { label: "Ventas", to: "/sales" },
        { label: "Punto de venta", to: "/sales/pos" },
        { label: "Pago" },
      ],
    },
  },

  // Nota de pedido
  {
    path: "sales/send_note",
    element: <SendNoteList />,
    handle: {
      breadcrumb: [
        { label: "Ventas", to: "/sales" },
        { label: "Nota de pedido" },
      ],
    },
  },
  {
    path: "sales/send_note/create",
    element: <SendNoteCreate />,
    handle: {
      breadcrumb: [
        { label: "Ventas", to: "/sales" },
        { label: "Nota de pedido", to: "/sales/send_note" },
        { label: "Crear" },
      ],
    },
  },
  {
    path: "sales/send_note/:id/edit",
    element: <SendNoteEdit />,
    handle: {
      breadcrumb: [
        { label: "Ventas", to: "/sales" },
        { label: "Nota de pedido", to: "/sales/send_note" },
        { label: "Editar" },
      ],
    },
  },

  // Nota pedidos
  {
    path: "sales/order_notes",
    element: <OrderNotesList />,
    handle: {
      breadcrumb: [
        { label: "Ventas", to: "/sales" },
        { label: "Nota pedidos" },
      ],
    },
  },
  {
    path: "sales/pos/payment/:notaId",
    lazy: loadPaymentPage,
    handle: {
      breadcrumb: [
        { label: "Ventas", to: "/sales" },
        { label: "Punto de venta", to: "/sales/pos" },
        { label: "Pago" },
      ],
    },
  },
  {
    path: "sales/pos/table-payment/:notaId",
    lazy: async () => ({
      Component: (await import("@/app/pos/pages/TablePaymentPage")).default,
    }),
    handle: {
      breadcrumb: [
        { label: "Ventas", to: "/sales" },
        { label: "Punto de venta", to: "/sales/pos" },
        { label: "Cobro de mesa" },
      ],
    },
  },
  {
    path: "sales/order_notes/:notaId/view",
    element: <POSPage key="pos-note-view" />,
    handle: {
      breadcrumb: [
        { label: "Ventas", to: "/sales" },
        { label: "Nota pedidos", to: "/sales/order_notes" },
        { label: "Ver" },
      ],
    },
  },
  {
    path: "sales/order_notes/:notaId/edit",
    lazy: loadPaymentPage,
    handle: {
      breadcrumb: [
        { label: "Ventas", to: "/sales" },
        { label: "Nota pedidos", to: "/sales/order_notes" },
        { label: "Editar" },
      ],
    },
  },

  // Caja chica
  {
    path: "sales/small_cash",
    element: <SmallCashPage />,
    handle: {
      breadcrumb: [
        { label: "Ventas", to: "/sales" },
        { label: "Caja chica" },
      ],
    },
  },
  {
    path: "sales/service-billing",
    element: <ServiceBillingPage />,
    handle: {
      breadcrumb: [
        { label: "Ventas", to: "/sales" },
        { label: "Facturar servicio" },
      ],
    },
  },
  {
    path: "sales/service-billing/list",
    element: <ServiceBillingListPage />,
    handle: {
      breadcrumb: [
        { label: "Ventas", to: "/sales" },
        { label: "Facturar servicio", to: "/sales/service-billing" },
        { label: "Listado" },
      ],
    },
  },
  {
    path: "sales/sire/ventas",
    element: <SireVentasRegistrosPage />,
    handle: {
      breadcrumb: [
        { label: "Ventas", to: "/sales" },
        { label: "SIRE ventas" },
      ],
    },
  },
  {
    path: "sales/kitchen",
    element: <KitchenOrdersPage />,
    handle: {
      breadcrumb: [
        { label: "Ventas", to: "/sales" },
        { label: "Cocina" },
      ],
    },
  },
];
