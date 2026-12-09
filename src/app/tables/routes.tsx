export default [
  {
    path: "sales/tables",
    lazy: async () => ({
      Component: (await import("./pages/TablesBoardPage")).default,
    }),
    handle: {
      breadcrumb: [
        { label: "Ventas", to: "/sales" },
        { label: "Mesas" },
      ],
    },
  },
];

