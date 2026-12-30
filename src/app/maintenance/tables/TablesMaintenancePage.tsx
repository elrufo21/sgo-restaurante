import { useEffect, useMemo, useRef, useState } from "react";
import { Trash2, Plus } from "lucide-react";
import { BackArrowButton } from "@/components/common/BackArrowButton";
import { toast } from "@/shared/ui/toast";
import { useTablesStore } from "@/app/tables/store/tables.store";
import type { TableStatus } from "@/app/tables/types/table";
import { API_BASE_URL } from "@/shared/config/api";
import { apiRequest } from "@/shared/helpers/apiRequest";
import { useDialogStore } from "@/app/store/dialog.store";
import ZonesDialogContent from "@/app/maintenance/tables/ZonesDialogContent";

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
  const zoneRef = useRef<HTMLSelectElement>(null);
  const startNumberRef = useRef<HTMLInputElement>(null);
  const quantityRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [startNumberError, setStartNumberError] = useState(false);
  const [quantityError, setQuantityError] = useState(false);

  const [zone, setZone] = useState("");
  const [zones, setZones] = useState<{ id: number; nombre: string }[]>([]);
  const [zonesLoading, setZonesLoading] = useState(true);
  const [zonesError, setZonesError] = useState(false);
  const openDialog = useDialogStore((state) => state.openDialog);
  const [startNumber, setStartNumber] = useState("");
  const [quantity, setQuantity] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<number>>(() => new Set());

  useEffect(() => {
    void fetchTables({ page: 1, pageSize: 100 });
  }, [fetchTables]);

  const loadZones = async () => {
    setZonesLoading(true);
    const result = await apiRequest<unknown>({
      url: `${API_BASE_URL}/Mesa/zonas`,
      fallback: null,
    });
    if (
      !Array.isArray(result) ||
      result.some(
        (item) =>
          !item ||
          typeof item.id !== "number" ||
          typeof item.nombre !== "string",
      )
    ) {
      setZonesError(true);
      setZonesLoading(false);
      return;
    }
    setZones(result);
    setZone((current) =>
      result.some((item) => item.nombre === current) ? current : "",
    );
    setZonesError(false);
    setZonesLoading(false);
  };

  useEffect(() => {
    void loadZones();
  }, []);

  const openZones = () => {
    openDialog({
      title: "",
      hideCancelButton: true,
      disableBackdropClose: true,
      maxWidth: "md",
      content: (
        <ZonesDialogContent
          initialZones={zones}
          onSaved={async (saved, previousName) => {
            setZones((current) =>
              [...current.filter((item) => item.id !== saved.id), saved].sort(
                (a, b) => a.nombre.localeCompare(b.nombre, "es"),
              ),
            );
            setZone((current) =>
              !previousName || current === previousName
                ? saved.nombre
                : current,
            );
            if (
              previousName &&
              !(await fetchTables({ page: 1, pageSize: 100 }))
            )
              toast.error(
                "La zona se guardó, pero no se pudo actualizar la lista de mesas.",
              );
          }}
          onDeleted={(deleted) => {
            setZones((current) =>
              current.filter((item) => item.id !== deleted.id),
            );
            setZone((current) => (current === deleted.nombre ? "" : current));
          }}
        />
      ),
    });
  };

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

  const selectedVisible = visibleTables.filter((table) =>
    selected.has(table.id),
  );
  const allVisibleSelected =
    visibleTables.length > 0 && selectedVisible.length === visibleTables.length;

  const toggleVisible = () => {
    setSelected((current) => {
      const next = new Set(current);
      visibleTables.forEach((table) =>
        allVisibleSelected ? next.delete(table.id) : next.add(table.id),
      );
      return next;
    });
  };

  const confirmDeleteTables = (items: typeof visibleTables) => {
    if (items.length === 0) return;
    if (items.length > 1000) {
      toast.error("Selecciona hasta 1000 mesas por operación.");
      return;
    }
    const ids = items.map((table) => table.id);
    openDialog({
      title: items.length === 1 ? "Eliminar mesa" : "Eliminar mesas",
      content: (
        <p>
          ¿Deseas eliminar{" "}
          {items.length === 1 ? (
            <strong>{items[0].code}</strong>
          ) : (
            <strong>{items.length} mesas seleccionadas</strong>
          )}
          ? Las mesas ocupadas, reservadas o con pedidos asociados se
          conservarán.
        </p>
      ),
      confirmText: "Eliminar",
      cancelText: "Cancelar",
      onConfirm: async () => {
        const response = await apiRequest<unknown>({
          url: `${API_BASE_URL}/Mesa/eliminar-lote`,
          method: "POST",
          data: { ids },
          fallback: null,
        });
        if (
          !response ||
          typeof response !== "object" ||
          !("eliminadas" in response) ||
          !("omitidas" in response) ||
          !Array.isArray(response.eliminadas) ||
          !Array.isArray(response.omitidas)
        ) {
          toast.error(
            "No se pudieron eliminar las mesas. Actualiza el listado antes de intentarlo de nuevo.",
          );
          return false;
        }
        const removed = response.eliminadas as number[];
        const skipped = response.omitidas as number[];
        setSelected((current) => {
          const next = new Set(current);
          removed.forEach((id) => next.delete(id));
          return next;
        });
        const refreshed = await fetchTables({ page: 1, pageSize: 100 });
        if (removed.length)
          toast.success(
            `Se eliminaron ${removed.length} ${removed.length === 1 ? "mesa" : "mesas"}.`,
          );
        if (skipped.length)
          toast.error(
            `No se eliminaron ${skipped.length} ${skipped.length === 1 ? "mesa" : "mesas"}: pueden estar ocupadas, reservadas, vinculadas a pedidos o ya no existir.`,
          );
        if (!refreshed)
          toast.error("No se pudo actualizar el listado de mesas.");
      },
    });
  };

  const creationPreview = useMemo(() => {
    const start = Number(startNumber);
    const count = Number(quantity);
    if (
      !/^\d+$/.test(startNumber.trim()) ||
      !Number.isInteger(start) ||
      start < 1 ||
      start > 2147483527 ||
      !/^\d+$/.test(quantity.trim()) ||
      !Number.isInteger(count) ||
      count < 1 ||
      count > 120
    )
      return "—";
    const end = start + count - 1;
    return `MESA ${String(start).padStart(2, "0")} ... MESA ${String(end).padStart(2, "0")}`;
  }, [quantity, startNumber]);

  const handleCreateBatch = async () => {
    if (savingRef.current) return;
    if (!zones.some((item) => item.nombre === zone)) {
      toast.error("Selecciona una zona válida.");
      zoneRef.current?.focus();
      return;
    }
    const parsedStart = Number(startNumber);
    if (
      !/^\d+$/.test(startNumber.trim()) ||
      !Number.isInteger(parsedStart) ||
      parsedStart < 1 ||
      parsedStart > 2147483527
    ) {
      setStartNumberError(true);
      toast.error("Ingresa un número inicial válido.");
      startNumberRef.current?.focus();
      return;
    }
    setStartNumberError(false);
    const parsedQuantity = Number(quantity);
    if (
      !/^\d+$/.test(quantity.trim()) ||
      !Number.isInteger(parsedQuantity) ||
      parsedQuantity < 1 ||
      parsedQuantity > 120
    ) {
      setQuantityError(true);
      toast.error("Ingresa una cantidad de mesas entre 1 y 120.");
      quantityRef.current?.focus();
      return;
    }
    setQuantityError(false);

    savingRef.current = true;
    setSaving(true);
    try {
      const response = await apiRequest<unknown>({
        url: `${API_BASE_URL}/Mesa/lote`,
        method: "POST",
        data: {
          zona: zone.trim(),
          numeroInicial: parsedStart,
          cantidad: parsedQuantity,
        },
        fallback: null,
      });
      if (
        !response ||
        typeof response !== "object" ||
        !("creadas" in response) ||
        !("omitidas" in response)
      ) {
        toast.error(
          "No se pudo confirmar el registro. Actualiza el listado antes de volver a intentarlo.",
        );
        return;
      }
      const { creadas, omitidas } = response as {
        creadas: number;
        omitidas: number;
      };
      if (
        !Number.isInteger(creadas) ||
        !Number.isInteger(omitidas) ||
        creadas + omitidas !== parsedQuantity
      ) {
        toast.error(
          "No se pudo confirmar el registro. Actualiza el listado antes de volver a intentarlo.",
        );
        return;
      }
      if (creadas > 0) {
        setStartNumber("");
        setQuantity("");
        setStartNumberError(false);
        setQuantityError(false);
        startNumberRef.current?.focus();
      }
      const refreshed = await fetchTables({ page: 1, pageSize: 100 });
      if (!creadas) toast.error("Las mesas indicadas ya existen.");
      else if (omitidas)
        toast.success(`Se crearon ${creadas} mesas; ${omitidas} ya existían.`);
      else toast.success(`Se crearon ${creadas} mesas correctamente.`);
      if (!refreshed)
        toast.error(
          "Las mesas se guardaron, pero no se pudo actualizar el listado.",
        );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-2 lg:grid-cols-[auto_repeat(3,minmax(0,1fr))_auto]">
          <BackArrowButton
            fallbackTo="/maintenance"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 transition-colors hover:bg-slate-100"
          />
          <div className="space-y-1">
            <label
              htmlFor="zona-mesa"
              className="text-xs font-semibold text-slate-700"
            >
              Zona
            </label>
            <div className="flex gap-2">
              <select
                ref={zoneRef}
                id="zona-mesa"
                value={zone}
                onChange={(event) => {
                  const nextZone = event.target.value;
                  setZone(nextZone);
                  if (nextZone) startNumberRef.current?.focus();
                }}
                disabled={zonesLoading || zonesError}
                className="h-11 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 disabled:opacity-50"
              >
                <option value="">
                  {zonesLoading ? "Cargando zonas..." : "Selecciona una zona"}
                </option>
                {zones.map((item) => (
                  <option key={item.id} value={item.nombre}>
                    {item.nombre}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={openZones}
                disabled={zonesLoading || zonesError}
                aria-label="Administrar zonas"
                title="Administrar zonas"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 text-slate-700"
              >
                <Plus className="h-5 w-5" />
              </button>
            </div>
          </div>
          <label className="space-y-1">
            <span className="text-xs font-semibold text-slate-700">
              Número inicial
            </span>
            <input
              ref={startNumberRef}
              type="number"
              min={1}
              step={1}
              aria-invalid={startNumberError}
              data-no-uppercase="true"
              value={startNumber}
              onChange={(event) => {
                setStartNumber(event.target.value);
                setStartNumberError(false);
              }}
              onKeyDown={(event) => {
                if ((event.key === "Enter" || event.key === "ArrowRight") && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  quantityRef.current?.focus();
                }
              }}
              className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none ring-[#96312a]/30 transition focus:border-[#96312a] focus:ring-2"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold text-slate-700">
              Cantidad de mesas
            </span>
            <input
              ref={quantityRef}
              type="number"
              min={1}
              max={120}
              step={1}
              aria-invalid={quantityError}
              data-no-uppercase="true"
              value={quantity}
              onChange={(event) => {
                setQuantity(event.target.value);
                setQuantityError(false);
              }}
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

        {zonesError && (
          <p role="alert" className="mt-3 text-sm text-red-700">
            No se pudieron cargar las zonas.{" "}
            <button
              type="button"
              className="underline"
              onClick={() => void loadZones()}
            >
              Reintentar
            </button>
          </p>
        )}
        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
          <span className="font-semibold">Rango:</span> {creationPreview} ·{" "}
          <span className="font-semibold">Zona:</span> {zone || "-"} ·{" "}
          <span className="font-semibold">Estado:</span>{" "}
          {STATUS_LABEL.DISPONIBLE}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <input
            type="text"
            data-no-uppercase="true"
            aria-label="Buscar mesa o zona"
            placeholder="Buscar mesa o zona"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setSelected(new Set());
            }}
            className="h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-800 outline-none ring-[#96312a]/30 transition focus:border-[#96312a] focus:ring-2 sm:w-64 sm:text-sm"
          />
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={allVisibleSelected}
                disabled={visibleTables.length === 0}
                onChange={toggleVisible}
                className="h-4 w-4 rounded border-slate-300"
              />
              Seleccionar todo
            </label>
            <button
              type="button"
              onClick={() => confirmDeleteTables(selectedVisible)}
              disabled={selectedVisible.length === 0}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#96312a] px-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" /> Eliminar
              {selectedVisible.length > 0 ? ` (${selectedVisible.length})` : ""}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="w-10 px-3 py-2">
                  <span className="sr-only">Seleccionar</span>
                </th>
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
                  <td className="px-3 py-4 text-sm text-slate-500" colSpan={5}>
                    No hay mesas registradas para este filtro.
                  </td>
                </tr>
              ) : (
                visibleTables.map((table) => (
                  <tr key={table.id}>
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        aria-label={`Seleccionar ${table.code}`}
                        checked={selected.has(table.id)}
                        onChange={(event) => {
                          const checked = event.target.checked;
                          setSelected((current) => {
                            const next = new Set(current);
                            if (checked) next.add(table.id);
                            else next.delete(table.id);
                            return next;
                          });
                        }}
                        className="h-4 w-4 rounded border-slate-300"
                      />
                    </td>
                    <td className="px-3 py-2 text-sm font-semibold text-slate-800">
                      {table.code}
                    </td>
                    <td className="px-3 py-2 text-sm text-slate-700">
                      {table.zone}
                    </td>
                    <td className="px-3 py-2 text-sm text-slate-700">
                      {STATUS_LABEL[table.status]}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => confirmDeleteTables([table])}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 bg-white text-red-700 hover:bg-red-50"
                        title={`Eliminar mesa ${table.code}`}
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
