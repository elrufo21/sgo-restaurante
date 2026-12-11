import { CashFlowWebForm, CashFlowWebList } from "./pages/CashFlowWebPage";
export default [
  { path: "cash_flow_control", element: <CashFlowWebList />, handle: { breadcrumb: [{ label: "Control de Caja" }] } },
  { path: "cash_flow_control/create", element: <CashFlowWebForm />, handle: { breadcrumb: [{ label: "Control de Caja", to: "/cash_flow_control" }, { label: "Apertura de caja" }] } },
  { path: "cash_flow_control/view/:cajaId", element: <CashFlowWebForm />, handle: { breadcrumb: [{ label: "Control de Caja", to: "/cash_flow_control" }, { label: "Caja" }] } },
];
