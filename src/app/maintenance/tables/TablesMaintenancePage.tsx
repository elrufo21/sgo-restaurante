import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { Armchair, Eye, Plus, Trash2 } from "lucide-react";
import { BackArrowButton } from "@/components/common/BackArrowButton";
import { toast } from "@/shared/ui/toast";
import { useTablesStore } from "@/app/tables/store/tables.store";
import type { TableStatus } from "@/app/tables/types/table";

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
  const createTablesBatch = useTablesStore((state) => state.createTablesBatch);
  const deleteTable = useTablesStore((state) => state.deleteTable);

  const [zone, setZone] = useState("Salon principal");
  const [prefix, setPrefix] = useState("M");
  const [startNumber, setStartNumber] = useState("1");
  const [quantity, setQuantity] = useState("5");
  const [status, setStatus] = useState<TableStatus>("DISPONIBLE");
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

  const handleCreateBatch = () => {
    const parsedQuantity = Math.max(1, Math.trunc(Number(quantity) || 1));
    if (parsedQuantity > 120) {
      toast.error("Por seguridad, crea maximo 120 mesas por lote.");
      return;
    }

    const result = createTablesBatch({
      zone,
      prefix,
      startNumber: Math.max(1, Math.trunc(Number(startNumber) || 1)),
      quantity: parsedQuantity,
      status,
      padLength: 2,
    });

    if (result.created === 0) {
      toast.error("No se creo ninguna mesa. Revisa prefijo y numeracion.");
      return;
    }

    if (result.skipped > 0) {
      toast.success(
        `Se crearon ${result.created} mesas. ${result.skipped} ya existian y fueron omitidas.`,
      );
      return;
    }

    toast.success(`Se crearon ${result.created} mesas correctamente.`);
  };

  const handleDeleteTable = (tableId: number, code: string) => {
    deleteTable(tableId);
    toast.success(`Mesa ${code} eliminada del mantenimiento.`);
  };

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <BackArrowButton
            fallbackTo="/maintenance"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 transition-colors hover:bg-slate-100"
          />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#B23636]">
              Mantenimiento
            </p>
            <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">
              Mesas
            </h1>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center gap-2">
          <Plus className="h-4 w-4 text-[#96312a]" />
          <h2 className="text-base font-semibold text-slate-900">
            Crear mesas en lote
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1">
            <span className="text-xs font-semibold text-slate-700">Zona</span>
            <input
              type="text"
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
        </div>

        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
          <label className="space-y-1">
            <span className="text-xs font-semibold text-slate-700">
              Estado inicial
            </span>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value as TableStatus)}
              className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none ring-[#96312a]/30 transition focus:border-[#96312a] focus:ring-2"
            >
              <option value="DISPONIBLE">Vacia</option>
              <option value="RESERVADA">Reservada</option>
              <option value="OCUPADA">Ocupada</option>
            </select>
          </label>
          <div className="flex items-end">
            <button
              type="button"
              onClick={handleCreateBatch}
              className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#96312a] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#842a23] sm:w-auto"
            >
              Crear mesas
            </button>
          </div>
        </div>

        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
          <span className="font-semibold">Rango:</span> {creationPreview} ·{" "}
          <span className="font-semibold">Zona:</span> {zone || "-"} ·{" "}
          <span className="font-semibold">Estado:</span> {STATUS_LABEL[status]}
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
                        onClick={() => handleDeleteTable(table.id, table.code)}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-700 transition-colors hover:bg-red-100"
                        title="Eliminar mesa"
                        aria-label={`Eliminar mesa ${table.code}`}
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
