import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useNavigate, useParams } from "react-router";
import { ArrowLeft, Download, Lock, Mail, Plus, Printer, RefreshCw, Save, Trash2, Unlock } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import DataTable from "@/components/DataTable";
import { buildApiUrl } from "@/shared/config/api";
import { apiRequest } from "@/shared/helpers/apiRequest";
import { getLocalDateISO } from "@/shared/helpers/localDate";
import { toast } from "@/shared/ui/toast";
import { useAuthStore } from "@/app/auth/store/auth.store";
import { useDialogStore } from "@/app/store/dialog.store";
import { focusNextInput, focusPreviousInput } from "@/shared/helpers/focusNextInput";
import type { CashFlowReportPdfProps } from "@/app/cashFlow/components/CashFlowReportPdf";

const CashFlowReportPreview = lazy(() => import("@/app/cashFlow/components/CashFlowReportPreview"));

const denominations = [200, 100, 50, 20, 10, 5, 2, 1, 0.5, 0.2, 0.1];
const money = (value: unknown) => Number(value || 0).toFixed(2);
const dateTime = (value: string) => {
  if (!value) return "-";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString("es-PE");
};

type Caja = { id: number; fechaApertura: string; fechaCierre: string; montoInicial: number; encargado: string; usuario: string; estado: string; usuarioId: number; ingresos: number; tarjeta: number; salidas: number; efectivoEsperado: number; observacion: string; monedasCsv: string; efectivoContado: number | ""; esperadoCierre: number | ""; diferencia: number | "" | null };
type Movement = { id: number; fecha: string; notaId: number; movimiento: string; concepto: string; monto: number };
type ProductSummary = { codigo: string; descripcion: string; unidad: string; cantidad: number; importe: number };
type Detail = { caja: Caja; movimientos: Movement[]; productos: ProductSummary[]; usuarioActualId: number };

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
  const [formTab,setFormTab]=useState<"caja" | "productos" | "reporte">("caja");
  const [isEditing,setIsEditing]=useState(isNew);
  const [selectedState,setSelectedState]=useState("ACTIVO");
  const [reportBusy,setReportBusy]=useState(false);
  const [pendingEmail,setPendingEmail]=useState<number | null>(null);
  const lastAutoEmail=useRef<number | null>(null);
  const savingRef=useRef(false);
  const observationRef=useRef<HTMLTextAreaElement>(null);
  const load=useCallback(async(preserveDraft=false)=>{
    if (!cajaId) return; setLoading(true); setFailure("");
    try { const data=await request<Detail>(`/${encodeURIComponent(cajaId)}`); setDetail(data); if(!preserveDraft) { setInitial(String(data.caja.montoInicial ?? 0)); setSelectedState(data.caja.estado.toUpperCase().startsWith("CERR") ? "CERRADA" : "ACTIVO"); setObservation(data.caja.observacion || ""); const values=String(data.caja.monedasCsv || "").split("|"); setCounts(denominations.map((_,i)=>values[i] && values[i]!=="0" ? values[i] : "")); } }
    catch(e) { setFailure(e instanceof Error ? e.message : "No se pudo cargar la caja."); }
    finally { setLoading(false); }
  },[cajaId]);
  useEffect(()=>{ setIsEditing(isNew); setFormTab("caja"); void load(); },[isNew,load]);
  const caja=detail?.caja;
  const isClosed=Boolean(caja?.estado.toUpperCase().startsWith("CERR"));
  const isOwner=Boolean(caja && Number(caja.usuarioId)===Number(detail?.usuarioActualId));
  const editable=isNew || Boolean(caja && isOwner && isEditing);
  const counted=counts.reduce((sum,value,i)=>sum+(Number(value)||0)*denominations[i],0);
  const expected=Number(isEditing && caja ? (Number(initial)||0)+Number(caja.ingresos||0)-Number(caja.salidas||0) : caja?.estado === "ACTIVO" || caja?.esperadoCierre === "" ? caja?.efectivoEsperado : caja?.esperadoCierre ?? caja?.efectivoEsperado ?? 0);
  const hasCount = caja?.estado === "ACTIVO" || Boolean(caja?.monedasCsv);
  const cashDifference=counted-expected;
  const open=async()=>{
    const value=Number(initial); if (!initial.trim() || !Number.isFinite(value) || value<0) {toast.error("Ingresa un monto inicial válido.");return;}
    if(counts.some(value=>value!=="" && (!/^\d+$/.test(value) || Number(value)>1000000))){toast.error("Revisa las cantidades del conteo.");return;}
    setLoading(true); try { await request<{id:number}>("/abrir","POST",{montoInicial:value,observacion:observation,conteo:counts.map(value=>Number(value)||0)}); toast.success("Caja abierta correctamente."); navigate("/cash_flow_control"); }
    catch(e){ setUncertain(!(e instanceof CashRequestError && e.status && e.status >= 400 && e.status < 500)); toast.error(e instanceof Error ? e.message : "No se pudo confirmar la apertura."); }
    finally{setLoading(false);}
  };
  const close=async()=>{
    if(!cajaId || !editable || loading || uncertain)return;
    if(counts.some(value => value!=="" && (!/^\d+$/.test(value) || Number(value)>1000000))) {toast.error("Revisa las cantidades del conteo.");return;}
    if(Math.round(cashDifference*100)!==0 && !observation.trim()) { observationRef.current?.focus(); toast.error("Ingresa una observación para justificar la diferencia."); return; }
    setLoading(true); try {await request(`/${cajaId}/cerrar`,"POST",{conteo:counts.map(value=>Number(value)||0),observacion:observation,montoInicial:Number(initial)}); toast.success("Caja cerrada correctamente."); await load(); setIsEditing(false); setFormTab("reporte"); lastAutoEmail.current=null; setPendingEmail(Number(cajaId));}
    catch(e){setUncertain(!(e instanceof CashRequestError && e.status && e.status >= 400 && e.status < 500));toast.error(e instanceof Error?e.message:"No se confirmó el cierre. Revisa el estado de caja.");} finally{setLoading(false);}
  };
  const beginEditing=async()=>{
    if (!caja || !isOwner || loading || uncertain || isEditing) return;
    if (isClosed) {
      try { const result=await request<{existe:boolean}>("/activa/existe"); if(result.existe){toast.error("Hay una caja aperturada. Ciérrala antes de modificar una caja cerrada.");return;} }
      catch(e){toast.error(e instanceof Error?e.message:"No se pudo verificar la caja activa.");return;}
    }
    setFormTab("caja"); setIsEditing(true);
  };
  const save=async()=>{
    if(savingRef.current || loading || uncertain)return;
    savingRef.current=true;
    try {
      if(isNew) { await open(); return; }
      if(!editable || !cajaId) return;
      if(!initial.trim() || !Number.isFinite(Number(initial)) || Number(initial)<0){toast.error("Ingresa un monto inicial válido.");return;}
      if(counts.some(value=>value!=="" && (!/^\d+$/.test(value) || Number(value)>1000000))){toast.error("Revisa las cantidades del conteo.");return;}
      if(selectedState==="CERRADA" && !isClosed){await close();return;}
      if(selectedState==="CERRADA" && Math.round(cashDifference*100)!==0 && !observation.trim()){observationRef.current?.focus();toast.error("Ingresa una observación para justificar la diferencia.");return;}
      setLoading(true);
      try {const changed=isClosed && (Number(initial)!==Number(caja?.montoInicial) || observation!==(caja?.observacion||"") || counts.map(value=>Number(value)||0).join("|")!==(caja?.monedasCsv||""));await request(`/${cajaId}`,"PUT",{montoInicial:Number(initial),conteo:counts.map(value=>Number(value)||0),observacion:observation,estado:selectedState});await load();setIsEditing(false);toast.success("Caja actualizada correctamente.");if(changed && selectedState==="CERRADA"){lastAutoEmail.current=null;setPendingEmail(Number(cajaId));}}
      catch(e){setUncertain(!(e instanceof CashRequestError && e.status && e.status>=400 && e.status<500));toast.error(e instanceof Error?e.message:"No se pudo guardar la caja.");}
      finally{setLoading(false);}
    } finally {savingRef.current=false;}
  };
  const deleteCash=()=>{
    if(!cajaId || !editable || !isOwner || loading || uncertain)return;
    openDialog({title:"Eliminar caja",content:<p>¿Deseas eliminar esta caja? Esta acción no se puede deshacer.</p>,confirmText:"Eliminar",cancelText:"Cancelar",onConfirm:async()=>{
      try{await request(`/${cajaId}`,"DELETE");toast.success("Caja eliminada correctamente.");navigate("/cash_flow_control",{replace:true});return true;}
      catch(e){toast.error(e instanceof Error?e.message:"No se pudo eliminar la caja.");return false;}
    }});
  };
  const addMovement=async()=>{
    if(!cajaId || !editable || loading || uncertain)return; const value=Number(amount);
    if(!concept.trim() || !Number.isFinite(value) || value<=0){toast.error("Ingresa un concepto y un monto mayor que cero.");return;}
    setLoading(true); try{await request(`/${cajaId}/movimientos`,"POST",{tipo,concepto:concept.trim(),monto:value});setConcept("");setAmount("");await load(true);toast.success("Movimiento registrado.");}
    catch(e){setUncertain(!(e instanceof CashRequestError && e.status && e.status >= 400 && e.status < 500));toast.error(e instanceof Error?e.message:"No se confirmó el movimiento.");}finally{setLoading(false);}
  };
  const bills = counts.reduce((sum, value, i) => sum + (denominations[i] >= 10 ? (Number(value) || 0) * denominations[i] : 0), 0);
  const coins = counts.reduce((sum, value, i) => sum + (denominations[i] <= 5 ? (Number(value) || 0) * denominations[i] : 0), 0);
  const shownExpected = isNew ? Number(initial) || 0 : expected;
  const shownDifference = counted - shownExpected;
  const visibleMovements = detail?.movimientos.filter((movement) => movement.movimiento === tab) ?? [];
  const report = useMemo<CashFlowReportPdfProps | null>(() => {
    if(!caja || !detail || !isClosed || isEditing || !caja.monedasCsv) return null;
    const income=detail.movimientos.filter(m=>m.movimiento==="INGRESO" && m.concepto.toUpperCase()!=="SENCILLO");
    const expenses=detail.movimientos.filter(m=>m.movimiento==="SALIDA");
    const sales=detail.movimientos.filter(m=>Number(m.notaId)>0 && (m.movimiento==="INGRESO" || m.movimiento==="TARJETA")).reduce((sum,m)=>sum+Number(m.monto||0),0);
    return {
      cajaId:Number(caja.id),encargado:caja.encargado,usuario:caja.usuario,fechaApertura:caja.fechaApertura,fechaCierre:caja.fechaCierre,
      systemLabel:"VENTAS REGISTRADAS",sistemaObs:sales,
      gastos:expenses.map(m=>({descripcion:m.concepto,importe:Number(m.monto)})),
      ingresos:[{descripcion:"SENCILLO",importe:Number(caja.montoInicial||0)},...income.map(m=>({descripcion:m.concepto,importe:Number(m.monto)}))],
      conteoMonedas:denominations.map((denominacion,i)=>({denominacion,cantidad:Number(counts[i])||0})),
      totalEfectivo:counted,totalBilletes:bills,totalSencillo:coins,totalIngresos:Number(caja.montoInicial||0)+Number(caja.ingresos||0),
      diferencial:cashDifference,observaciones:observation,
      products:detail.productos.map(p=>({codigo:p.codigo,descripcion:p.descripcion,cantidad:Number(p.cantidad),importe:Number(p.importe)})),
      documentTitle:`Cierre de caja ${caja.id}`,
    };
  },[bills,caja,cashDifference,coins,counted,counts,detail,isClosed,isEditing,observation]);
  const createReport=async()=>{
    if(!report) throw new Error("El reporte está disponible al cerrar la caja.");
    const [{pdf},{CashFlowReportPdf}]=await Promise.all([import("@react-pdf/renderer"),import("@/app/cashFlow/components/CashFlowReportPdf")]);
    return pdf(<CashFlowReportPdf {...report} />).toBlob();
  };
  const exportReport=async(print=false)=>{
    if(!report || reportBusy)return;
    setReportBusy(true);
    try{
      const blob=await createReport();const url=URL.createObjectURL(blob);
      if(print){
        const frame=document.createElement("iframe");frame.style.cssText="position:fixed;width:1px;height:1px;opacity:0;pointer-events:none";
        frame.onload=()=>{try{frame.contentWindow?.focus();frame.contentWindow?.print();}catch{toast.error("No se pudo abrir la impresión. Descarga el PDF e imprímelo desde tu visor.");}};
        frame.src=`${url}#toolbar=0`;document.body.appendChild(frame);window.setTimeout(()=>{frame.remove();URL.revokeObjectURL(url);},60000);
      }else{
        const link=document.createElement("a");link.href=url;link.download=`cierre-caja-${caja?.id}.pdf`;document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1500);
      }
    }catch{toast.error("No se pudo generar el informe de caja.");}finally{setReportBusy(false);}
  };
  const sendReport=async()=>{
    if(!report || reportBusy)return;
    setReportBusy(true);
    try{
      const blob=await createReport();const data=new FormData();data.append("pdf",blob,`cierre-caja-${report.cajaId}.pdf`);
      const response=await apiRequest<unknown>({url:buildApiUrl(`/caja-web/${report.cajaId}/enviar-reporte`),method:"POST",data});
      if(!response || typeof response!=="object" || !("ok" in response) || response.ok!==true){
        const error=response as {response?:{data?:{mensaje?:string}}};throw new Error(error?.response?.data?.mensaje || "No se pudo confirmar el envío del reporte.");
      }
      toast.success("Correo enviado correctamente.");
    }catch(e){toast.error(e instanceof Error?e.message:"No se pudo enviar el reporte.");}finally{setReportBusy(false);}
  };
  useEffect(()=>{
    if(pendingEmail===null || !report || report.cajaId!==pendingEmail || lastAutoEmail.current===pendingEmail)return;
    lastAutoEmail.current=pendingEmail;setPendingEmail(null);void sendReport();
  },[pendingEmail,report]);
  const handleKeyboardNavigation=(event: KeyboardEvent<HTMLElement>)=>{
    const target=event.target;
    if(!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) || target.dataset.autoNext!=="true") return;
    if(event.key==="Enter" || event.key==="ArrowDown"){event.preventDefault();focusNextInput(target);}
    else if(event.key==="ArrowUp"){event.preventDefault();focusPreviousInput(target);}
  };

  return (
    <div onKeyDown={handleKeyboardNavigation} className="bg-gray-50 flex flex-col overflow-visible">
      <div className="sticky top-2 z-30 bg-[#B23636] text-white px-2 sm:px-4 py-2 flex flex-wrap gap-2 items-center justify-between flex-shrink-0 shadow-lg shadow-black/10">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => navigate("/cash_flow_control")} aria-label="Volver" title="Volver" className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/30 bg-white/10 text-white hover:bg-white/20 transition-colors">
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div role="tablist" aria-label="Secciones de caja" className="flex rounded bg-black/10 p-0.5 text-xs">
            <button type="button" role="tab" aria-selected={formTab === "caja"} onClick={() => setFormTab("caja")} className={`rounded px-2 py-1 font-semibold ${formTab === "caja" ? "bg-white text-[#B23636]" : "text-white"}`}>Caja</button>
            <button type="button" role="tab" aria-selected={formTab === "productos"} onClick={() => setFormTab("productos")} className={`rounded px-2 py-1 font-semibold ${formTab === "productos" ? "bg-white text-[#B23636]" : "text-white"}`}>Productos</button>
            {report && <button type="button" role="tab" aria-selected={formTab === "reporte"} onClick={() => setFormTab("reporte")} className={`rounded px-2 py-1 font-semibold ${formTab === "reporte" ? "bg-white text-[#B23636]" : "text-white"}`}>Reporte</button>}
          </div>
        </div>
        <div className="flex gap-1 sm:gap-2">
          <button type="button" onClick={() => void save()} disabled={!editable || loading || uncertain} className="inline-flex items-center gap-1.5 rounded bg-red-600 px-2 py-1 text-xs font-semibold hover:bg-red-700 disabled:opacity-50 transition-colors"><Save className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> {loading ? "Guardando..." : "Guardar"}</button>
          {!isNew && <button type="button" onClick={() => void beginEditing()} disabled={loading || !isOwner || isEditing || uncertain} title={isEditing ? "Guarda para finalizar la edición" : "Editar caja"} aria-label={isEditing ? "Edición activa" : "Editar caja"} className="inline-flex items-center rounded p-1 text-red-100 hover:bg-red-700 hover:text-white disabled:opacity-50">{isEditing ? <Unlock className="h-4 w-4"/> : <Lock className="h-4 w-4"/>}</button>}
          {!isNew && <button type="button" onClick={deleteCash} disabled={!editable || loading || uncertain} title="Eliminar caja" aria-label="Eliminar caja" className="inline-flex items-center rounded p-1 text-red-100 hover:bg-red-700 hover:text-white disabled:opacity-50"><Trash2 className="h-4 w-4"/></button>}
          <button type="button" onClick={() => void exportReport(true)} disabled={!report || reportBusy} title="Imprimir informe PDF" aria-label="Imprimir informe PDF" className="rounded p-1 text-red-100 hover:bg-red-700 hover:text-white disabled:opacity-50"><Printer className="h-4 w-4"/></button>
          <button type="button" onClick={() => void exportReport()} disabled={!report || reportBusy} title="Descargar informe PDF" aria-label="Descargar informe PDF" className="rounded p-1 text-red-100 hover:bg-red-700 hover:text-white disabled:opacity-50"><Download className="h-4 w-4"/></button>
          <button type="button" onClick={() => void sendReport()} disabled={!report || reportBusy} title="Enviar informe PDF por correo" aria-label="Enviar informe PDF por correo" className="rounded p-1 text-red-100 hover:bg-red-700 hover:text-white disabled:opacity-50"><Mail className="h-4 w-4"/></button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="p-2 sm:p-3">
          {failure && <p role="alert" className="mb-3 rounded bg-red-50 p-3 text-sm text-red-700">{failure}</p>}
          {uncertain && <div role="alert" className="mb-3 rounded bg-amber-50 p-3 text-sm text-amber-800">Revisa el estado de la caja antes de volver a intentar. <button type="button" className="underline" onClick={() => navigate("/cash_flow_control")}>Ir al listado</button></div>}
          {caja && caja.estado !== "ACTIVO" && caja.esperadoCierre !== "" && Math.abs(Number(caja.esperadoCierre) - Number(caja.efectivoEsperado)) >= 0.01 && <p role="alert" className="mb-3 rounded bg-amber-50 p-3 text-sm text-amber-800">Los movimientos cambiaron después del cierre. Revisa la caja antes de usar sus totales.</p>}
          {!isNew && !caja && loading && <p role="status" className="p-3 text-sm text-slate-600">Cargando caja...</p>}
          {(isNew || caja) && (formTab === "reporte" && report ? (
            <Suspense fallback={<p role="status" className="p-4 text-sm text-slate-600">Preparando reporte...</p>}><CashFlowReportPreview report={report} /></Suspense>
          ) : formTab === "productos" ? (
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
                      <input type="number" min="0" step="0.01" readOnly={!editable} data-auto-next={editable ? "true" : undefined} value={initial} onChange={(event) => setInitial(event.target.value)} className="mt-1 text-xs py-1.5 px-2 w-full border border-gray-200 rounded-md" />
                    </label>
                    <label className="block text-xs font-semibold text-gray-700">Estado
                      <select disabled={isNew || !editable || loading} data-auto-next={!isNew && editable && !loading ? "true" : undefined} value={selectedState} onChange={(event) => {setSelectedState(event.target.value); if(event.target.value === "CERRADA") window.requestAnimationFrame(() => observationRef.current?.focus());}} className={`mt-1 w-full px-2 py-1.5 border rounded-md outline-none text-center font-medium text-xs ${selectedState === "ACTIVO" ? "bg-green-50 text-green-700 border-green-200" : "bg-red-50 text-red-700 border-red-200"}`}>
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
                            <td className="py-0.5 px-2 w-1/3"><input type="number" min="0" step="1" aria-label={`Cantidad de S/ ${money(denomination)}`} disabled={!editable || loading} data-auto-next={editable && !loading ? "true" : undefined} value={counts[i]} onChange={(event) => setCounts((previous) => previous.map((value, index) => index === i ? event.target.value : value))} className="w-full min-w-0 px-1 py-0.5 border border-gray-200 rounded text-center focus:border-slate-500 focus:outline-none text-xs disabled:bg-slate-50" /></td>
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
                        {tab === "INGRESO" && <div className="grid grid-cols-[minmax(0,1fr)_7rem] bg-white"><div className="break-words px-2 py-1">SENCILLO</div><div className="border-l border-slate-300 px-2 py-1 text-right font-medium whitespace-nowrap">{money(initial)}</div></div>}
                        {visibleMovements.map((movement, index) => <div key={movement.id} className={`grid grid-cols-[minmax(0,1fr)_7rem] ${index % 2 === 0 ? "bg-white" : "bg-gray-50"}`}><div className="break-words px-2 py-1">{movement.concepto}</div><div className="border-l border-slate-300 px-2 py-1 text-right font-medium whitespace-nowrap">{money(movement.monto)}</div></div>)}
                        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_7rem]"><div /><div className="border-l border-slate-300" /></div>
                      </div>
                    </div>
                  </div>
                  <div className="bg-slate-800 text-white p-2 rounded"><div className="flex justify-between items-center gap-2"><span className="text-xs font-medium">Efectivo en Caja</span><span className="text-base sm:text-lg font-bold whitespace-nowrap">S/ {money(shownExpected)}</span></div></div>
                  {!isNew && editable && !isClosed && <div className="grid grid-cols-1 gap-2 border-t border-slate-200 pt-2 sm:grid-cols-2"><select value={tipo} onChange={(event) => setTipo(event.target.value as "INGRESO" | "SALIDA")} aria-label="Tipo de movimiento" className="h-9 rounded border border-slate-300 px-2 text-sm"><option value="INGRESO">Ingreso</option><option value="SALIDA">Gasto</option></select><input value={concept} onChange={(event) => setConcept(event.target.value)} maxLength={150} placeholder="Concepto" aria-label="Concepto" className="h-9 min-w-0 rounded border border-slate-300 px-2 text-sm" /><input type="number" min="0" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="Monto" aria-label="Monto" className="h-9 min-w-0 rounded border border-slate-300 px-2 text-sm" /><button type="button" disabled={loading || uncertain} onClick={() => void addMovement()} className="h-9 rounded bg-slate-700 text-sm text-white disabled:opacity-50">Agregar movimiento</button></div>}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="bg-white rounded border border-gray-200 p-2"><div className="space-y-1.5 text-xs">
                  <div className="flex items-center gap-2"><span className="text-xs font-bold text-slate-800 w-24 sm:w-28 flex-shrink-0">Tot. Billetes:</span><input disabled value={`S/ ${money(bills)}`} className="flex-1 px-2 py-1 border rounded text-right font-semibold text-slate-800 bg-white text-xs" /></div>
                  <div className="flex items-center gap-2"><span className="text-xs font-bold w-24 sm:w-28 flex-shrink-0">Tot. Sencillo:</span><input disabled value={`S/ ${money(coins)}`} className="flex-1 px-2 py-1 border rounded text-right font-semibold text-slate-800 bg-gray-50 text-xs" /></div>
                  <div className="flex flex-col sm:flex-row sm:items-start gap-2"><label htmlFor="cash-observations" className="text-xs font-bold text-slate-800 sm:w-28 flex-shrink-0">Observaciones:</label><textarea ref={observationRef} id="cash-observations" value={observation} onChange={(event) => setObservation(event.target.value)} readOnly={!editable} data-auto-next={editable ? "true" : undefined} maxLength={1000} rows={2} placeholder="Escriba sus observaciones..." className="flex-1 px-2 py-1 text-xs border border-gray-300 rounded focus:border-slate-500 focus:outline-none w-full" /></div>
                </div></div>
                <div className="bg-white rounded border border-gray-200 p-2"><div className="space-y-1.5 text-xs">
                  <div className="flex justify-between items-center gap-2"><button type="button" onClick={() => void load(true)} disabled={isNew || !editable || isClosed || loading} className="inline-flex items-center gap-1 font-semibold text-gray-700 hover:text-slate-950 hover:underline disabled:cursor-not-allowed disabled:no-underline disabled:opacity-60">Ventas del sistema: <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /></button><div className="w-28 sm:w-32 px-2 py-1 border border-gray-300 rounded text-right font-semibold bg-white">S/ {money((detail?.movimientos ?? []).filter(m=>Number(m.notaId)>0 && (m.movimiento==="INGRESO" || m.movimiento==="TARJETA")).reduce((sum,m)=>sum+Number(m.monto||0),0))}</div></div>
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
