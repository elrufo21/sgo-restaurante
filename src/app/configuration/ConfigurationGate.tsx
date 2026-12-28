import { useEffect, useState, type FormEvent } from "react";
import { LockKeyhole } from "lucide-react";
import { Outlet, useNavigate } from "react-router";
import { buildApiUrl } from "@/shared/config/api";
import { apiRequest } from "@/shared/helpers/apiRequest";
import { setConfigurationAccess } from "./configurationAccess";

export default function ConfigurationGate() {
  const [unlocked, setUnlocked] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  useEffect(() => () => setConfigurationAccess(null), []);
  useEffect(() => {
    if (!unlocked) return;
    const timer = window.setTimeout(() => { setConfigurationAccess(null); setUnlocked(false); }, 15 * 60 * 1000);
    return () => window.clearTimeout(timer);
  }, [unlocked]);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!password || loading) return;
    setLoading(true); setError("");
    const response = await apiRequest<unknown>({ url: buildApiUrl("/configuracion-acceso"), method: "POST", data: { clave: password }, fallback: null });
    setPassword(""); setLoading(false);
    if (response && typeof response === "object" && "token" in response && typeof response.token === "string") {
      setConfigurationAccess(response.token); setUnlocked(true);
    } else {
      const status = (response as { response?: { status?: number } } | null)?.response?.status;
      setError(status === 429 ? "Demasiados intentos. Espera un minuto y vuelve a intentarlo." : status === 400 ? "Contraseña incorrecta." : "No se pudo verificar la contraseña. Inténtalo nuevamente.");
    }
  };
  if (unlocked) return <Outlet />;
  return <div className="mx-auto mt-8 max-w-md px-4"><form onSubmit={submit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
    <div className="flex items-center gap-3"><span className="rounded-xl bg-red-50 p-3 text-[#B23636]"><LockKeyhole size={22} /></span><div><h2 className="text-lg font-semibold text-slate-900">Acceso a configuración</h2><p className="text-sm text-slate-500">Ingresa la contraseña de desarrollador.</p></div></div>
    <label className="block text-sm font-medium text-slate-700" htmlFor="developer-password">Contraseña</label>
    <input id="developer-password" type="password" autoFocus autoComplete="off" value={password} onChange={e => setPassword(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-[#B23636]" />
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <div className="flex justify-end gap-2"><button type="button" onClick={() => navigate("/sales/tables")} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancelar</button><button disabled={loading || !password} className="rounded-lg bg-[#B23636] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{loading ? "Verificando..." : "Ingresar"}</button></div>
  </form></div>;
}
