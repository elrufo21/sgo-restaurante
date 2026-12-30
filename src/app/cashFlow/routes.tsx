import SmallCashPage from "@/app/sales/pages/SmallCashPage";
import { CashFlowWebForm, CashFlowWebList } from "./pages/CashFlowWebPage";
export default [
  { path: "petty-cash-movements", element: <SmallCashPage />, handle: { breadcrumb: [{ label: "Caja chica" }] } },
  { path: "cash_flow_control", element: <CashFlowWebList />, handle: { breadcrumb: [{ label: "Control de Caja" }] } },
  { path: "cash_flow_control/create", element: <CashFlowWebForm />, handle: { breadcrumb: [{ label: "Control de Caja", to: "/cash_flow_control" }, { label: "Apertura de caja" }] } },
  { path: "cash_flow_control/view/:cajaId", element: <CashFlowWebForm />, handle: { breadcrumb: [{ label: "Control de Caja", to: "/cash_flow_control" }, { label: "Caja" }] } },
];
