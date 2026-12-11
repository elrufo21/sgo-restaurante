import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { ArrowLeft, Plus, Save } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import DataTable from "@/components/DataTable";
import { buildApiUrl } from "@/shared/config/api";
import { apiRequest } from "@/shared/helpers/apiRequest";
import { getLocalDateISO } from "@/shared/helpers/localDate";
import { toast } from "@/shared/ui/toast";
import { useAuthStore } from "@/app/auth/store/auth.store";
import { useDialogStore } from "@/app/store/dialog.store";

const denominations = [200, 100, 50, 20, 10, 5, 2, 1, 0.5, 0.2, 0.1];
const money = (value: unknown) => Number(value || 0).toFixed(2);
const dateTime = (value: string) => {
  if (!value) return "-";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString("es-PE");
};

type Caja = { id: number; fechaApertura: string; fechaCierre: string; montoInicial: number; encargado: string; estado: string; usuarioId: number; ingresos: number; tarjeta: number; salidas: number; efectivoEsperado: number; observacion: string; monedasCsv: string; efectivoContado: number | ""; esperadoCierre: number | ""; diferencia: number | "" | null };
type Movement = { id: number; fecha: string; movimiento: string; concepto: string; monto: number };
type ProductSummary = { descripcion: string; unidad: string; cantidad: number; importe: number };
type Detail = { caja: Caja; movimientos: Movement[]; productos: ProductSummary[]; usuarioActualId: number };

class CashRequestError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) { super(message); this.status = status; }
}

async function request<T>(path: string, method: "GET" | "POST" = "GET", data?: unknown): Promise<T> {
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
    { accessorKey:"diferencia", header:"Diferencia", cell:({row}) => row.original.diferencia == null || row.original.diferencia === "" ? "-" : money(row.original.diferencia) },
    { accessorKey:"encargado", header:"Encargado" },
    { accessorKey:"estado", header:"Estado", cell:({row}) => <span className={`rounded border px-2 py-1 text-xs ${row.original.estado === "ACTIVO" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-slate-50 text-slate-600"}`}>{row.original.estado === "ACTIVO" ? "ABIERTA" : row.original.estado}</span> },
  ], [navigate]);
  return <div className="p-2 sm:p-4">
    <DataTable columns={columns} data={rows} isLoading={loading} emptyMessage={error || "No hay cajas registradas"} searchPlaceholder="Buscar caja, encargado o estado..." initialPageSize={50}
      renderFilters={<div className="flex flex-wrap items-end gap-2"><label className="text-xs text-slate-600">Fecha inicio<input type="date" value={inicio} onChange={e=>setInicio(e.target.value)} className="block h-10 rounded-md border border-slate-300 bg-white px-2" /></label><label className="text-xs text-slate-600">Fecha fin<input type="date" value={fin} onChange={e=>setFin(e.target.value)} className="block h-10 rounded-md border border-slate-300 bg-white px-2" /></label><button type="button" onClick={()=>void load()} className="h-10 rounded-md bg-slate-800 px-4 text-sm text-white">Buscar</button></div>}
      toolbarAction={<button type="button" onClick={()=>navigate("/cash_flow_control/create")} className="inline-flex h-10 items-center gap-2 rounded-md bg-emerald-700 px-4 text-sm font-semibold text-white"><Plus size={16}/> Aperturar caja</button>} />
  </div>;
}

function CashForm() {
  const { cajaId } = useParams(); const navigate=useNavigate();
  const user=useAuthStore(s=>s.user); const openDialog=useDialogStore(s=>s.openDialog);
  const isNew=!cajaId;
  const [detail,setDetail]=useState<Detail | null>(null); const [loading,setLoading]=useState(false);
  const [initial,setInitial]=useState("0"); const [counts,setCounts]=useState<string[]>(denominations.map(()=>""));
  const [observation,setObservation]=useState(""); const [tipo,setTipo]=useState<"INGRESO"|"SALIDA">("SALIDA");
  const [concept,setConcept]=useState(""); const [amount,setAmount]=useState(""); const [tab,setTab]=useState<"INGRESO"|"SALIDA">("INGRESO");
  const [failure,setFailure]=useState(""); const [uncertain,setUncertain]=useState(false);
  const [formTab,setFormTab]=useState<"caja" | "productos">("caja");
  const load=useCallback(async()=>{
    if (!cajaId) return; setLoading(true); setFailure("");
    try { const data=await request<Detail>(`/${encodeURIComponent(cajaId)}`); setDetail(data); setObservation(data.caja.observacion || ""); const values=String(data.caja.monedasCsv || "").split("|"); setCounts(denominations.map((_,i)=>values[i] && values[i]!=="0" ? values[i] : "")); }
    catch(e) { setFailure(e instanceof Error ? e.message : "No se pudo cargar la caja."); }
    finally { setLoading(false); }
  },[cajaId]);
  useEffect(()=>{ void load(); },[load]);
  const caja=detail?.caja; const editable=Boolean(caja && caja.estado==="ACTIVO" && Number(caja.usuarioId)===Number(detail?.usuarioActualId));
  const counted=counts.reduce((sum,value,i)=>sum+(Number(value)||0)*denominations[i],0);
  const expected=Number(caja?.esperadoCierre === "" ? caja?.efectivoEsperado : caja?.esperadoCierre ?? caja?.efectivoEsperado ?? 0);
  const hasCount = caja?.estado === "ACTIVO" || Boolean(caja?.monedasCsv);
  const cashDifference=counted-expected;
  const open=async()=>{
    const value=Number(initial); if (!initial.trim() || !Number.isFinite(value) || value<0) {toast.error("Ingresa un monto inicial válido.");return;}
    setLoading(true); try { const result=await request<{id:number}>("/abrir","POST",{montoInicial:value}); toast.success("Caja abierta correctamente."); navigate(`/cash_flow_control/view/${result.id}`,{replace:true}); }
    catch(e){ setUncertain(!(e instanceof CashRequestError && e.status && e.status >= 400 && e.status < 500)); toast.error(e instanceof Error ? e.message : "No se pudo confirmar la apertura."); }
    finally{setLoading(false);}
  };
  const close=async()=>{
    if(!cajaId || !editable || loading || uncertain)return;
    if(counts.some(value => value!=="" && (!/^\d+$/.test(value) || Number(value)>1000000))) {toast.error("Revisa las cantidades del conteo.");return;}
    setLoading(true); try {await request(`/${cajaId}/cerrar`,"POST",{conteo:counts.map(value=>Number(value)||0),observacion:observation}); toast.success("Caja cerrada correctamente."); await load();}
    catch(e){setUncertain(!(e instanceof CashRequestError && e.status && e.status >= 400 && e.status < 500));toast.error(e instanceof Error?e.message:"No se confirmó el cierre. Revisa el estado de caja.");} finally{setLoading(false);}
  };
  const confirmClose=()=>openDialog({title:"Cerrar caja",content:<p>El efectivo contado es S/ {money(counted)} y la diferencia es S/ {money(cashDifference)}. ¿Deseas cerrar la caja?</p>,confirmText:"Cerrar caja",cancelText:"Cancelar",onConfirm:async()=>{await close();return true;}});
  const addMovement=async()=>{
    if(!cajaId || !editable || loading || uncertain)return; const value=Number(amount);
    if(!concept.trim() || !Number.isFinite(value) || value<=0){toast.error("Ingresa un concepto y un monto mayor que cero.");return;}
    setLoading(true); try{await request(`/${cajaId}/movimientos`,"POST",{tipo,concepto:concept.trim(),monto:value});setConcept("");setAmount("");await load();toast.success("Movimiento registrado.");}
    catch(e){setUncertain(!(e instanceof CashRequestError && e.status && e.status >= 400 && e.status < 500));toast.error(e instanceof Error?e.message:"No se confirmó el movimiento.");}finally{setLoading(false);}
  };
  return <div className="space-y-3 p-2 sm:p-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><button type="button" onClick={()=>navigate("/cash_flow_control")} className="inline-flex h-10 items-center gap-2 rounded border border-slate-300 bg-white px-3 text-sm"><ArrowLeft size={16}/> Volver</button><div className="flex gap-2">{isNew ? <button disabled={loading || uncertain} onClick={()=>void open()} className="inline-flex h-10 items-center gap-2 rounded bg-emerald-700 px-4 text-sm font-semibold text-white disabled:opacity-50"><Save size={16}/> Guardar</button> : editable && <button disabled={loading || uncertain} onClick={confirmClose} className="h-10 rounded bg-emerald-700 px-4 text-sm font-semibold text-white disabled:opacity-50">Cerrar caja</button>}</div></div>
    {failure && <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">{failure}</p>}
    {uncertain && <div role="alert" className="rounded bg-amber-50 p-3 text-sm text-amber-800">Revisa el estado de la caja antes de volver a intentar. <button type="button" className="underline" onClick={()=>navigate("/cash_flow_control")}>Ir al listado</button></div>}
    {caja && caja.estado !== "ACTIVO" && caja.esperadoCierre !== "" && Math.abs(Number(caja.esperadoCierre) - Number(caja.efectivoEsperado)) >= 0.01 && <p role="alert" className="rounded bg-amber-50 p-3 text-sm text-amber-800">Los movimientos cambiaron después del cierre. Revisa la caja antes de usar sus totales.</p>}
    {(isNew || caja) && <div className="rounded-lg border border-slate-200 bg-white p-3 sm:p-4">
      <div className="mb-3 border-b border-slate-200 pb-2 text-sm font-bold text-slate-700">{isNew ? "Apertura de caja" : `Caja ${caja?.id}`}</div>
      {!isNew && <div className="mb-3 flex gap-1 rounded bg-slate-100 p-1 text-sm"><button type="button" onClick={()=>setFormTab("caja")} className={`flex-1 rounded px-3 py-2 ${formTab === "caja" ? "bg-white font-semibold shadow-sm" : "text-slate-600"}`}>Caja</button><button type="button" onClick={()=>setFormTab("productos")} className={`flex-1 rounded px-3 py-2 ${formTab === "productos" ? "bg-white font-semibold shadow-sm" : "text-slate-600"}`}>Productos</button></div>}
      {formTab === "productos" && !isNew ? <div className="overflow-x-auto rounded border border-slate-200"><table className="w-full text-sm"><thead className="bg-slate-100"><tr><th className="p-2 text-left">Descripción</th><th className="p-2 text-left">Unidad</th><th className="p-2 text-right">Cantidad</th><th className="p-2 text-right">Importe registrado</th></tr></thead><tbody>{detail?.productos.length ? detail.productos.map((p,i)=><tr key={`${p.descripcion}-${p.unidad}-${i}`} className="border-t border-slate-100"><td className="p-2">{p.descripcion}</td><td className="p-2">{p.unidad}</td><td className="p-2 text-right">{money(p.cantidad)}</td><td className="p-2 text-right">{money(p.importe)}</td></tr>) : <tr><td colSpan={4} className="p-6 text-center text-slate-500">Sin productos registrados</td></tr>}</tbody></table></div> : <>
      <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs font-semibold text-slate-700">Encargado<input readOnly value={isNew ? user?.displayName || user?.username || "" : caja?.encargado || ""} className="mt-1 w-full rounded border border-slate-200 px-2 py-1.5 text-sm"/></label>
        <label className="text-xs font-semibold text-slate-700">Sencillo<input type="number" min="0" step="0.01" readOnly={!isNew} value={isNew ? initial : caja?.montoInicial ?? ""} onChange={e=>setInitial(e.target.value)} className="mt-1 w-full rounded border border-slate-200 px-2 py-1.5 text-sm"/></label>
        <label className="text-xs font-semibold text-slate-700">Estado<input readOnly value={isNew ? "ACTIVO" : caja?.estado || ""} className="mt-1 w-full rounded border border-slate-200 px-2 py-1.5 text-sm"/></label>
        <label className="text-xs font-semibold text-slate-700">Apertura<input readOnly value={caja ? dateTime(caja.fechaApertura) : "Al guardar"} className="mt-1 w-full rounded border border-slate-200 px-2 py-1.5 text-sm"/></label>
      </div>
      {!isNew && caja && <><div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="rounded border border-slate-200 p-2"><table className="w-full text-xs"><thead className="bg-slate-50 text-slate-700"><tr><th className="p-2">Efectivo</th><th className="p-2">Billete / moneda</th><th className="p-2 text-right">Monto</th></tr></thead><tbody>{denominations.map((denomination,i)=><tr key={denomination} className="border-t border-slate-100"><td className="p-1"><input type="number" min="0" step="1" aria-label={`Cantidad de S/ ${money(denomination)}`} disabled={!editable || loading} value={counts[i]} onChange={e=>setCounts(previous=>previous.map((v,j)=>j===i?e.target.value:v))} className="w-full rounded border border-slate-200 px-2 py-1 text-right disabled:bg-slate-50"/></td><td className="p-1 text-center">{money(denomination)}</td><td className="p-1 text-right">{money((Number(counts[i])||0)*denomination)}</td></tr>)}</tbody></table><div className="flex justify-between rounded bg-slate-800 p-2 text-sm font-bold text-white"><span>Total contado</span><span>{hasCount ? `S/ ${money(counted)}` : "Sin arqueo"}</span></div></div>
        <div className="space-y-2 rounded border border-slate-200 p-2"><div className="flex gap-1">{(["INGRESO","SALIDA"] as const).map(t=><button key={t} onClick={()=>setTab(t)} className={`flex-1 rounded py-1 text-xs ${tab===t?"bg-slate-800 text-white":"bg-slate-100"}`}>{t==="INGRESO"?"Ingresos":"Gastos"}</button>)}</div><div className="max-h-64 overflow-auto"><table className="w-full text-xs"><thead className="bg-slate-800 text-white"><tr><th className="p-2 text-left">Descripción</th><th className="p-2 text-right">Importe</th></tr></thead><tbody>{detail?.movimientos.filter(m=>m.movimiento===tab).map(m=><tr key={m.id} className="border-b border-slate-100"><td className="p-2">{m.concepto}</td><td className="p-2 text-right">{money(m.monto)}</td></tr>)}</tbody></table></div><div className="flex justify-between rounded bg-slate-800 p-2 text-sm font-bold text-white"><span>Efectivo esperado</span><span>S/ {money(expected)}</span></div>{editable && <div className="grid grid-cols-1 gap-2 border-t border-slate-200 pt-2 sm:grid-cols-2"><select value={tipo} onChange={e=>setTipo(e.target.value as "INGRESO"|"SALIDA")} aria-label="Tipo de movimiento" className="h-9 rounded border border-slate-300 px-2 text-sm"><option value="INGRESO">Ingreso</option><option value="SALIDA">Gasto</option></select><input value={concept} onChange={e=>setConcept(e.target.value)} maxLength={150} placeholder="Concepto" aria-label="Concepto" className="h-9 min-w-0 rounded border border-slate-300 px-2 text-sm"/><input type="number" min="0" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="Monto" aria-label="Monto" className="h-9 min-w-0 rounded border border-slate-300 px-2 text-sm"/><button disabled={loading || uncertain} onClick={()=>void addMovement()} className="h-9 rounded bg-slate-700 text-sm text-white disabled:opacity-50">Agregar movimiento</button></div>}</div>
      </div><div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2"><label className="text-xs font-semibold">Observaciones<textarea value={observation} onChange={e=>setObservation(e.target.value)} disabled={!editable} maxLength={1000} rows={2} className="mt-1 block w-full rounded border border-slate-300 p-2 text-sm"/></label><div className="space-y-1 text-sm"><div className="flex justify-between"><span>Tarjeta / Yape</span><span>S/ {money(caja.tarjeta)}</span></div><div className="flex justify-between"><span>Salidas</span><span>S/ {money(caja.salidas)}</span></div><div className="flex justify-between font-semibold"><span>Diferencia</span><span>{hasCount ? `S/ ${money(cashDifference)}` : "Sin arqueo"}</span></div></div></div></>}
    </>}
    </div>}
  </div>;
}
export function CashFlowWebList() { return <CashList/>; }
export function CashFlowWebForm() { return <CashForm/>; }
