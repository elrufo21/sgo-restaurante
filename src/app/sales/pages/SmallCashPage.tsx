import { useCallback, useEffect, useMemo, useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import axios from "axios";
import { Plus, RefreshCw, Save, Trash2 } from "lucide-react";
import { HookFormInput } from "@/components/forms/HookFormInput";
import { HookFormSelect } from "@/components/forms/HookFormSelect";
import { TotalsSummary } from "@/components/common/TotalsSummary";
import { apiRequest } from "@/shared/helpers/apiRequest";
import { buildApiUrl } from "@/shared/config/api";
import { toast } from "@/shared/ui/toast";
import { useDialogStore } from "@/app/store/dialog.store";

type Movement = { id: number; fecha: string; notaId: number; movimiento: string; concepto: string; moneda: string; efectivo: number; monto: number; vuelto: number };
type Product = { codigo: string; descripcion: string; unidad: string; cantidad: number; importe: number };
type Data = { caja: { id: number; inicial: number } | null; movimientos: Movement[]; productos: Product[] };
type Form = { movimiento: "SALIDA" | "INGRESO"; concepto: string; efectivo: string; cobrar: string };
const defaults: Form = { movimiento: "SALIDA", concepto: "", efectivo: "", cobrar: "" };
const money = (n: number) => Number(n || 0).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const errorMessage = (result: unknown, fallback: string) => axios.isAxiosError(result) ? String(result.response?.data?.mensaje || fallback) : fallback;

export default function SmallCashPage() {
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [tab, setTab] = useState<"SALIDA" | "INGRESO" | "OTROS" | "PRODUCTOS">("SALIDA");
  const [viewingId, setViewingId] = useState<number | null>(null);
  const viewing = viewingId !== null;
  const form = useForm<Form>({ defaultValues: defaults });
  const { watch, reset } = form;
  const movimiento = watch("movimiento");
  const efectivo = Number(watch("efectivo")) || 0;
  const cobrar = movimiento === "INGRESO" ? Number(watch("cobrar")) || 0 : 0;
  const openDialog = useDialogStore((s) => s.openDialog);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await apiRequest<Data, unknown, never>({ url: buildApiUrl("/caja-chica") });
      if (!result || axios.isAxiosError(result) || !("movimientos" in result)) { setData(null); toast.error(errorMessage(result, "No se pudo cargar la caja chica.")); return; }
      setData(result);
      setUncertain(false);
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const totals = useMemo(() => (data?.movimientos ?? []).reduce((acc, row) => {
    const tipo = row.movimiento.toUpperCase();
    if (tipo === "INGRESO" && row.concepto.trim().toUpperCase() !== "SENCILLO") acc.ingresos += Number(row.monto) || 0;
    else if (tipo === "SALIDA") acc.salidas += Number(row.monto) || 0;
    else if (tipo !== "INGRESO") acc.otros += Number(row.monto) || 0;
    return acc;
  }, { ingresos: 0, salidas: 0, otros: 0 }), [data]);
  const save = async (values: Form) => {
    if (!data?.caja || saving || uncertain) return;
    const cash = Number(values.efectivo);
    const amount = values.movimiento === "INGRESO" && Number(values.cobrar) > 0 ? Number(values.cobrar) : cash;
    if (!values.concepto.trim() || !Number.isFinite(cash) || cash <= 0 || !Number.isFinite(amount) || amount <= 0 || amount > cash || (values.cobrar !== "" && Number(values.cobrar) < 0)) { toast.error("Indica una descripción y montos válidos; el efectivo debe cubrir el total."); return; }
    setSaving(true);
    try {
      const result = await apiRequest<{ ok: boolean }, unknown, never>({ url: buildApiUrl("/caja-chica"), method: "POST", data: { cajaId: data.caja.id, movimiento: values.movimiento, concepto: values.concepto.trim().toUpperCase(), efectivo: cash, monto: amount } });
      if (!result || axios.isAxiosError(result) || result.ok !== true) { if (!axios.isAxiosError(result) || !result.response || result.response.status >= 500) setUncertain(true); toast.error(errorMessage(result, "No se pudo confirmar el movimiento. Actualiza la caja antes de reintentar.")); return; }
      toast.success("Movimiento registrado."); setTab(values.movimiento); reset(defaults); await load();
    } finally { setSaving(false); }
  };
  const remove = (row: Movement) => openDialog({ title: "Eliminar movimiento", content: <p>¿Deseas eliminar el movimiento «{row.concepto}» por S/ {money(row.monto)}?</p>, confirmText: "Eliminar", onConfirm: async () => {
    if (!data?.caja) return false;
    const result = await apiRequest<{ ok: boolean }, unknown, never>({ url: buildApiUrl(`/caja-chica/${row.id}?cajaId=${data.caja.id}`), method: "DELETE" });
    if (!result || axios.isAxiosError(result) || result.ok !== true) { toast.error(errorMessage(result, "No se pudo eliminar el movimiento.")); return false; }
    toast.success("Movimiento eliminado."); if (viewingId === row.id) { setViewingId(null); reset(defaults); } await load(); return true;
  }});
  const clearForm = () => { setViewingId(null); reset(defaults); };
  const viewMovement = (row: Movement) => {
    if (row.movimiento !== "INGRESO" && row.movimiento !== "SALIDA") return;
    reset({ movimiento: row.movimiento, concepto: row.concepto, efectivo: String(row.efectivo), cobrar: Number(row.vuelto) > 0 ? String(row.monto) : "" });
    setViewingId(row.id);
  };
  const visibleMovements = (data?.movimientos ?? []).filter((row) => {
    const type = row.movimiento.toUpperCase();
    return tab === "OTROS" ? type !== "INGRESO" && type !== "SALIDA" : type === tab;
  });
  const hasOtherMovements = (data?.movimientos ?? []).some((row) => !["INGRESO", "SALIDA"].includes(row.movimiento.toUpperCase()));
  const disabled = !data?.caja || saving || viewing;
  const summaries = [
    { label: "Monto inicial", value: `S/ ${money(Number(data?.caja?.inicial) || 0)}` },
    { label: "Ingresos", value: `S/ ${money(totals.ingresos)}`, valueClassName: "text-emerald-700" },
    { label: "Salidas", value: `S/ ${money(totals.salidas)}`, valueClassName: "text-red-600" },
    { label: "Total efectivo", value: `S/ ${money((Number(data?.caja?.inicial) || 0) + totals.ingresos - totals.salidas)}` },
  ];
  const tabs: Array<{ key: typeof tab; label: string }> = [
    { key: "SALIDA", label: "Salidas" }, { key: "INGRESO", label: "Ingresos" },
    ...(hasOtherMovements ? [{ key: "OTROS" as const, label: "Otros" }] : []),
    { key: "PRODUCTOS", label: "Productos" },
  ];

  return (
    <div className="space-y-4 p-3 sm:p-4">
      <div className="grid grid-cols-1 items-start gap-4 lg:h-[calc(100dvh-var(--app-shell-header-h)-var(--app-shell-main-py)-var(--app-shell-main-py)-2rem)] lg:min-h-[28rem] lg:grid-cols-[minmax(22rem,0.8fr)_minmax(0,1.6fr)] lg:items-stretch">
        <FormProvider {...form}>
          <form onSubmit={form.handleSubmit(save)} className="lg:min-h-0 lg:overflow-y-auto">
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:min-h-full">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-base font-bold text-slate-800">Movimiento de Caja Chica</h1>
                  <p className="text-sm text-slate-500">{viewing ? "Visualizando movimiento" : data?.caja ? `Caja activa: ${data.caja.id}` : loading ? "Consultando caja..." : "No tienes una caja activa."}</p>
                </div>
                <button type="button" onClick={() => void load()} disabled={loading || saving} className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                  <RefreshCw className="h-4 w-4" /> Actualizar
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <HookFormSelect<Form> name="movimiento" label="Movimiento" options={[{ value: "SALIDA", label: "SALIDA" }, { value: "INGRESO", label: "INGRESO" }]} disabled={disabled} />
                <HookFormInput<Form> name="efectivo" label="Efectivo S/" type="number" min="0.01" step="0.01" disabled={disabled} />
              </div>
              <div className="mt-3"><HookFormInput<Form> name="concepto" label="Descripción" maxLength={150} disabled={disabled} /></div>
              <div className="mt-3"><HookFormInput<Form> name="cobrar" label="Total a cobrar S/ (opcional)" type="number" min="0" step="0.01" disabled={disabled || movimiento !== "INGRESO"} /></div>
              <div className="mt-3 flex justify-between rounded-lg bg-slate-50 px-3 py-3 text-sm font-semibold text-slate-700"><span>Vuelto</span><span>S/ {money(cobrar > 0 ? efectivo - cobrar : 0)}</span></div>
              <div className="mt-4 flex justify-end gap-2">
                {viewing ? (
                  <button type="button" onClick={clearForm} disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#B23636] px-4 text-sm font-semibold text-white hover:bg-[#96312a] disabled:opacity-50"><Plus className="h-4 w-4" /> Nuevo</button>
                ) : (
                  <button type="submit" disabled={!data?.caja || saving || loading || uncertain} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#B23636] px-4 text-sm font-semibold text-white hover:bg-[#96312a] disabled:opacity-50"><Save className="h-4 w-4" /> {saving ? "Guardando..." : "Guardar"}</button>
                )}
              </div>
              {uncertain && <p className="mt-3 text-sm text-amber-700">Actualiza y revisa los movimientos antes de volver a guardar.</p>}
            </section>
          </form>
        </FormProvider>

        <div className="min-w-0 space-y-4 lg:flex lg:min-h-0 lg:flex-col">
          <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-slate-200" role="tablist" aria-label="Datos de caja chica">
            {tabs.map(({ key, label }) => <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={`border-b-2 px-4 py-2 text-sm font-semibold ${tab === key ? "border-[#B23636] text-[#96312a]" : "border-transparent text-slate-500"}`}>{label}</button>)}
          </div>
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
            <div className="max-h-[68vh] overflow-auto lg:min-h-0 lg:max-h-none lg:flex-1">
              <table className="w-full min-w-[54rem] text-left text-sm">
                <thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
                  <tr>{(tab === "PRODUCTOS" ? ["Código", "Producto", "Unidad", "Cantidad", "Importe"] : ["Fecha", "N° nota", "Detalle", "Efectivo", "Monto", "Vuelto", "Acciones"]).map((header) => <th key={header} className={`px-3 py-3 font-semibold ${["Efectivo", "Monto", "Vuelto", "Cantidad", "Importe", "Acciones"].includes(header) ? "text-right" : ""}`}>{header}</th>)}</tr>
                </thead>
                <tbody>
                  {loading ? <tr><td colSpan={7} className="px-3 py-8 text-center text-slate-500">Cargando registros...</td></tr> : tab === "PRODUCTOS" ? (
                    data?.productos.length ? data.productos.map((row, i) => <tr key={`${row.codigo}-${row.unidad}-${i}`} className="border-t border-slate-200"><td className="px-3 py-2">{row.codigo}</td><td className="px-3 py-2">{row.descripcion}</td><td className="px-3 py-2">{row.unidad}</td><td className="px-3 py-2 text-right">{row.cantidad}</td><td className="px-3 py-2 text-right font-semibold">{money(row.importe)}</td></tr>) : <tr><td colSpan={5} className="px-3 py-8 text-center text-slate-500">No hay productos para mostrar.</td></tr>
                  ) : visibleMovements.length ? visibleMovements.map((row) => (
                    <tr key={row.id} onClick={() => viewMovement(row)} className="cursor-pointer border-t border-slate-200 hover:bg-slate-50">
                      <td className="whitespace-nowrap px-3 py-2">{row.fecha ? new Date(row.fecha).toLocaleString("es-PE") : "-"}</td>
                      <td className="px-3 py-2">{row.notaId}</td><td className="px-3 py-2 text-xs">{row.concepto}</td>
                      <td className="px-3 py-2 text-right">{money(row.efectivo)}</td><td className="px-3 py-2 text-right font-semibold">{money(row.monto)}</td><td className="px-3 py-2 text-right">{money(row.vuelto)}</td>
                      <td className="px-3 py-2 text-right"><button type="button" onClick={(event) => { event.stopPropagation(); remove(row); }} disabled={Number(row.notaId) !== 0 || row.concepto.trim().toUpperCase() === "SENCILLO" || !["INGRESO", "SALIDA"].includes(row.movimiento.toUpperCase()) || saving} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400" title="Eliminar movimiento" aria-label="Eliminar movimiento"><Trash2 className="h-4 w-4" /></button></td>
                    </tr>
                  )) : <tr><td colSpan={7} className="px-3 py-8 text-center text-slate-500">No hay movimientos de caja chica.</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="shrink-0 border-t border-slate-200 p-3"><TotalsSummary items={summaries} /></div>
          </section>
        </div>
      </div>
    </div>
  );
}
