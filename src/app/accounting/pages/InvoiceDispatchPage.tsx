import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { FileSpreadsheet, RefreshCw, Send } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { Workbook } from "exceljs";
import DataTable from "@/components/DataTable";
import { BackArrowButton } from "@/components/common/BackArrowButton";
import { TotalsSummary } from "@/components/common/TotalsSummary";
import { useDialogStore } from "@/app/store/dialog.store";
import { apiRequest } from "@/shared/helpers/apiRequest";
import { buildApiUrl } from "@/shared/config/api";
import { downloadBrowserFile } from "@/shared/helpers/downloadBrowserFile";
import { toast } from "@/shared/ui/toast";

type Invoice = {
  docuId: number;
  notaId: number | null;
  serie: string;
  numero: string;
  fecha: string;
  total: number;
  estado: string;
  cliente: string;
  documentoCliente: string;
  codigoSunat: string;
  mensajeSunat: string;
};

const formatMoney = (value: number) => Number(value || 0).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const formatDate = (value: string) => {
  const match = String(value ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value || "—";
};

export default function InvoiceDispatchPage() {
  const [items, setItems] = useState<Invoice[]>([]);
  const [visibleItems, setVisibleItems] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const openDialog = useDialogStore((state) => state.openDialog);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const response = await apiRequest<unknown>({ url: buildApiUrl("/contabilidad/facturas-pendientes"), fallback: null });
      if (!Array.isArray(response)) {
        setItems([]);
        setLoadError(true);
        toast.error("No se pudieron cargar las facturas pendientes.");
        return;
      }
      setItems(response as Invoice[]);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const send = useCallback((item: Invoice) => {
    if (!item.notaId) return;
    const id = item.notaId;
    openDialog({
      title: "Enviar factura a SUNAT",
      content: <p>¿Enviar la factura {item.serie}-{item.numero}?</p>,
      confirmText: "Enviar",
      cancelText: "Cancelar",
      onConfirm: async () => {
        const result = await apiRequest<unknown>({ url: buildApiUrl(`/Nota/${id}/factura/enviar`), method: "POST", fallback: null });
        if (!result || typeof result !== "object" || "isAxiosError" in result) {
          toast.error("No se pudo confirmar el envío. Revisa el estado antes de reintentar.");
          await load();
          return false;
        }
        const response = result as Record<string, unknown>;
        toast.info(String(response.mensaje ?? "Consulta el estado de la factura antes de reintentar."));
        await load();
      },
    });
  }, [load, openDialog]);

  const columns = useMemo<ColumnDef<Invoice, unknown>[]>(() => [
    { id: "ver", header: "Ver", cell: ({ row }) => row.original.notaId ? <Link className="font-medium text-blue-600 hover:underline" to={`/sales/order_notes/${row.original.notaId}/view`}>Ver</Link> : <span className="text-slate-400">—</span> },
    { id: "comprobante", header: "Comprobante", accessorFn: (row) => `${row.serie}-${row.numero}` },
    { accessorKey: "fecha", header: "Fecha", cell: ({ row }) => formatDate(row.original.fecha) },
    { accessorKey: "cliente", header: "Cliente", cell: ({ row }) => row.original.cliente || "—" },
    { accessorKey: "documentoCliente", header: "RUC/DNI", cell: ({ row }) => row.original.documentoCliente || "—" },
    { accessorKey: "total", header: "Total", cell: ({ row }) => formatMoney(row.original.total), meta: { align: "right" } },
    { accessorKey: "estado", header: "Estado SUNAT", cell: ({ row }) => {
      const status = String(row.original.estado ?? "").toUpperCase();
      const color = status.includes("RECHAZ") ? "border-red-200 bg-red-50 text-red-700" : "border-amber-200 bg-amber-50 text-amber-700";
      return <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${color}`}>{status || "—"}</span>;
    } },
    { accessorKey: "codigoSunat", header: "Código", cell: ({ row }) => row.original.codigoSunat || "—" },
    { accessorKey: "mensajeSunat", header: "Mensaje", cell: ({ row }) => <span className="block min-w-40 max-w-72 whitespace-normal">{row.original.mensajeSunat || "—"}</span> },
    { id: "acciones", header: "Acciones", cell: ({ row }) => <button type="button" onClick={() => send(row.original)} disabled={!row.original.notaId || row.original.estado?.toUpperCase() === "POR VERIFICAR"} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"><Send className="h-3.5 w-3.5" />Enviar</button> },
  ], [send]);

  const total = useMemo(() => visibleItems.reduce((sum, item) => sum + (Number(item.total) || 0), 0), [visibleItems]);
  const exportExcel = async () => {
    if (!visibleItems.length) return;
    try {
      const workbook = new Workbook();
      const sheet = workbook.addWorksheet("Facturas pendientes", { views: [{ state: "frozen", ySplit: 1 }] });
      sheet.columns = [
        { header: "Comprobante", key: "comprobante", width: 22 }, { header: "Fecha", key: "fecha", width: 16 },
        { header: "Cliente", key: "cliente", width: 40 }, { header: "RUC/DNI", key: "documentoCliente", width: 18 },
        { header: "Total", key: "total", width: 15 }, { header: "Estado SUNAT", key: "estado", width: 20 },
        { header: "Código", key: "codigoSunat", width: 15 }, { header: "Mensaje", key: "mensajeSunat", width: 50 },
      ];
      sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
      sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFB23636" } };
      sheet.getColumn("total").numFmt = "#,##0.00";
      visibleItems.forEach((item) => sheet.addRow({ ...item, comprobante: `${item.serie}-${item.numero}`, fecha: formatDate(item.fecha) }));
      const buffer = await workbook.xlsx.writeBuffer();
      if (await downloadBrowserFile(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "facturas-pendientes.xlsx")) toast.success("Excel generado correctamente.");
    } catch {
      toast.error("No se pudo exportar el Excel.");
    }
  };

  return (
    <div className="space-y-4 p-3 sm:p-4">
      {loadError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">No se pudieron consultar las facturas pendientes.</p>}
      <DataTable
        data={items}
        columns={columns}
        isLoading={loading}
        searchPlaceholder="Buscar comprobante, cliente o estado..."
        filterKeys={["serie", "numero", "fecha", "cliente", "documentoCliente", "estado", "codigoSunat", "mensajeSunat"]}
        onFilteredDataChange={setVisibleItems}
        toolbarLeading={<BackArrowButton fallbackTo="/accounting" className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 transition-colors hover:bg-slate-100" />}
        toolbarAction={<div className="flex items-center gap-2">
          <button type="button" onClick={() => void load()} disabled={loading} title="Actualizar" aria-label="Actualizar" className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-slate-800 text-white transition-colors hover:bg-slate-700 disabled:opacity-50"><RefreshCw className="h-4 w-4" /></button>
          <button type="button" onClick={() => void exportExcel()} disabled={loading || !visibleItems.length} title="Exportar a Excel" aria-label="Exportar a Excel" className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600 text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"><FileSpreadsheet className="h-4 w-4" /></button>
        </div>}
        emptyMessage={loadError ? "No se pudieron consultar los pendientes." : "No hay facturas pendientes de envío a SUNAT."}
        initialPageSize={50}
        tableMaxHeight="68vh"
        footerContent={<TotalsSummary items={[{ label: "Facturas", value: loadError ? "—" : visibleItems.length }, { label: "Total S/", value: loadError ? "—" : formatMoney(total) }]} />}
      />
    </div>
  );
}
