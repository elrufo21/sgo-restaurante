import POSPage from "./pages/POSPage";

const loadPaymentPage = async () => ({
  Component: (await import("./pages/PaymentPage")).default,
});

export default [
  {
    path: "pos",
    element: <POSPage key="pos-sale" />,
    handle: {
      breadcrumb: [{ label: "POS" }],
    },
  },
  {
    path: "pos/payment",
    lazy: loadPaymentPage,
    handle: {
      breadcrumb: [
        { label: "POS", to: "/pos" },
        { label: "Pago" },
      ],
    },
  },
  {
    path: "pos/payment/:notaId",
    lazy: loadPaymentPage,
    handle: {
      breadcrumb: [
        { label: "POS", to: "/pos" },
        { label: "Pago" },
      ],
    },
  },
];
