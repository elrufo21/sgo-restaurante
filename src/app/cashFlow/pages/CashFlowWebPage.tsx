import { printWithAgent } from "@/shared/helpers/printWithAgent";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { HookFormInput } from "@/components/forms/HookFormInput";
import { HookFormSelect } from "@/components/forms/HookFormSelect";
import { HookFormAutocomplete } from "@/components/forms/HookFormAutocomplete";
import { TotalsSummary } from "@/components/common/TotalsSummary";
import { useNavigate, useParams } from "react-router";
import { ArrowLeft, Lock, Mail, Plus, Printer, Save, Trash2, Unlock } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import DataTable from "@/components/DataTable";
import { buildApiUrl } from "@/shared/config/api";
import { apiRequest } from "@/shared/helpers/apiRequest";
import { getLocalDateISO } from "@/shared/helpers/localDate";
import { formatDateTime } from "@/shared/helpers/formatDate";
import { toast } from "@/shared/ui/toast";
import { useAuthStore } from "@/app/auth/store/auth.store";
import { useDialogStore } from "@/app/store/dialog.store";
import type { CashDesktopReport } from "@/app/cashFlow/components/CashDesktopReportPdf";
const money = (value: unknown) => Number(value || 0).toFixed(2);
const dateTime = (value: string) => {
  if (!value) return "-";
  return formatDateTime(value) || "-";
};

type Caja = { id: number; fechaApertura: string; fechaCierre: string; montoInicial: number; encargado: string; usuario: string; estado: string; usuarioId: number; ingresos: number; tarjeta: number; salidas: number; efectivoEsperado: number; observacion: string; monedasCsv: string; efectivoContado: number | ""; esperadoCierre: number | ""; diferencia: number | "" | null };
type Movement = { id: number; fecha: string; notaId: number; movimiento: string; concepto: string; monto: number };
type ProductSummary = { codigo: string; descripcion: string; unidad: string; cantidad: number; importe: number };
type DesktopMovement = Movement & { moneda: string; efectivo: number; vuelto: number; entrega: string };
type WaiterSummary = { mozo: string; descripcion: string; unidad: string; cantidad: number; importe: number };
type Detail = { caja: Caja; movimientos: Movement[]; productos: ProductSummary[]; movimientosEscritorio: DesktopMovement[]; productosEscritorio: ProductSummary[]; mozos: WaiterSummary[]; movilidad: number; usuarioActualId: number };

class CashRequestError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) { super(message); this.status = status; }
}

async function request<T>(path: string, method: "GET" | "POST" | "PUT" | "DELETE" = "GET", data?: unknown): Promise<T> {
  const result = await apiRequest<unknown>({ url: buildApiUrl(`/caja-web${path}`), method, data });
  if (!result || (typeof result === "object" && "isAxiosError" in result)) {
    const error = result as { response?: { status?: number; data?: { mensaje?: string } } } | undefined;
    throw new CashRequestError(error?.response?.data?.mensaje || "No se pudo conectar con caja. Verifica su estado antes de reintentar.", error?.response?.status);
  }
  return result as T;
}

function CashList() {
  const navigate = useNavigate();
  const today = getLocalDateISO();
  const [inicio, setInicio] = useState(`${today.slice(0, 7)}-01`);
  const [fin, setFin] = useState(today);
  const [rows, setRows] = useState<Caja[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    if (!inicio || !fin || inicio > fin) { toast.error("Revisa las fechas de consulta."); return; }
    setLoading(true); setError("");
    try { setRows(await request<Caja[]>(`?inicio=${inicio}&fin=${fin}`)); }
    catch (e) { setRows([]); setError(e instanceof Error ? e.message : "No se pudieron cargar las cajas."); }
    finally { setLoading(false); }
  }, [inicio, fin]);
  useEffect(() => { void load(); }, []);
  const columns = useMemo<ColumnDef<Caja, unknown>[]>(() => [
    { id:"ver", header:"Ver", cell:({row}) => <button type="button" className="text-blue-600 hover:underline" onClick={() => navigate(`/cash_flow_control/view/${row.original.id}`)}>Ver</button> },
    { accessorKey:"fechaApertura", header:"Fecha apertura", cell:({row}) => dateTime(row.original.fechaApertura) },
    { accessorKey:"fechaCierre", header:"Fecha cierre", cell:({row}) => dateTime(row.original.fechaCierre) },
    { accessorKey:"montoInicial", header:"Monto inic.", cell:({row}) => money(row.original.montoInicial) },
    { accessorKey:"ingresos", header:"Ingresos", cell:({row}) => money(row.original.ingresos) },
    { accessorKey:"salidas", header:"Salidas", cell:({row}) => money(row.original.salidas) },
    { accessorKey:"encargado", header:"Encargado" },
    { accessorKey:"estado", header:"Estado", cell:({row}) => <span className={`rounded border px-2 py-1 text-xs ${row.original.estado === "ACTIVO" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-slate-50 text-slate-600"}`}>{row.original.estado === "ACTIVO" ? "ABIERTA" : row.original.estado}</span> },
  ], [navigate]);
  return <div className="space-y-3 p-2 sm:p-4">
    <div className="flex items-center justify-between gap-3 border-b border-slate-200"><div className="flex gap-1"><span className="border-b-2 border-[#B23636] px-4 py-2 text-sm font-semibold text-[#96312a]">Listado</span><button type="button" onClick={()=>navigate("/cash_flow_control/create")} className="border-b-2 border-transparent px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-700">Nueva caja</button></div></div>
    <DataTable columns={columns} data={rows} isLoading={loading} emptyMessage={error || "No hay cajas registradas"} searchPlaceholder="Buscar caja, encargado o estado..." initialPageSize={50}
      renderFilters={<div className="flex flex-wrap items-end gap-2"><label className="text-xs text-slate-600">Fecha inicio<input type="date" value={inicio} onChange={e=>setInicio(e.target.value)} className="block h-10 rounded-md border border-slate-300 bg-white px-2" /></label><label className="text-xs text-slate-600">Fecha fin<input type="date" value={fin} onChange={e=>setFin(e.target.value)} className="block h-10 rounded-md border border-slate-300 bg-white px-2" /></label><button type="button" onClick={()=>void load()} className="h-10 rounded-md bg-slate-800 px-4 text-sm text-white">Buscar</button></div>}
      toolbarAction={<button type="button" onClick={()=>navigate("/cash_flow_control/create")} className="inline-flex h-10 items-center gap-2 rounded-md bg-emerald-700 px-4 text-sm font-semibold text-white"><Plus size={16}/> Aperturar caja</button>} />
  </div>;
}

type CashFields = { apertura: string; cierre: string; encargado: string; encargadoId: string; usuario: string; inicial: string; estado: "ACTIVO" | "CERRADA" };
type Responsible = { id: number; alias: string; nombre: string };
const initialFields: CashFields = { apertura: "", cierre: "", encargado: "", encargadoId: "", usuario: "", inicial: "", estado: "ACTIVO" };

function CashForm() {
  const { cajaId } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const openDialog = useDialogStore((state) => state.openDialog);
  const isNew = !cajaId;
  const form = useForm<CashFields>({ defaultValues: initialFields });
  const { reset, setValue, getValues } = form;
  const [detail, setDetail] = useState<Detail | null>(null);
  const [responsibles, setResponsibles] = useState<Responsible[]>([]);
  const [responsiblesError, setResponsiblesError] = useState("");
  const [loadingResponsibles, setLoadingResponsibles] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const [isEditing, setIsEditing] = useState(isNew);
  const [formTab, setFormTab] = useState<"productos" | "mozos" | "movimientos">("productos");
  const [reportBusy, setReportBusy] = useState(false);
  const savingRef = useRef(false);

  const load = useCallback(async () => {
    if (!cajaId) return null;
    setLoading(true); setFailure("");
    try {
      const data = await request<Detail>(`/${encodeURIComponent(cajaId)}`);
      setDetail(data);
      reset({ apertura: dateTime(data.caja.fechaApertura), cierre: data.caja.fechaCierre ? dateTime(data.caja.fechaCierre) : "", encargado: data.caja.encargado, encargadoId: String(data.caja.usuarioId), usuario: data.caja.usuario, inicial: String(data.caja.montoInicial ?? 0), estado: data.caja.estado.toUpperCase().startsWith("CERR") ? "CERRADA" : "ACTIVO" });
      return data;
    } catch (error) { setFailure(error instanceof Error ? error.message : "No se pudo cargar la caja."); return null; }
    finally { setLoading(false); }
  }, [cajaId, reset]);
  useEffect(() => {
    setIsEditing(isNew); setFormTab("productos"); setDetail(null);
    if (isNew) reset({ ...initialFields, encargado: user?.displayName || user?.username || "", usuario: "" });
    else void load();
  }, [isNew, load, reset, user?.displayName, user?.username]);

  useEffect(() => {
    if (!isNew) return;
    let active = true;
    setLoadingResponsibles(true); setResponsiblesError("");
    void request<Responsible[]>("/encargados").then((rows) => {
      if (!active) return;
      if (!Array.isArray(rows)) throw new Error("No se pudo cargar la lista de encargados.");
      setResponsibles(rows);
      const current = rows.find((row) => Number(row.id) === Number(user?.id));
      if (current && !getValues("encargadoId")) {
        setValue("encargadoId", String(current.id)); setValue("usuario", current.nombre);
      }
    }).catch((error) => { if (active) setResponsiblesError(error instanceof Error ? error.message : "No se pudo cargar la lista de encargados."); })
      .finally(() => { if (active) setLoadingResponsibles(false); });
    return () => { active = false; };
  }, [isNew, user?.id, getValues, setValue]);
  const responsibleOptions = useMemo(() => responsibles.map((person) => ({ value: String(person.id), label: person.nombre, alias: person.alias })), [responsibles]);
  const caja = detail?.caja;
  const isClosed = Boolean(caja?.estado.toUpperCase().startsWith("CERR"));
  const isOwner = Boolean(caja && Number(caja.usuarioId) === Number(detail?.usuarioActualId));
  const editable = isNew || Boolean(caja && isEditing && (isOwner || !isClosed));
  const productSubtotal = (detail?.productosEscritorio ?? []).reduce((sum, product) => sum + Number(product.importe || 0), 0);
  const reportFromDetail = (data: Detail): CashDesktopReport | null => {
    const current = data.caja;
    if (!current.estado.toUpperCase().startsWith("CERR") || !Array.isArray(data.movimientosEscritorio)) return null;
    const otherPayments = data.movimientosEscritorio.reduce((sum, movement) => {
      const type = movement.movimiento.trim().toUpperCase();
      return type !== "INGRESO" && type !== "SALIDA" ? sum + Number(movement.monto || 0) : sum;
    }, 0);
    return { id: Number(current.id), encargado: current.encargado, usuario: current.usuario, apertura: dateTime(current.fechaApertura), cierre: current.fechaCierre ? dateTime(current.fechaCierre) : "", empresa: user?.companyCommercialName || user?.companyName, direccion: user?.companySunatAddress, telefono: user?.companyPhone, inicial: Number(current.montoInicial || 0), ingresos: Number(current.ingresos || 0), tarjeta: otherPayments, salidas: Number(current.salidas || 0), movilidad: Number(data.movilidad || 0), movimientos: data.movimientosEscritorio, productos: data.productosEscritorio ?? [] };
  };
  const report = !isEditing && detail ? reportFromDetail(detail) : null;

  const beginEditing = async () => {
    if (!caja || (!isOwner && isClosed) || loading || uncertain || isEditing) return;
    if (isClosed) {
      try { const active = await request<{ existe: boolean }>("/activa/existe"); if (active.existe) { toast.error("Hay una caja aperturada. Ciérrala antes de modificar una caja cerrada."); return; } }
      catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo verificar la caja activa."); return; }
    }
    setIsEditing(true);
  };
  const save = async (values: CashFields) => {
    if (savingRef.current || loading || uncertain || !editable) return;
    if (!isNew && !isOwner && values.estado !== "CERRADA") { toast.error("Selecciona el estado CERRADA para cerrar la caja."); return; }
    const amount = Number(values.inicial);
    if (!values.inicial.trim() || !Number.isFinite(amount) || amount < 0) { toast.error("Ingresa un monto inicial válido."); return; }
    savingRef.current = true; setLoading(true);
    try {
      if (isNew) {
        const responsibleId = Number(values.encargadoId);
        if (!responsibleId || !responsibles.some((person) => person.id === responsibleId)) { toast.error("Selecciona un encargado válido."); return; }
        await request("/abrir-encargado", "POST", { montoInicial: amount, usuarioId: responsibleId });
        toast.success(responsibleId === Number(user?.id) ? "Caja abierta correctamente." : "Caja abierta para el encargado seleccionado."); navigate("/cash_flow_control"); return;
      }
      await request(`/${encodeURIComponent(cajaId!)}/sin-arqueo`, "PUT", { montoInicial: amount, estado: values.estado });
      const justClosed = values.estado === "CERRADA" && !isClosed;
      toast.success(justClosed ? "Caja cerrada correctamente." : "Caja actualizada correctamente.");
      const shouldSend = values.estado === "CERRADA" && (justClosed || amount !== Number(caja?.montoInicial || 0));
      setIsEditing(false);
      const refreshed = await load();
      const updatedReport = refreshed ? reportFromDetail(refreshed) : null;
      if (justClosed && updatedReport) await printReportFor(updatedReport, true);
      else if (justClosed) toast.error("La caja quedó cerrada, pero no se pudo preparar el reporte. Actualiza la caja para imprimirlo.");
      if (shouldSend && updatedReport) await sendReportFor(updatedReport);
    } catch (error) {
      setUncertain(!(error instanceof CashRequestError && error.status && error.status >= 400 && error.status < 500));
      toast.error(error instanceof Error ? error.message : "No se pudo confirmar la operación. Revisa la caja antes de reintentar.");
    } finally { setLoading(false); savingRef.current = false; }
  };
  const deleteCash = () => {
    if (!cajaId || !editable || !isOwner || loading || uncertain) return;
    openDialog({ title: "Eliminar caja", content: <p>¿Deseas eliminar esta caja? Esta acción no se puede deshacer.</p>, confirmText: "Eliminar", cancelText: "Cancelar", onConfirm: async () => {
      try { await request(`/${cajaId}`, "DELETE"); toast.success("Caja eliminada correctamente."); navigate("/cash_flow_control", { replace: true }); return true; }
      catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo eliminar la caja."); return false; }
    }});
  };
  const createReport = async (current: CashDesktopReport) => {
    const [{ pdf }, { CashDesktopReportPdf }] = await Promise.all([import("@react-pdf/renderer"), import("@/app/cashFlow/components/CashDesktopReportPdf")]);
    return pdf(<CashDesktopReportPdf report={current} />).toBlob();
  };
  const printReportFor = async (current: CashDesktopReport, afterClose = false) => {
    setReportBusy(true);
    try {
      await printWithAgent(await createReport(current), "reporte");
      toast.success("Reporte enviado a la impresora.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "No se pudo enviar el reporte a la impresora.";
      toast.error(afterClose ? `La caja quedó cerrada. ${message} Revisa la impresora antes de reimprimir.` : message);
    } finally { setReportBusy(false); }
  };
  const sendReportFor = async (current: CashDesktopReport) => {
    setReportBusy(true);
    try {
      const blob = await createReport(current); const data = new FormData(); data.append("pdf", blob, `cierre-caja-${current.id}.pdf`);
      const response = await apiRequest<unknown>({ url: buildApiUrl(`/caja-web/${current.id}/enviar-reporte`), method: "POST", data });
      if (!response || typeof response !== "object" || !("ok" in response) || response.ok !== true) { const error = response as { response?: { data?: { mensaje?: string } } } | undefined; throw new Error(error?.response?.data?.mensaje || "No se pudo enviar el reporte."); }
      toast.success("Reporte enviado por correo.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo enviar el reporte."); }
    finally { setReportBusy(false); }
  };

  return <FormProvider {...form}>
    <form onSubmit={form.handleSubmit(save)} className="flex flex-col bg-gray-50 lg:h-[calc(100dvh-var(--app-shell-header-h)-var(--app-shell-main-py)-var(--app-shell-main-py))] lg:min-h-0 lg:overflow-hidden">
      <div className="sticky top-2 z-30 flex flex-wrap items-center justify-between gap-2 bg-[#B23636] px-2 py-2 text-white shadow-lg sm:px-4">
        <div className="flex items-center gap-2"><button type="button" onClick={() => navigate("/cash_flow_control")} aria-label="Volver" className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/30 bg-white/10 hover:bg-white/20"><ArrowLeft className="h-4 w-4" /></button><div><p className="text-sm font-semibold">Control de flujo de caja</p><p className="text-xs text-red-100">{isNew ? "Nueva caja" : `Caja ${cajaId}`}</p></div></div>
        <div className="flex gap-1 sm:gap-2"><button type="submit" disabled={!editable || loading || uncertain} className="inline-flex items-center gap-1.5 rounded bg-red-600 px-2 py-1 text-xs font-semibold hover:bg-red-700 disabled:opacity-50"><Save className="h-4 w-4" /> {loading ? "Guardando..." : "Guardar"}</button>
          {!isNew && <button type="button" onClick={() => void beginEditing()} disabled={loading || (!isOwner && isClosed) || !caja || isEditing || uncertain} title="Activar edición" aria-label="Activar edición" className="rounded p-1 text-red-100 hover:bg-red-700 disabled:opacity-50">{isEditing ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}</button>}
          <button type="button" onClick={() => { if (isNew) { const current = responsibles.find((person) => Number(person.id) === Number(user?.id)); reset({ ...initialFields, encargado: user?.displayName || user?.username || "", encargadoId: current ? String(current.id) : "", usuario: current?.nombre || "" }); } else navigate("/cash_flow_control/create"); }} title="Nueva caja" aria-label="Nueva caja" className="rounded p-1 text-red-100 hover:bg-red-700"><Plus className="h-4 w-4" /></button>
          {!isNew && <button type="button" onClick={deleteCash} disabled={!editable || !isOwner || loading || uncertain} title="Eliminar caja" aria-label="Eliminar caja" className="rounded p-1 text-red-100 hover:bg-red-700 disabled:opacity-50"><Trash2 className="h-4 w-4" /></button>}
          <button type="button" onClick={() => { if (report && !reportBusy) void printReportFor(report); }} disabled={!report || reportBusy} title="Imprimir reporte" aria-label="Imprimir reporte" className="rounded p-1 text-red-100 hover:bg-red-700 disabled:opacity-50"><Printer className="h-4 w-4" /></button>
          <button type="button" onClick={() => { if (report && !reportBusy) void sendReportFor(report); }} disabled={!report || reportBusy} title="Enviar reporte" aria-label="Enviar reporte" className="rounded p-1 text-red-100 hover:bg-red-700 disabled:opacity-50"><Mail className="h-4 w-4" /></button>
        </div>
      </div>
      <div className="p-2 sm:p-3 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:overflow-hidden">
        {failure && <p role="alert" className="mb-3 rounded bg-red-50 p-3 text-sm text-red-700">{failure}</p>}
        {uncertain && <div role="alert" className="mb-3 rounded bg-amber-50 p-3 text-sm text-amber-800">Revisa el estado de la caja antes de volver a intentar. <button type="button" className="underline" onClick={() => navigate("/cash_flow_control")}>Ir al listado</button></div>}
        {!isNew && !caja && loading && <p role="status" className="p-3 text-sm text-slate-600">Cargando caja...</p>}
        {detail && !Array.isArray(detail.productosEscritorio) && <p role="alert" className="mb-3 rounded bg-amber-50 p-3 text-sm text-amber-800">No se pudieron cargar los datos de las pestañas. Actualiza el servicio de caja.</p>}
        {(isNew || caja) && <div className="grid grid-cols-1 items-start gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(17rem,21rem)_minmax(0,1fr)] lg:items-stretch">
          <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:h-full lg:overflow-y-auto">
            <h2 className="mb-3 text-base font-bold text-slate-800">Caja {caja?.id ?? "nueva"}</h2>
            <div className="space-y-4"><HookFormInput<CashFields> name="apertura" label="Fecha inicio" readOnly />{isClosed && caja?.fechaCierre && <HookFormInput<CashFields> name="cierre" label="Fecha cierre" readOnly />}
              {isNew ? <HookFormAutocomplete<CashFields> name="encargadoId" label="Encargado" options={responsibleOptions} disabled={loading || loadingResponsibles} onOptionSelected={(option)=>setValue("usuario", option ? String(option.label ?? "") : "")} /> : <HookFormInput<CashFields> name="encargado" label="Encargado" readOnly />}
              {responsiblesError && isNew && <p role="alert" className="text-xs text-red-700">{responsiblesError}</p>}
              <HookFormInput<CashFields> name="inicial" label="Monto inicial S/" type="number" min="0" step="0.01" readOnly={!editable || loading || (!isNew && !isOwner)} /><HookFormSelect<CashFields> name="estado" label="Estado" options={[{value:"ACTIVO",label:"ACTIVO"},{value:"CERRADA",label:"CERRADA"}]} disabled={isNew || !editable || loading} /><HookFormInput<CashFields> name="usuario" label="Usuario" readOnly /></div>
            <div className="mt-4 space-y-2 border-t border-slate-200 pt-3 text-sm">
              {([
                ["Efectivo S/", Number(caja?.ingresos || 0), "bg-slate-50 text-slate-800"],
                ["Movilidad S/", Number(detail?.movilidad || 0), "bg-teal-700 text-white"],
                ["Tarjeta / Yape / Depósito S/", Number(caja?.tarjeta || 0), "bg-blue-50 text-blue-700"],
                ["Salidas S/", Number(caja?.salidas || 0), "bg-red-600 text-white"],
                ["Total S/", Number(caja?.efectivoEsperado || 0), "bg-slate-800 text-white"],
              ] as const).map(([label, value, style]) => <div key={label} className={`flex justify-between gap-2 rounded-md px-2 py-2 font-semibold ${style}`}><span>{label}</span><span>{money(value)}</span></div>)}
            </div>

          </aside>
          <div className="min-w-0 space-y-3 lg:flex lg:min-h-0 lg:flex-col"><div role="tablist" aria-label="Secciones de caja" className="flex gap-1 overflow-x-auto border-b border-slate-200">{([ ["productos","Producto"], ["mozos","Reporte Mozos"], ["movimientos","Movimiento"] ] as const).map(([key,label]) => <button key={key} type="button" role="tab" aria-selected={formTab===key} onClick={()=>setFormTab(key)} className={`whitespace-nowrap border-b-2 px-4 py-2 text-sm font-semibold ${formTab===key ? "border-[#B23636] text-[#96312a]" : "border-transparent text-slate-500 hover:text-slate-700"}`}>{label}</button>)}</div>
            {formTab === "productos" ? <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm lg:flex lg:min-h-0 lg:flex-1 lg:flex-col"><div className="overflow-auto lg:min-h-0 lg:flex-1"><table className="w-full min-w-[32rem] text-sm"><thead className="sticky top-0 z-10 bg-slate-50 text-xs text-slate-600"><tr>{["Código","Descripción","Unidad","Cantidad","Importe"].map(h=><th key={h} className={`p-3 ${["Cantidad","Importe"].includes(h)?"text-right":"text-left"}`}>{h}</th>)}</tr></thead><tbody>{detail?.productosEscritorio?.length ? detail.productosEscritorio.map((product,i)=><tr key={`${product.codigo}-${product.unidad}-${i}`} className="border-t border-slate-100"><td className="p-3">{product.codigo}</td><td className="p-3">{product.descripcion}</td><td className="p-3">{product.unidad}</td><td className="p-3 text-right">{money(product.cantidad)}</td><td className="p-3 text-right">{money(product.importe)}</td></tr>) : <tr><td colSpan={5} className="p-8 text-center text-slate-500">{isNew ? "Los productos aparecerán después de abrir la caja." : "Sin productos registrados."}</td></tr>}</tbody></table></div><div className="mt-3 shrink-0 border-t border-slate-200 pt-3"><TotalsSummary items={[
              { label: "Ítems", value: detail?.productosEscritorio?.length ?? 0 },
              { label: "Subtotal", value: `S/ ${money(productSubtotal)}` },
              { label: "Movilidad", value: `S/ ${money(detail?.movilidad)}` },
              { label: "Total", value: `S/ ${money(productSubtotal + Number(detail?.movilidad || 0))}`, valueClassName: "text-[#B23636]" },
            ]} /></div></div>
            : formTab === "mozos" ? <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm lg:min-h-0 lg:flex-1 lg:overflow-auto">{(detail?.mozos?.length ?? 0) > 0 ? Array.from(new Set((detail?.mozos ?? []).map(row=>row.mozo))).map(mozo=><details key={mozo} open className="mb-2 rounded-lg border border-slate-200"><summary className="cursor-pointer bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700">{mozo || "Sin mozo"}</summary><div className="overflow-x-auto"><table className="w-full min-w-[26rem] text-sm"><thead className="text-xs text-slate-500"><tr><th className="p-3 text-left">Descripción</th><th className="p-3 text-left">Unidad</th><th className="p-3 text-right">Cantidad</th><th className="p-3 text-right">Importe</th></tr></thead><tbody>{(detail?.mozos ?? []).filter(row=>row.mozo===mozo).map((row,i)=><tr key={`${row.descripcion}-${row.unidad}-${i}`} className="border-t border-slate-100"><td className="p-3">{row.descripcion}</td><td className="p-3">{row.unidad}</td><td className="p-3 text-right">{money(row.cantidad)}</td><td className="p-3 text-right">{money(row.importe)}</td></tr>)}</tbody></table></div></details>) : <p className="p-8 text-center text-sm text-slate-500">No hay ventas por mozo para esta caja.</p>}</div>
            : <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm lg:flex lg:min-h-0 lg:flex-1 lg:flex-col"><div className="overflow-auto lg:min-h-0 lg:flex-1"><table className="w-full min-w-[48rem] text-sm"><thead className="sticky top-0 z-10 bg-slate-50 text-xs text-slate-600"><tr>{["Fecha","N° nota","Movimiento","Concepto","Moneda","Efectivo","Monto","Vuelto","Entrega"].map(h=><th key={h} className={`p-3 ${["Efectivo","Monto","Vuelto"].includes(h)?"text-right":"text-left"}`}>{h}</th>)}</tr></thead><tbody>{detail?.movimientosEscritorio?.length ? detail.movimientosEscritorio.map(m=><tr key={m.id} className="border-t border-slate-100"><td className="whitespace-nowrap p-3">{dateTime(m.fecha)}</td><td className="p-3">{m.notaId}</td><td className="p-3">{m.movimiento}</td><td className="p-3">{m.concepto}</td><td className="p-3">{m.moneda}</td><td className="p-3 text-right">{money(m.efectivo)}</td><td className="p-3 text-right">{money(m.monto)}</td><td className="p-3 text-right">{money(m.vuelto)}</td><td className="p-3">{m.entrega}</td></tr>) : <tr><td colSpan={9} className="p-8 text-center text-slate-500">Sin movimientos registrados.</td></tr>}</tbody></table></div><p className="mt-3 shrink-0 text-xs text-slate-500">Ítems: {detail?.movimientosEscritorio?.length ?? 0}</p></div>}
          </div>
        </div>}
      </div>
    </form>
  </FormProvider>;
}
export function CashFlowWebList() { return <CashList/>; }
export function CashFlowWebForm() { return <CashForm/>; }

