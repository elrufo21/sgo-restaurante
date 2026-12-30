import { useMemo, useState } from "react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { useQuery } from "@tanstack/react-query";
import { Download, Search } from "lucide-react";
import { HookFormInput } from "@/components/forms/HookFormInput";
import { TotalsSummary } from "@/components/common/TotalsSummary";
import { useAuthStore } from "@/app/auth/store/auth.store";
import { buildApiUrl } from "@/shared/config/api";
import { apiRequest } from "@/shared/helpers/apiRequest";
import { downloadBrowserFile } from "@/shared/helpers/downloadBrowserFile";

export type ProductRow = { id: number; descripcion: string; unidad: string; cantidad: number; importe: number };
type WaiterRow = Omit<ProductRow, "id"> & { mozo: string };
type Report = { inicio: string; fin: string; productos: ProductRow[]; mozos: WaiterRow[] };
type Filters = { inicio: string; fin: string; descripcion: string };
type Range = Pick<Filters, "inicio" | "fin">;
const money = (value: number) => Number(value || 0).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
};

async function getReport(range: Range): Promise<Report> {
  const params = new URLSearchParams(range);
  const value = await apiRequest<unknown>({ url: buildApiUrl(`/reporte-ventas/productos?${params}`) });
  if (!value || typeof value !== "object" || !("productos" in value) || !("mozos" in value)
    || !Array.isArray(value.productos) || !Array.isArray(value.mozos)) throw new Error("No se pudo cargar el resumen de ventas.");
  return value as Report;
}

export default function ProductSalesReportPage() {
  const [initialDate] = useState(today);
  const form = useForm<Filters>({ defaultValues: { inicio: initialDate, fin: initialDate, descripcion: "" } });
  const description = useWatch({ control: form.control, name: "descripcion" });
  const [range, setRange] = useState<Range>({ inicio: initialDate, fin: initialDate });
  const [tab, setTab] = useState<"listado" | "mozos">("listado");
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const companyId = useAuthStore((state) => state.user?.companyId);
  const report = useQuery({ queryKey: ["product-sales-report", companyId, range.inicio, range.fin], queryFn: () => getReport(range), enabled: Boolean(companyId) });
  const products = useMemo(() => (report.data?.productos ?? []).filter((row) => (row.descripcion ?? "").toLocaleLowerCase("es").includes(description.trim().toLocaleLowerCase("es"))), [report.data, description]);
  const total = products.reduce((sum, row) => sum + Number(row.importe || 0), 0);
  const groups = useMemo(() => {
    const result = new Map<string, WaiterRow[]>();
    for (const row of report.data?.mozos ?? []) {
      const name = row.mozo?.trim() || "Sin mozo";
      result.set(name, [...(result.get(name) ?? []), row]);
    }
    return Array.from(result.entries());
  }, [report.data]);

  const search = (values: Filters) => {
    if (!values.inicio || !values.fin || values.inicio < "1753-01-01" || values.fin >= "9999-12-31" || values.inicio > values.fin) {
      setError("Selecciona un rango de fechas válido."); return;
    }
    setError("");
    if (values.inicio === range.inicio && values.fin === range.fin) void report.refetch();
    else setRange({ inicio: values.inicio, fin: values.fin });
  };
  const exportPdf = async () => {
    setExporting(true);
    try {
      const [{ pdf }, { ProductSalesReportPdf }] = await Promise.all([import("@react-pdf/renderer"), import("../components/ProductSalesReportPdf")]);
      const blob = await pdf(<ProductSalesReportPdf rows={products} inicio={range.inicio} fin={range.fin} total={total} />).toBlob();
      await downloadBrowserFile(blob, `resumen-productos-${range.inicio}-${range.fin}.pdf`);
    } catch { setError("No se pudo generar el PDF del resumen."); }
    finally { setExporting(false); }
  };

  return <div className="flex flex-col gap-3 p-2 sm:p-4 lg:h-[calc(100dvh-var(--app-shell-header-h)-var(--app-shell-main-py)-var(--app-shell-main-py))] lg:min-h-0">
    <div className="flex flex-wrap items-center justify-between gap-2 bg-[#B23636] px-4 py-3 text-white shadow">
      <h1 className="text-sm font-semibold">Resumen de ventas por producto</h1>
      <button type="button" onClick={() => void exportPdf()} disabled={!report.data || report.isFetching || exporting} className="inline-flex items-center gap-2 rounded bg-white/15 px-3 py-1.5 text-sm hover:bg-white/25 disabled:opacity-50"><Download size={16} />{exporting ? "Generando..." : "Exportar PDF"}</button>
    </div>
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(search)} className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="min-w-48 flex-1"><HookFormInput<Filters> name="descripcion" label="Descripción" /></div>
        <div className="w-40"><HookFormInput<Filters> name="inicio" label="Fecha inicio" type="date" /></div>
        <div className="w-40"><HookFormInput<Filters> name="fin" label="Fecha fin" type="date" /></div>
        <button type="submit" disabled={report.isFetching} className="inline-flex h-9 items-center gap-2 rounded-md bg-[#B23636] px-4 text-sm font-medium text-white hover:bg-[#992c2c] disabled:opacity-50"><Search size={16} />Buscar</button>
      </form>
    </FormProvider>
    {(error || report.isError) && <p role="alert" className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">{error || "No se pudieron cargar los datos del resumen."}</p>}
    <div className="flex gap-1 border-b border-slate-200" role="tablist" aria-label="Vistas del resumen">
      {([["listado", "Listado"], ["mozos", "Mozos"]] as const).map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={`px-4 py-2 text-sm ${tab === key ? "border-b-2 border-red-600 font-medium text-red-700" : "text-slate-600"}`}>{label}</button>)}
    </div>
    <div className="flex min-h-0 flex-1 flex-col rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      {report.isFetching ? <p role="status" className="p-8 text-center text-sm text-slate-500">Cargando resumen...</p>
        : tab === "listado" ? <>
          <div className="min-h-0 flex-1 overflow-auto"><table className="w-full min-w-[32rem] text-sm"><thead className="sticky top-0 bg-slate-50 text-xs text-slate-600"><tr><th className="p-3 text-left">Descripción</th><th className="p-3 text-right">Cantidad</th><th className="p-3 text-left">UM</th><th className="p-3 text-right">Importe</th></tr></thead><tbody>{products.length ? products.map((row, index) => <tr key={`${row.id}-${row.unidad}-${index}`} className="border-t border-slate-100"><td className="p-3">{row.descripcion}</td><td className="p-3 text-right">{money(row.cantidad)}</td><td className="p-3">{row.unidad}</td><td className="p-3 text-right">{money(row.importe)}</td></tr>) : <tr><td colSpan={4} className="p-8 text-center text-slate-500">No hay productos para mostrar.</td></tr>}</tbody></table></div>
          <div className="mt-3 shrink-0 border-t border-slate-200 pt-3"><TotalsSummary items={[{ label: "Ítems", value: products.length }, { label: "Total", value: `S/ ${money(total)}`, valueClassName: "text-red-700" }]} /></div>
        </> : <div className="min-h-0 flex-1 overflow-auto">{groups.length ? groups.map(([name, rows]) => <details key={name} className="mb-2 rounded-lg border border-slate-200"><summary className="cursor-pointer bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700">{name}</summary><div className="overflow-x-auto"><table className="w-full min-w-[32rem] text-sm"><thead className="text-xs text-slate-500"><tr><th className="p-3 text-left">Descripción</th><th className="p-3 text-right">Cantidad</th><th className="p-3 text-left">UM</th><th className="p-3 text-right">Importe</th></tr></thead><tbody>{rows.map((row, index) => <tr key={index} className="border-t border-slate-100"><td className="p-3">{row.descripcion}</td><td className="p-3 text-right">{money(row.cantidad)}</td><td className="p-3">{row.unidad}</td><td className="p-3 text-right">{money(row.importe)}</td></tr>)}</tbody></table></div></details>) : <p className="p-8 text-center text-sm text-slate-500">No hay ventas por mozo para este periodo.</p>}</div>}
    </div>
  </div>;
}
