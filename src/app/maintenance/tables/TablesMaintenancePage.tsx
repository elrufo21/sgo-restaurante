import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { Armchair, Eye, Trash2 } from "lucide-react";
import { BackArrowButton } from "@/components/common/BackArrowButton";
import { toast } from "@/shared/ui/toast";
import { useTablesStore } from "@/app/tables/store/tables.store";
import type { TableStatus } from "@/app/tables/types/table";
import { API_BASE_URL } from "@/shared/config/api";
import { apiRequest } from "@/shared/helpers/apiRequest";

const STATUS_LABEL: Record<TableStatus, string> = {
  DISPONIBLE: "Vacia",
  OCUPADA: "Ocupada",
  RESERVADA: "Reservada",
};

const byTableCode = (a: string, b: string) =>
  a.localeCompare(b, "es", { numeric: true });

export default function TablesMaintenancePage() {
  const tables = useTablesStore((state) => state.tables);
  const fetchTables = useTablesStore((state) => state.fetchTables);
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);

  const [zone, setZone] = useState("Salon principal");
  const [prefix, setPrefix] = useState("M");
  const [startNumber, setStartNumber] = useState("1");
  const [quantity, setQuantity] = useState("5");
  const [search, setSearch] = useState("");

  useEffect(() => {
    void fetchTables({ page: 1, pageSize: 100 });
  }, [fetchTables]);

  const sortedTables = useMemo(
    () => [...tables].sort((a, b) => byTableCode(a.code, b.code)),
    [tables],
  );

  const visibleTables = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    if (!normalized) return sortedTables;
    return sortedTables.filter((table) =>
      [table.code, table.zone].join(" ").toLowerCase().includes(normalized),
    );
  }, [search, sortedTables]);

  const creationPreview = useMemo(() => {
    const safePrefix = prefix.trim().toUpperCase() || "M";
    const start = Math.max(1, Number(startNumber) || 1);
    const count = Math.max(1, Number(quantity) || 1);
    const end = start + count - 1;
    return `${safePrefix}-${String(start).padStart(2, "0")} ... ${safePrefix}-${String(
      end,
    ).padStart(2, "0")}`;
  }, [prefix, quantity, startNumber]);

  const handleCreateBatch = async () => {
    if (savingRef.current) return;
    const parsedQuantity = Math.max(1, Math.trunc(Number(quantity) || 1));
    if (parsedQuantity > 120) {
      toast.error("Por seguridad, crea maximo 120 mesas por lote.");
      return;
    }

    if (!zone.trim() || zone.trim().length > 20 || !prefix.trim() || prefix.trim().length > 38 || /[|]/.test(zone + prefix)) {
      toast.error("Ingresa una zona de hasta 20 caracteres y un prefijo válido.");
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      const response = await apiRequest<unknown>({
        url: `${API_BASE_URL}/Mesa/lote`, method: "POST",
        data: { zona: zone.trim(), prefijo: prefix.trim(), numeroInicial: Math.max(1, Math.trunc(Number(startNumber) || 1)), cantidad: parsedQuantity },
        fallback: null,
      });
      if (!response || typeof response !== "object" || !("creadas" in response) || !("omitidas" in response)) {
        toast.error("No se pudo confirmar el registro. Actualiza el listado antes de volver a intentarlo.");
        return;
      }
      const { creadas, omitidas } = response as { creadas: number; omitidas: number };
      if (!Number.isInteger(creadas) || !Number.isInteger(omitidas) || creadas + omitidas !== parsedQuantity) {
        toast.error("No se pudo confirmar el registro. Actualiza el listado antes de volver a intentarlo.");
        return;
      }
      const refreshed = await fetchTables({ page: 1, pageSize: 100 });
      if (!creadas) toast.error("Las mesas indicadas ya existen.");
      else if (omitidas) toast.success(`Se crearon ${creadas} mesas; ${omitidas} ya existían.`);
      else toast.success(`Se crearon ${creadas} mesas correctamente.`);
      if (!refreshed) toast.error("Las mesas se guardaron, pero no se pudo actualizar el listado.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-2 lg:grid-cols-[auto_repeat(4,minmax(0,1fr))_auto]">
          <BackArrowButton
            fallbackTo="/maintenance"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 transition-colors hover:bg-slate-100"
          />
          <label className="space-y-1">
            <span className="text-xs font-semibold text-slate-700">Zona</span>
            <input
              type="text"
              maxLength={20}
              data-no-uppercase="true"
              placeholder="Ej: Salon principal"
              value={zone}
              onChange={(event) => setZone(event.target.value)}
              className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none ring-[#96312a]/30 transition focus:border-[#96312a] focus:ring-2"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold text-slate-700">Prefijo</span>
            <input
              type="text"
              maxLength={38}
              data-no-uppercase="true"
              placeholder="Ej: M"
              value={prefix}
              onChange={(event) => setPrefix(event.target.value)}
              className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none ring-[#96312a]/30 transition focus:border-[#96312a] focus:ring-2"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold text-slate-700">
              Número inicial
            </span>
            <input
              type="number"
              min={1}
              data-no-uppercase="true"
              placeholder="Ej: 1"
              value={startNumber}
              onChange={(event) => setStartNumber(event.target.value)}
              className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none ring-[#96312a]/30 transition focus:border-[#96312a] focus:ring-2"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold text-slate-700">
              Cantidad de mesas
            </span>
            <input
              type="number"
              min={1}
              max={120}
              data-no-uppercase="true"
              placeholder="Ej: 10"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none ring-[#96312a]/30 transition focus:border-[#96312a] focus:ring-2"
            />
          </label>
          <button
            type="button"
            onClick={handleCreateBatch}
            disabled={saving}
            className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#96312a] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#842a23] disabled:opacity-50 lg:w-auto"
          >
            {saving ? "Guardando..." : "Crear mesas"}
          </button>
        </div>

        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
          <span className="font-semibold">Rango:</span> {creationPreview} ·{" "}
          <span className="font-semibold">Zona:</span> {zone || "-"} ·{" "}
          <span className="font-semibold">Estado:</span> {STATUS_LABEL.DISPONIBLE}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="inline-flex items-center gap-2 text-base font-semibold text-slate-900">
            <Armchair className="h-4 w-4 text-slate-700" />
            Mesas registradas ({visibleTables.length})
          </h2>
          <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto">
            <input
              type="text"
              data-no-uppercase="true"
              placeholder="Buscar mesa o zona"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-800 outline-none ring-[#96312a]/30 transition focus:border-[#96312a] focus:ring-2 sm:w-52 sm:text-sm"
            />
            <Link
              to="/sales/tables"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100"
            >
              <Eye className="h-4 w-4" />
              Ver modulo de mesas
            </Link>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Mesa
                </th>
                <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Zona
                </th>
                <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Estado
                </th>
                <th className="px-3 py-2 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Acción
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {visibleTables.length === 0 ? (
                <tr>
                  <td className="px-3 py-4 text-sm text-slate-500" colSpan={4}>
                    No hay mesas registradas para este filtro.
                  </td>
                </tr>
              ) : (
                visibleTables.map((table) => (
                  <tr key={table.id}>
                    <td className="px-3 py-2 text-sm font-semibold text-slate-800">
                      {table.code}
                    </td>
                    <td className="px-3 py-2 text-sm text-slate-700">{table.zone}</td>
                    <td className="px-3 py-2 text-sm text-slate-700">
                      {STATUS_LABEL[table.status]}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        disabled
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed"
                        title="La eliminación en base de datos aún no está disponible"
                        aria-label={`Eliminar mesa ${table.code} no disponible`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
