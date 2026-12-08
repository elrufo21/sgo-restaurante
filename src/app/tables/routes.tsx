import TablesBoardPage from "./pages/TablesBoardPage";

export default [
  {
    path: "sales/tables",
    element: <TablesBoardPage />,
    handle: {
      breadcrumb: [
        { label: "Ventas", to: "/sales" },
        { label: "Mesas" },
      ],
    },
  },
];

