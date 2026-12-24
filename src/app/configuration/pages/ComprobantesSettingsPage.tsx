import { useEffect, useState } from "react";
import { BackArrowButton } from "@/components/common/BackArrowButton";
import { buildApiUrl } from "@/shared/config/api";
import { apiRequest } from "@/shared/helpers/apiRequest";
import { toast } from "@/shared/ui/toast";

export default function ComprobantesSettingsPage() {
  const [enabled, setEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(false);
  useEffect(() => {
    let active = true;
    void apiRequest<unknown>({ url: buildApiUrl("/configuracion-comprobantes"), fallback: null }).then((data) => {
      if (!active) return;
      if (!data || typeof data !== "object" || !("validarPendientes" in data) || typeof data.validarPendientes !== "boolean") {
        setLoadError(true);
      } else setEnabled(data.validarPendientes);
      setLoading(false);
    });
    return () => { active = false; };
  }, []);
  const save = async () => {
    setSaving(true);
    try {
      const response = await apiRequest<unknown>({ url: buildApiUrl("/configuracion-comprobantes"), method: "PUT", data: { validarPendientes: enabled }, fallback: null });
      if (!response || typeof response !== "object" || !("ok" in response) || response.ok !== true) {
        toast.error("No se pudo guardar la configuración."); return;
      }
      toast.success("Configuración guardada correctamente.");
    } finally { setSaving(false); }
  };
  return <div className="mx-auto max-w-3xl space-y-4 p-3 sm:p-4">
    <div className="flex items-center gap-3"><BackArrowButton fallbackTo="/configuration" className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50" /><h2 className="text-xl font-semibold text-slate-900">Validación de comprobantes</h2></div>
    <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      {loadError ? <p role="alert" className="text-sm text-red-700">No se pudo cargar la configuración. Actualiza la página para volver a intentar.</p> : <label className="flex items-start gap-3"><input type="checkbox" checked={enabled} disabled={loading || saving} onChange={(event) => setEnabled(event.target.checked)} className="mt-1 h-4 w-4" /><span><span className="block font-semibold text-slate-800">Validar comprobantes pendientes de días anteriores</span><span className="mt-1 block text-sm text-slate-600">Controla los comprobantes pendientes al abrir o cerrar caja y antes de registrar ventas.</span></span></label>}
      <button type="button" disabled={loading || saving || loadError} onClick={() => void save()} className="rounded-lg bg-[#B23636] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#942c2c] disabled:opacity-50">{saving ? "Guardando..." : "Guardar"}</button>
    </div>
  </div>;
}
