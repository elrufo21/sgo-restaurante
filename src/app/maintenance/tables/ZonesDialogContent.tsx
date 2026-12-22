import { useRef, useState } from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from "@mui/material";
import { Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { useDialogStore } from "@/app/store/dialog.store";
import { API_BASE_URL } from "@/shared/config/api";
import { apiRequest } from "@/shared/helpers/apiRequest";
import { toast } from "@/shared/ui/toast";

export type Zone = { id: number; nombre: string };

type Props = {
  initialZones: Zone[];
  onSaved: (zone: Zone, previousName?: string) => Promise<void>;
  onDeleted: (zone: Zone) => void;
};

export default function ZonesDialogContent({ initialZones, onSaved, onDeleted }: Props) {
  const closeDialog = useDialogStore((state) => state.closeDialog);
  const [zones, setZones] = useState(initialZones);
  const [tab, setTab] = useState<"list" | "form">("form");
  const [editing, setEditing] = useState<Zone | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<Zone | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const savingRef = useRef(false);

  const openForm = (zone?: Zone) => {
    setEditing(zone ?? null);
    setName(zone?.nombre ?? "");
    setError("");
    setTab("form");
    window.requestAnimationFrame(() => inputRef.current?.focus());
  };

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (savingRef.current) return;
    const nombre = name.trim().toLocaleUpperCase("es-PE");
    if (!nombre || nombre.length > 20 || nombre.includes("|")) {
      setError("Ingresa un nombre de hasta 20 caracteres.");
      inputRef.current?.focus();
      return;
    }
    if (zones.some((zone) => zone.id !== editing?.id && zone.nombre.trim().toLocaleUpperCase("es-PE") === nombre)) {
      setError("Ya existe una zona con ese nombre.");
      inputRef.current?.focus();
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError("");
    try {
      const response = await apiRequest<unknown>({
        url: `${API_BASE_URL}/Mesa/zonas${editing ? `/${editing.id}` : ""}`,
        method: editing ? "PUT" : "POST",
        data: { nombre },
        fallback: null,
      });
      if (!response || typeof response !== "object" || !("id" in response) || !("nombre" in response) || typeof response.id !== "number" || typeof response.nombre !== "string") {
        setError("No se pudo guardar la zona. Verifica si ya existe y vuelve a intentarlo.");
        inputRef.current?.focus();
        return;
      }
      const saved: Zone = { id: response.id, nombre: response.nombre };
      setZones((current) => [...current.filter((zone) => zone.id !== saved.id), saved].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")));
      await onSaved(saved, editing?.nombre);
      toast.success(editing ? "Zona actualizada." : "Zona agregada.");
      closeDialog();
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    try {
      const response = await apiRequest<unknown>({ url: `${API_BASE_URL}/Mesa/zonas/${deleting.id}`, method: "DELETE", fallback: null });
      if (!response || typeof response !== "object" || !("ok" in response) || response.ok !== true) {
        toast.error("No se pudo eliminar la zona. Verifica que no tenga mesas asociadas.");
        return;
      }
      setZones((current) => current.filter((zone) => zone.id !== deleting.id));
      onDeleted(deleting);
      setDeleting(null);
      toast.success("Zona eliminada.");
    } finally { setDeleteBusy(false); }
  };

  return (
    <div className="flex max-h-[70dvh] min-h-[24rem] flex-col overflow-hidden bg-white">
      <Dialog open={!!deleting} onClose={() => { if (!deleteBusy) setDeleting(null); }} maxWidth="xs" fullWidth>
        <DialogTitle>Eliminar zona</DialogTitle>
        <DialogContent>¿Deseas eliminar la zona <strong>{deleting?.nombre}</strong>?</DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleting(null)} disabled={deleteBusy}>Cancelar</Button>
          <Button onClick={() => void confirmDelete()} disabled={deleteBusy} color="error">Eliminar</Button>
        </DialogActions>
      </Dialog>
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#B23636] p-3 text-white">
        <div className="flex rounded-md bg-white/10 p-1">
          <button type="button" onClick={() => setTab("list")} className={`rounded-md px-4 py-2 text-sm font-semibold ${tab === "list" ? "bg-white text-slate-700" : "hover:bg-white/10"}`}>Zonas</button>
          <button type="button" onClick={() => { if (tab !== "form") openForm(); }} className={`rounded-md px-4 py-2 text-sm font-semibold ${tab === "form" ? "bg-red-700" : "hover:bg-white/10"}`}>Formulario</button>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => openForm()} className="inline-flex h-9 items-center gap-1 rounded-md bg-white/10 px-3 text-sm font-semibold hover:bg-white/20"><Plus size={16} /> Nuevo</button>
          {tab === "form" && <button type="submit" form="zone-form" disabled={saving} className="inline-flex h-9 items-center gap-1 rounded-md bg-red-700 px-3 text-sm font-semibold disabled:opacity-50"><Save size={16} /> {saving ? "Guardando..." : "Guardar"}</button>}
          <button type="button" onClick={closeDialog} disabled={saving || deleteBusy} aria-label="Cerrar" title="Cerrar" className="inline-flex h-9 w-9 items-center justify-center rounded-md bg-white/10 hover:bg-white/20 disabled:opacity-50"><X size={18} /></button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-4 sm:p-6">
        {tab === "list" ? <div className="overflow-hidden rounded-lg border border-slate-200">
          <table className="w-full text-sm"><thead className="bg-slate-100 text-left text-slate-600"><tr><th className="px-3 py-2">Zona</th><th className="px-3 py-2 text-right">Acciones</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{zones.length === 0 ? <tr><td colSpan={2} className="px-3 py-6 text-center text-slate-500">No hay zonas registradas.</td></tr> : zones.map((zone) => <tr key={zone.id}><td className="px-3 py-2">{zone.nombre}</td><td className="px-3 py-2 text-right"><button type="button" onClick={() => openForm(zone)} aria-label={`Editar zona ${zone.nombre}`} title="Editar" className="rounded-md p-2 text-blue-700 hover:bg-blue-50"><Pencil size={17} /></button><button type="button" onClick={() => setDeleting(zone)} aria-label={`Eliminar zona ${zone.nombre}`} title="Eliminar" className="rounded-md p-2 text-red-700 hover:bg-red-50"><Trash2 size={17} /></button></td></tr>)}</tbody>
          </table>
          <p className="border-t border-slate-200 px-3 py-2 text-xs text-slate-500">Solo se pueden eliminar zonas sin mesas asociadas.</p>
        </div> : <form id="zone-form" onSubmit={(event) => void save(event)} noValidate className="max-w-md space-y-2">
          <label htmlFor="nombre-zona" className="block text-sm font-semibold text-slate-700">{editing ? "Editar zona" : "Nombre de la zona"}</label>
          <input ref={inputRef} autoFocus id="nombre-zona" value={name} onChange={(event) => { setName(event.target.value.toLocaleUpperCase("es-PE")); setError(""); }} maxLength={20} aria-invalid={!!error} aria-describedby={error ? "zona-error" : undefined} placeholder="Ej: PRIMER PISO" className="h-11 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
          {error && <p id="zona-error" role="alert" className="text-sm text-red-700">{error}</p>}
          {editing && <p className="text-xs text-slate-500">El cambio también se aplicará a las mesas de esta zona.</p>}
        </form>}
      </div>
    </div>
  );
}
