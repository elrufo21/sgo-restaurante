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
  const bills = counts.reduce((sum, value, i) => sum + (denominations[i] >= 10 ? (Number(value) || 0) * denominations[i] : 0), 0);
  const coins = counts.reduce((sum, value, i) => sum + (denominations[i] <= 5 ? (Number(value) || 0) * denominations[i] : 0), 0);
  const shownExpected = isNew ? Number(initial) || 0 : expected;
  const shownDifference = counted - shownExpected;
  const visibleMovements = detail?.movimientos.filter((movement) => movement.movimiento === tab) ?? [];

  return (
    <div className="bg-gray-50 flex flex-col overflow-visible">
      <div className="sticky top-2 z-30 bg-[#B23636] text-white px-2 sm:px-4 py-2 flex items-center justify-between flex-shrink-0 shadow-lg shadow-black/10">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => navigate("/cash_flow_control")} aria-label="Volver" title="Volver" className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/30 bg-white/10 text-white hover:bg-white/20 transition-colors">
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div role="tablist" aria-label="Secciones de caja" className="flex rounded bg-black/10 p-0.5 text-xs">
            <button type="button" role="tab" aria-selected={formTab === "caja"} onClick={() => setFormTab("caja")} className={`rounded px-2 py-1 font-semibold ${formTab === "caja" ? "bg-white text-[#B23636]" : "text-white"}`}>Caja</button>
            <button type="button" role="tab" aria-selected={formTab === "productos"} onClick={() => setFormTab("productos")} className={`rounded px-2 py-1 font-semibold ${formTab === "productos" ? "bg-white text-[#B23636]" : "text-white"}`}>Productos</button>
          </div>
        </div>
        <div className="flex gap-1 sm:gap-2">
          {isNew ? (
            <button type="button" onClick={() => void open()} disabled={loading || uncertain} className="inline-flex items-center gap-1.5 rounded bg-red-600 px-2 py-1 text-xs font-semibold hover:bg-red-700 disabled:opacity-50 transition-colors">
              <Save className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> {loading ? "Guardando..." : "Guardar"}
            </button>
          ) : editable ? (
            <button type="button" onClick={confirmClose} disabled={loading || uncertain} className="inline-flex items-center gap-1.5 rounded bg-red-600 px-2 py-1 text-xs font-semibold hover:bg-red-700 disabled:opacity-50 transition-colors">
              <Save className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> Cerrar caja
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="p-2 sm:p-3">
          {failure && <p role="alert" className="mb-3 rounded bg-red-50 p-3 text-sm text-red-700">{failure}</p>}
          {uncertain && <div role="alert" className="mb-3 rounded bg-amber-50 p-3 text-sm text-amber-800">Revisa el estado de la caja antes de volver a intentar. <button type="button" className="underline" onClick={() => navigate("/cash_flow_control")}>Ir al listado</button></div>}
          {caja && caja.estado !== "ACTIVO" && caja.esperadoCierre !== "" && Math.abs(Number(caja.esperadoCierre) - Number(caja.efectivoEsperado)) >= 0.01 && <p role="alert" className="mb-3 rounded bg-amber-50 p-3 text-sm text-amber-800">Los movimientos cambiaron después del cierre. Revisa la caja antes de usar sus totales.</p>}
          {!isNew && !caja && loading && <p role="status" className="p-3 text-sm text-slate-600">Cargando caja...</p>}
          {(isNew || caja) && (formTab === "productos" ? (
            <div className="bg-white rounded border border-gray-200 p-2">
              {!isNew ? <div className="overflow-x-auto rounded border border-slate-200"><table className="w-full text-xs"><thead className="bg-slate-100"><tr><th className="p-2 text-left">Descripción</th><th className="p-2 text-left">Unidad</th><th className="p-2 text-right">Cantidad</th><th className="p-2 text-right">Importe registrado</th></tr></thead><tbody>{detail?.productos.length ? detail.productos.map((product, i) => <tr key={`${product.descripcion}-${product.unidad}-${i}`} className="border-t border-slate-100"><td className="p-2">{product.descripcion}</td><td className="p-2">{product.unidad}</td><td className="p-2 text-right">{money(product.cantidad)}</td><td className="p-2 text-right">{money(product.importe)}</td></tr>) : <tr><td colSpan={4} className="p-6 text-center text-slate-500">Sin productos registrados</td></tr>}</tbody></table></div> : <p className="p-6 text-center text-xs text-slate-500">Los productos aparecerán después de abrir la caja.</p>}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="bg-white rounded border border-gray-200 p-2 mb-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-3 mb-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
                    <label className="col-span-2 block text-xs font-semibold text-gray-700">Encargado
                      <input readOnly value={isNew ? user?.displayName || user?.username || "" : caja?.encargado || ""} className="mt-1 text-xs py-1.5 px-2 w-full border border-gray-200 rounded-md bg-slate-50" />
                    </label>
                    <label className="block text-xs font-semibold text-gray-700">Sencillo
                      <input type="number" min="0" step="0.01" readOnly={!isNew} value={isNew ? initial : caja?.montoInicial ?? ""} onChange={(event) => setInitial(event.target.value)} className="mt-1 text-xs py-1.5 px-2 w-full border border-gray-200 rounded-md" />
                    </label>
                    <label className="block text-xs font-semibold text-gray-700">Estado
                      <select disabled value={isNew ? "ACTIVO" : caja?.estado || ""} className={`mt-1 w-full px-2 py-1.5 border rounded-md outline-none text-center font-medium text-xs ${isNew || caja?.estado === "ACTIVO" ? "bg-green-50 text-green-700 border-green-200" : "bg-red-50 text-red-700 border-red-200"}`}>
                        <option value="ACTIVO">ACTIVO</option><option value="CERRADA">CERRADA</option>
                      </select>
                    </label>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-3 mb-3">
                    <label className="block text-xs font-semibold text-gray-700">Apertura<input readOnly value={caja ? dateTime(caja.fechaApertura) : "Pendiente"} className="mt-1 text-xs py-1.5 px-2 w-full border border-gray-200 rounded-md" /></label>
                    <label className="block text-xs font-semibold text-gray-700">Cierre<input readOnly value={caja?.fechaCierre ? dateTime(caja.fechaCierre) : "Pendiente"} className="mt-1 text-xs py-1.5 px-2 w-full border border-gray-200 rounded-md" /></label>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="bg-white rounded border border-gray-200 p-2">
                  <div className="border border-gray-200 rounded overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs table-fixed min-w-[280px]">
                        <thead className="bg-slate-50 text-slate-700 border-b border-gray-200"><tr><th className="py-1 px-2 text-center font-semibold text-xs w-1/3">Efectivo</th><th className="py-1 px-2 text-center font-semibold text-xs w-1/3">Billete</th><th className="py-1 px-2 text-center font-semibold text-xs w-1/3">Monto</th></tr></thead>
                        <tbody className="divide-y divide-gray-100">{denominations.map((denomination, i) => (
                          <tr key={denomination} className="hover:bg-slate-50">
                            <td className="py-0.5 px-2 w-1/3"><input type="number" min="0" step="1" aria-label={`Cantidad de S/ ${money(denomination)}`} disabled={!editable || loading} title={isNew ? "Disponible después de abrir la caja" : undefined} value={counts[i]} onChange={(event) => setCounts((previous) => previous.map((value, index) => index === i ? event.target.value : value))} className="w-full min-w-0 px-1 py-0.5 border border-gray-200 rounded text-center focus:border-slate-500 focus:outline-none text-xs disabled:bg-slate-50" /></td>
                            <td className="py-0.5 px-2 text-right text-gray-700 text-xs w-1/3">{money(denomination)}</td>
                            <td className="py-0.5 px-2 text-right font-semibold text-slate-800 text-xs w-1/3">{money((Number(counts[i]) || 0) * denomination)}</td>
                          </tr>
                        ))}</tbody>
                      </table>
                    </div>
                    <div className="bg-slate-800 text-white p-2 rounded"><div className="flex justify-between items-center gap-2"><span className="text-xs font-medium">Total</span><span className="text-base sm:text-lg font-bold whitespace-nowrap">{!isNew && !hasCount ? "Sin arqueo" : `S/ ${money(counted)}`}</span></div></div>
                  </div>
                </div>

                <div className="bg-white rounded border border-gray-200 p-2">
                  <div className="flex gap-1 mb-2">{(["INGRESO", "SALIDA"] as const).map((kind) => <button type="button" key={kind} onClick={() => setTab(kind)} className={`flex-1 py-1 text-xs rounded font-medium ${tab === kind ? "bg-slate-800 text-white" : "bg-gray-100 text-gray-700"}`}>{kind === "INGRESO" ? "Ingresos" : "Gastos"}</button>)}</div>
                  <div className="mb-2 h-[min(40vh,282px)] min-h-[180px] overflow-y-auto overflow-x-auto rounded border border-gray-200">
                    <div className="flex h-full min-w-[280px] flex-col text-xs">
                      <div className="grid grid-cols-[minmax(0,1fr)_7rem] bg-slate-800 text-white"><div className="px-2 py-1 text-left font-medium">Descripción</div><div className="border-l border-slate-500 px-2 py-1 text-right font-medium whitespace-nowrap">Importe</div></div>
                      <div className="flex min-h-0 flex-1 flex-col">
                        {tab === "INGRESO" && <div className="grid grid-cols-[minmax(0,1fr)_7rem] bg-white"><div className="break-words px-2 py-1">SENCILLO</div><div className="border-l border-slate-300 px-2 py-1 text-right font-medium whitespace-nowrap">{money(isNew ? initial : caja?.montoInicial)}</div></div>}
                        {visibleMovements.map((movement, index) => <div key={movement.id} className={`grid grid-cols-[minmax(0,1fr)_7rem] ${index % 2 === 0 ? "bg-white" : "bg-gray-50"}`}><div className="break-words px-2 py-1">{movement.concepto}</div><div className="border-l border-slate-300 px-2 py-1 text-right font-medium whitespace-nowrap">{money(movement.monto)}</div></div>)}
                        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_7rem]"><div /><div className="border-l border-slate-300" /></div>
                      </div>
                    </div>
                  </div>
                  <div className="bg-slate-800 text-white p-2 rounded"><div className="flex justify-between items-center gap-2"><span className="text-xs font-medium">Efectivo en Caja</span><span className="text-base sm:text-lg font-bold whitespace-nowrap">S/ {money(shownExpected)}</span></div></div>
                  {editable && <div className="grid grid-cols-1 gap-2 border-t border-slate-200 pt-2 sm:grid-cols-2"><select value={tipo} onChange={(event) => setTipo(event.target.value as "INGRESO" | "SALIDA")} aria-label="Tipo de movimiento" className="h-9 rounded border border-slate-300 px-2 text-sm"><option value="INGRESO">Ingreso</option><option value="SALIDA">Gasto</option></select><input value={concept} onChange={(event) => setConcept(event.target.value)} maxLength={150} placeholder="Concepto" aria-label="Concepto" className="h-9 min-w-0 rounded border border-slate-300 px-2 text-sm" /><input type="number" min="0" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="Monto" aria-label="Monto" className="h-9 min-w-0 rounded border border-slate-300 px-2 text-sm" /><button type="button" disabled={loading || uncertain} onClick={() => void addMovement()} className="h-9 rounded bg-slate-700 text-sm text-white disabled:opacity-50">Agregar movimiento</button></div>}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="bg-white rounded border border-gray-200 p-2"><div className="space-y-1.5 text-xs">
                  <div className="flex items-center gap-2"><span className="text-xs font-bold text-slate-800 w-24 sm:w-28 flex-shrink-0">Tot. Billetes:</span><input disabled value={`S/ ${money(bills)}`} className="flex-1 px-2 py-1 border rounded text-right font-semibold text-slate-800 bg-white text-xs" /></div>
                  <div className="flex items-center gap-2"><span className="text-xs font-bold w-24 sm:w-28 flex-shrink-0">Tot. Sencillo:</span><input disabled value={`S/ ${money(coins)}`} className="flex-1 px-2 py-1 border rounded text-right font-semibold text-slate-800 bg-gray-50 text-xs" /></div>
                  <div className="flex flex-col sm:flex-row sm:items-start gap-2"><label htmlFor="cash-observations" className="text-xs font-bold text-slate-800 sm:w-28 flex-shrink-0">Observaciones:</label><textarea id="cash-observations" value={observation} onChange={(event) => setObservation(event.target.value)} readOnly={!editable} title={isNew ? "Disponible después de abrir la caja" : undefined} maxLength={1000} rows={2} placeholder="Escriba sus observaciones..." className="flex-1 px-2 py-1 text-xs border border-gray-300 rounded focus:border-slate-500 focus:outline-none w-full" /></div>
                </div></div>
                <div className="bg-white rounded border border-gray-200 p-2"><div className="space-y-1.5 text-xs">
                  <div className="flex justify-between items-center gap-2"><span className="font-semibold text-gray-700">Ingresos:</span><div className="w-28 sm:w-32 px-2 py-1 border border-gray-300 rounded text-right font-semibold bg-white">S/ {money(caja?.ingresos)}</div></div>
                  <div className="flex justify-between items-center gap-2"><span className="font-semibold text-gray-700">Tarjeta / Yape:</span><div className="w-28 sm:w-32 px-2 py-1 border border-gray-300 rounded text-right font-semibold bg-white">S/ {money(caja?.tarjeta)}</div></div>
                  <div className="flex justify-between items-center gap-2"><span className="font-semibold text-gray-700 flex-shrink-0">Salidas:</span><div className="w-28 sm:w-32 px-2 py-1 bg-red-500 text-white rounded text-right font-bold">S/ {money(caja?.salidas)}</div></div>
                  <div className="flex justify-between items-center gap-2"><span className="font-semibold text-gray-700 flex-shrink-0">Diferencial:</span><div className={`w-28 sm:w-32 px-2 py-1 border border-gray-300 rounded text-right font-semibold bg-white ${shownDifference < 0 ? "text-red-600" : shownDifference > 0 ? "text-blue-700" : "text-slate-800"}`}>{!isNew && !hasCount ? "Sin arqueo" : `S/ ${money(shownDifference)}`}</div></div>
                </div></div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
export function CashFlowWebList() { return <CashList/>; }
export function CashFlowWebForm() { return <CashForm/>; }
