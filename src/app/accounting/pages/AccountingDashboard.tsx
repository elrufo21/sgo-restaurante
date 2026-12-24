import { ArrowRight, FileSpreadsheet, ReceiptText, Send, ShoppingBasket } from "lucide-react";
import { Link } from "react-router";
import { usePermissionStore } from "@/shared/security/permissionStore";

export default function AccountingDashboard() {
  const permissions = usePermissionStore((state) => state.permissions);
  const items = [
    { title: "Resumen de boletas", desc: "Envía y consulta resúmenes de boletas.", to: "/accounting/boletas_summary", permission: "VENTAS.RESUMEN_BOLETAS", icon: <ReceiptText className="h-10 w-10 text-violet-600" /> },
    { title: "Notas de crédito", desc: "Consulta las notas de crédito y sus detalles.", to: "/accounting/credit-notes", permission: "CONFIGURACION.FACTURACION", icon: <ReceiptText className="h-10 w-10 text-blue-600" /> },
    { title: "Envío de facturas pendientes", desc: "Consulta las facturas pendientes y envíalas a SUNAT.", to: "/accounting/invoice-dispatch", permission: "CONFIGURACION.FACTURACION", icon: <Send className="h-10 w-10 text-blue-600" /> },
    { title: "PDT Empresa", desc: "Consulta datos de ventas y compras para reportes PDT.", to: "/accounting/pdt-company", permission: "CONFIGURACION.FACTURACION", icon: <FileSpreadsheet className="h-10 w-10 text-emerald-600" /> },
    { title: "SIRE ventas", desc: "Consulta registros RVIE, compara ventas y valida comprobantes en SUNAT.", to: "/accounting/sire-ventas", permission: "CONFIGURACION.FACTURACION", icon: <FileSpreadsheet className="h-10 w-10 text-[#B23636]" /> },
    { title: "SIRE compras", desc: "Consulta la propuesta RCE de compras por periodo tributario.", to: "/accounting/sire-compras", permission: "CONFIGURACION.FACTURACION", icon: <ShoppingBasket className="h-10 w-10 text-[#B23636]" /> },
  ].filter((item) => permissions.includes(item.permission));

  return (
    <div className="space-y-4 px-2 py-2 sm:px-1">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
        {items.map((item) => (
          <Link key={item.to} to={item.to} className="group rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#B23636]/35 hover:shadow-md sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <div className="shrink-0 rounded-xl bg-slate-50 p-2.5">{item.icon}</div>
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-slate-900 sm:text-lg">{item.title}</h2>
                  <p className="mt-1 text-sm text-slate-600">{item.desc}</p>
                </div>
              </div>
              <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#B23636]" />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
