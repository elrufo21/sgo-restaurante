import { useEffect, useMemo, useState } from "react";
import { ChefHat, RefreshCw, Search, Timer } from "lucide-react";
import { buildApiUrl } from "@/shared/config/api";
import { apiRequest } from "@/shared/helpers/apiRequest";
import { toast } from "@/shared/ui/toast";

type KitchenOrderDetailApi = {
  detalleId?: unknown;
  idProducto?: unknown;
  productoNombre?: unknown;
  cantidad?: unknown;
  precioUnitario?: unknown;
  importe?: unknown;
  estadoDetalle?: unknown;
};

type KitchenOrderApi = {
  idMesa?: unknown;
  nroMesa?: unknown;
  estadoMesa?: unknown;
  idOrden?: unknown;
  estadoOrden?: unknown;
  usuario?: unknown;
  fechaOrden?: unknown;
  total?: unknown;
  observaciones?: unknown;
  detalles?: unknown;
};

type KitchenOrderDetail = {
  id: string;
  detalleId: number;
  idProducto: number;
  productoNombre: string;
  cantidad: number;
  precioUnitario: number;
  importe: number;
  estadoDetalle: string;
};

type KitchenOrder = {
  idMesa: number;
  nroMesa: string;
  estadoMesa: string;
  idOrden: number;
  estadoOrden: string;
  usuario: string;
  fechaOrden: string;
  total: number;
  observaciones: string;
  detalles: KitchenOrderDetail[];
};

type MesaFilter = "TODAS" | "OCUPADA" | "RESERVADA" | "DISPONIBLE";
type KitchenOrderState = "REGISTRADO" | "EN_PREPARACION" | "TERMINADO";

const URGENT_MINUTES = 20;
const KITCHEN_ACTIVE_STATES = "REGISTRADO,EN_PREPARACION";

const ORDER_STATE_TONE: Record<string, string> = {
  REGISTRADO: "bg-amber-100 text-amber-800",
  EN_PREPARACION: "bg-blue-100 text-blue-800",
  TERMINADO: "bg-emerald-100 text-emerald-800",
};

const DETAIL_STATE_TONE: Record<string, string> = {
  PENDIENTE: "bg-amber-100 text-amber-800",
  EN_PREPARACION: "bg-blue-100 text-blue-800",
  TERMINADO: "bg-emerald-100 text-emerald-800",
};

const toPositiveInt = (value: unknown, fallback = 0) => {
  const numeric = Number(value);
  const parsed = Math.trunc(numeric);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const toNonNegativeNumber = (value: unknown, fallback = 0) => {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric >= 0 ? numeric : fallback;
};

const toDecimal = (value: unknown, fallback = 0) => {
  const raw = String(value ?? "").trim();
  if (!raw) return fallback;

  const normalized = raw.replace(/[^\d,.-]/g, "").replace(",", ".");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const normalizeText = (value: unknown, fallback = "") => {
  const text = String(value ?? "").trim();
  return text || fallback;
};

const normalizeStateKey = (value: unknown) =>
  String(value ?? "")
    .trim()
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\s-]+/g, "_");

const canonicalOrderState = (
  value: unknown,
): KitchenOrderState | "DESCONOCIDO" => {
  const normalized = normalizeStateKey(value);
  if (normalized === "REGISTRADO") return "REGISTRADO";
  if (normalized === "EN_PREPARACION") return "EN_PREPARACION";
  if (normalized === "TERMINADO") return "TERMINADO";
  return "DESCONOCIDO";
};

const formatOrderStateLabel = (state: string) =>
  state === "DESCONOCIDO" ? "DESCONOCIDO" : state.replace(/_/g, " ");

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object";

const isAxiosLikeError = (value: unknown): boolean => {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    Boolean(record.isAxiosError) || ("response" in record && "config" in record)
  );
};

const parseKitchenOrdersPayload = (payload: unknown): KitchenOrderApi[] => {
  if (Array.isArray(payload)) return payload as KitchenOrderApi[];
  if (!isRecord(payload)) return [];

  const arrayCandidate = Object.values(payload).find(Array.isArray);
  return Array.isArray(arrayCandidate)
    ? (arrayCandidate as KitchenOrderApi[])
    : [];
};

const parseKitchenOrderDetails = (payload: unknown): KitchenOrderDetail[] => {
  if (!Array.isArray(payload)) return [];

  return payload
    .map((item, index) => {
      if (!isRecord(item)) return null;
      const detail = item as KitchenOrderDetailApi;
      const detalleId = toPositiveInt(detail.detalleId, 0);
      const idProducto = toPositiveInt(detail.idProducto, 0);
      const cantidad = toDecimal(detail.cantidad, 0);
      const precioUnitario = toDecimal(detail.precioUnitario, 0);
      const importeFromApi = toDecimal(detail.importe, 0);
      const importe = Number(
        (importeFromApi > 0
          ? importeFromApi
          : cantidad * precioUnitario
        ).toFixed(2),
      );
      const stableId = detalleId || idProducto || index + 1;

      return {
        id: `DET-${stableId}`,
        detalleId,
        idProducto,
        productoNombre: normalizeText(
          detail.productoNombre,
          `ITEM ${stableId}`,
        ),
        cantidad: Number(cantidad.toFixed(3)),
        precioUnitario: Number(precioUnitario.toFixed(2)),
        importe,
        estadoDetalle: normalizeText(detail.estadoDetalle, "PENDIENTE"),
      };
    })
    .filter((row): row is KitchenOrderDetail => Boolean(row));
};

const mapKitchenOrder = (item: KitchenOrderApi): KitchenOrder | null => {
  const idOrden = toPositiveInt(item.idOrden, 0);
  const idMesa = toPositiveInt(item.idMesa, 0);
  if (!idOrden || !idMesa) return null;

  return {
    idMesa,
    nroMesa: normalizeText(item.nroMesa, String(idMesa)),
    estadoMesa: normalizeText(item.estadoMesa, "OCUPADA"),
    idOrden,
    estadoOrden: canonicalOrderState(item.estadoOrden),
    usuario: normalizeText(item.usuario, "Sin usuario"),
    fechaOrden: normalizeText(item.fechaOrden),
    total: toNonNegativeNumber(item.total, 0),
    observaciones: normalizeText(item.observaciones),
    detalles: parseKitchenOrderDetails(item.detalles),
  };
};

const formatDateTimeShort = (value: string) => {
  const raw = String(value ?? "").trim();
  if (!raw) return "-";

  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;

  return parsed.toLocaleString("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const resolveElapsedMinutes = (fechaOrden: string, nowTs: number) => {
  const parsed = new Date(fechaOrden);
  if (Number.isNaN(parsed.getTime())) return 0;
  const diffMs = Math.max(0, nowTs - parsed.getTime());
  return Math.floor(diffMs / 60000);
};

const formatElapsed = (minutes: number) => {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return `${hours} h ${remaining} min`;
};

const getNextOrderAction = (
  estadoOrden: string,
): { label: string; nextState: KitchenOrderState; tone: string } | null => {
  const state = canonicalOrderState(estadoOrden);

  if (state === "REGISTRADO") {
    return {
      label: "En preparacion",
      nextState: "EN_PREPARACION",
      tone: "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400",
    };
  }

  if (state === "EN_PREPARACION") {
    return {
      label: "Terminado",
      nextState: "TERMINADO",
      tone: "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400",
    };
  }

  return null;
};

export default function KitchenOrdersPage() {
  const [orders, setOrders] = useState<KitchenOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingRefresh, setLoadingRefresh] = useState(false);
  const [search, setSearch] = useState("");
  const [mesaFilter, setMesaFilter] = useState<MesaFilter>("TODAS");
  const [onlyUrgent, setOnlyUrgent] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [nowTs, setNowTs] = useState(() => Date.now());
  const [hasRequestError, setHasRequestError] = useState(false);
  const [updatingOrderId, setUpdatingOrderId] = useState<number | null>(null);

  const fetchOrders = async (silent = false) => {
    if (silent) {
      setLoadingRefresh(true);
    } else {
      setLoading(true);
      setHasRequestError(false);
    }

    const response = await apiRequest<unknown>({
      url: buildApiUrl(`/Mesa/cocina/mesas?estados=${KITCHEN_ACTIVE_STATES}`),
      method: "GET",
      fallback: [],
    });

    if (isAxiosLikeError(response)) {
      setHasRequestError(true);
      if (!silent) toast.error("No se pudo cargar la lista para cocina.");
      if (silent) {
        setLoadingRefresh(false);
      } else {
        setLoading(false);
      }
      return;
    }

    const rows = parseKitchenOrdersPayload(response)
      .map(mapKitchenOrder)
      .filter((row): row is KitchenOrder => Boolean(row));

    const sortedRows = rows.sort((a, b) => {
      const dateA = Date.parse(a.fechaOrden);
      const dateB = Date.parse(b.fechaOrden);

      const safeA = Number.isNaN(dateA) ? Number.MAX_SAFE_INTEGER : dateA;
      const safeB = Number.isNaN(dateB) ? Number.MAX_SAFE_INTEGER : dateB;

      if (safeA !== safeB) return safeA - safeB;
      return a.idOrden - b.idOrden;
    });

    const responseHasArrayPayload =
      isRecord(response) && Object.values(response).some(Array.isArray);

    if (
      !Array.isArray(response) &&
      !responseHasArrayPayload &&
      rows.length === 0 &&
      isRecord(response)
    ) {
      setHasRequestError(true);
    } else {
      setHasRequestError(false);
    }

    setOrders(sortedRows);
    setLastUpdate(new Date());

    if (silent) {
      setLoadingRefresh(false);
    } else {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchOrders(false);

    const refreshIntervalMs = 30000;
    const intervalId = window.setInterval(() => {
      void fetchOrders(true);
    }, refreshIntervalMs);

    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    const tick = window.setInterval(() => {
      setNowTs(Date.now());
    }, 60000);
    return () => window.clearInterval(tick);
  }, []);

  const filteredOrders = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return orders.filter((order) => {
      const elapsedMinutes = resolveElapsedMinutes(order.fechaOrden, nowTs);
      const matchesUrgent = !onlyUrgent || elapsedMinutes >= URGENT_MINUTES;
      const matchesMesa =
        mesaFilter === "TODAS" || order.estadoMesa.toUpperCase() === mesaFilter;
      const detailText = order.detalles
        .map((item) => item.productoNombre.toLowerCase())
        .join(" ");
      const matchesSearch =
        !normalizedSearch ||
        String(order.idOrden).includes(normalizedSearch) ||
        order.nroMesa.toLowerCase().includes(normalizedSearch) ||
        order.usuario.toLowerCase().includes(normalizedSearch) ||
        order.observaciones.toLowerCase().includes(normalizedSearch) ||
        detailText.includes(normalizedSearch);

      return matchesUrgent && matchesMesa && matchesSearch;
    });
  }, [mesaFilter, nowTs, onlyUrgent, orders, search]);

  const stats = useMemo(() => {
    const urgent = orders.filter(
      (order) =>
        resolveElapsedMinutes(order.fechaOrden, nowTs) >= URGENT_MINUTES,
    ).length;
    const totalAmount = orders.reduce((sum, order) => sum + order.total, 0);
    const totalItems = orders.reduce(
      (sum, order) => sum + order.detalles.length,
      0,
    );

    return {
      totalOrders: orders.length,
      totalAmount,
      urgent,
      visible: filteredOrders.length,
      totalItems,
    };
  }, [filteredOrders.length, nowTs, orders]);

  const updateOrderState = async (
    orderId: number,
    nextState: KitchenOrderState,
  ) => {
    if (!orderId || updatingOrderId === orderId) return;

    setUpdatingOrderId(orderId);
    const response = await apiRequest<unknown, { estado: KitchenOrderState }>({
      url: buildApiUrl(`/Mesa/pedido/${orderId}/estado`),
      method: "PUT",
      data: {
        estado: nextState,
      },
      fallback: null,
    });

    if (isAxiosLikeError(response)) {
      toast.error("No se pudo actualizar el estado del pedido.");
      setUpdatingOrderId(null);
      return;
    }

    if (nextState === "TERMINADO") {
      setOrders((prev) => prev.filter((item) => item.idOrden !== orderId));
      toast.success("Pedido marcado como TERMINADO.");
      setUpdatingOrderId(null);
      return;
    }

    setOrders((prev) =>
      prev.map((item) =>
        item.idOrden === orderId ? { ...item, estadoOrden: nextState } : item,
      ),
    );
    toast.success(`Pedido actualizado a ${nextState}.`);
    setUpdatingOrderId(null);
  };

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_180px_auto]">
          <label className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              data-no-uppercase="true"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por mesa, orden, usuario o item"
              className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 text-sm text-slate-800 outline-none ring-orange-200 transition focus:border-orange-500 focus:ring-2"
            />
          </label>

          <select
            value={mesaFilter}
            onChange={(event) =>
              setMesaFilter(event.target.value as MesaFilter)
            }
            className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none ring-orange-200 transition focus:border-orange-500 focus:ring-2"
          >
            <option value="TODAS">Todas las mesas</option>
            <option value="OCUPADA">Mesas ocupadas</option>
            <option value="RESERVADA">Mesas reservadas</option>
            <option value="DISPONIBLE">Mesas disponibles</option>
          </select>

          <label className="inline-flex h-11 items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={onlyUrgent}
              onChange={(event) => setOnlyUrgent(event.target.checked)}
              className="h-4 w-4 rounded border-slate-400 text-orange-600 focus:ring-orange-500"
            />
            Solo urgentes (+20 min)
          </label>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {loading && (
          <div className="col-span-full rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
            Cargando pedidos para cocina...
          </div>
        )}

        {!loading && hasRequestError && (
          <div className="col-span-full rounded-xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">
            No se pudo procesar la respuesta del servicio de cocina. Intenta
            actualizar.
          </div>
        )}

        {!loading && !hasRequestError && filteredOrders.length === 0 && (
          <div className="col-span-full rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-600">
            No hay pedidos activos para este filtro.
          </div>
        )}

        {!loading &&
          !hasRequestError &&
          filteredOrders.map((order) => {
            const elapsedMinutes = resolveElapsedMinutes(
              order.fechaOrden,
              nowTs,
            );
            const isUrgent = elapsedMinutes >= URGENT_MINUTES;
            const isUpdating = updatingOrderId === order.idOrden;
            const nextAction = getNextOrderAction(order.estadoOrden);

            return (
              <article
                key={`${order.idOrden}-${order.idMesa}`}
                className={`rounded-2xl border p-4 shadow-sm ${
                  isUrgent
                    ? "border-red-300 bg-red-50/60"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-lg font-semibold text-slate-900">
                      {order.nroMesa}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold ${
                      isUrgent
                        ? "bg-red-100 text-red-700"
                        : "bg-emerald-100 text-emerald-700"
                    }`}
                  >
                    <Timer className="h-3.5 w-3.5" />
                    {formatElapsed(elapsedMinutes)}
                  </span>
                </div>

                <div className="mt-3 space-y-1 text-sm text-slate-700">
                  <p>
                    Estado orden:{" "}
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        ORDER_STATE_TONE[order.estadoOrden] ??
                        "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {formatOrderStateLabel(order.estadoOrden)}
                    </span>
                  </p>

                  <p>
                    Usuario:{" "}
                    <span className="font-semibold text-slate-900">
                      {order.usuario}
                    </span>
                  </p>
                  {order.observaciones ? (
                    <p>
                      Obs:{" "}
                      <span className="font-semibold text-slate-900">
                        {order.observaciones}
                      </span>
                    </p>
                  ) : null}
                  <p>
                    Registro:{" "}
                    <span className="font-semibold text-slate-900">
                      {formatDateTimeShort(order.fechaOrden)}
                    </span>
                  </p>
                </div>

                <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-[11px] font-semibold text-slate-500">
                      Detalle del pedido
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {order.detalles.length} item(s)
                    </p>
                  </div>

                  {order.detalles.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Sin lineas de detalle en la respuesta.
                    </p>
                  ) : (
                    <div className="max-h-52 space-y-1 overflow-y-auto pr-1">
                      {order.detalles.map((detail) => (
                        <div
                          key={detail.id}
                          className="rounded-md border border-slate-200 bg-white p-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-medium text-slate-800">
                              {detail.productoNombre}
                            </p>
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                DETAIL_STATE_TONE[detail.estadoDetalle] ??
                                "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {detail.estadoDetalle}
                            </span>
                          </div>
                          <div className="mt-1 grid grid-cols-3 gap-1 text-[11px] text-slate-600">
                            <p>x{detail.cantidad}</p>
                            <p className="text-center">
                              S/ {detail.precioUnitario.toFixed(2)}
                            </p>
                            <p className="text-right font-semibold text-slate-900">
                              S/ {detail.importe.toFixed(2)}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] text-slate-500">Total</p>
                    <p className="text-xl font-semibold text-slate-900">
                      S/ {order.total.toFixed(2)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {nextAction ? (
                      <button
                        type="button"
                        onClick={() =>
                          void updateOrderState(
                            order.idOrden,
                            nextAction.nextState,
                          )
                        }
                        disabled={isUpdating}
                        className={`inline-flex h-8 items-center justify-center rounded-md border px-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed ${nextAction.tone}`}
                      >
                        {nextAction.label}
                      </button>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
      </section>
    </div>
  );
}
