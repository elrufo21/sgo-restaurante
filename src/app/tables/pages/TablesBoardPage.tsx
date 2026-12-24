import { printWithAgent } from "@/shared/helpers/printWithAgent";
import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import { Link, useLocation, useNavigate } from "react-router";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from "@mui/material";
import {
  Armchair,
  LoaderCircle,
  Minus,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react";
import { buildApiUrl } from "@/shared/config/api";
import { toast } from "@/shared/ui/toast";
import { apiRequest } from "@/shared/helpers/apiRequest";
import NavigableNumberInput from "@/components/inputs/NavigableNumberInput";
import { useDialogStore } from "@/app/store/dialog.store";
import {
  MESAS_CHANGED_EVENT,
  type MesasEvent,
} from "@/app/tables/realtime/mesasEvents";
import { useMesasRealtime } from "@/app/tables/realtime/useMesasRealtime";
import { useTablesStore } from "@/app/tables/store/tables.store";
import type {
  RestaurantTable,
  TableOrder,
  TableOrderItem,
  TablePaymentMethod,
  TableStatus,
} from "@/app/tables/types/table";

const orderFieldSx = {
  "& .MuiOutlinedInput-root": {
    borderRadius: "0.45rem",
    backgroundColor: "#fff",
    "& fieldset": { borderWidth: "1px", borderColor: "#e5e7eb" },
    "&.Mui-focused fieldset": {
      borderColor: "#3b82f6",
      boxShadow: "0 0 0 2px rgba(59,130,246,0.25)",
    },
  },
  "& .MuiOutlinedInput-input": { fontSize: "0.875rem" },
};

const TicketPreview = lazy(async () => {
  const [{ PDFViewer }, { default: TicketDocument }] = await Promise.all([
    import("@react-pdf/renderer"),
    import("@/components/Ticket"),
  ]);
  return {
    default: (props: ComponentProps<typeof TicketDocument>) => (
      <PDFViewer style={{ width: "100%", height: "100%" }} showToolbar>
        <TicketDocument {...props} />
      </PDFViewer>
    ),
  };
});

type StatusFilter = "TODAS" | TableStatus;
type SortMode = "FLUJO" | "CODIGO" | "ZONA" | "PEDIDO";
type TablesNavigationState = {
  openMesaId?: unknown;
  origin?: unknown;
};

const STATUS_LABEL: Record<TableStatus, string> = {
  DISPONIBLE: "Vacia",
  OCUPADA: "Ocupada",
  RESERVADA: "Reservada",
};

const STATUS_FILTERS: { label: string; value: StatusFilter }[] = [
  { label: "Todas", value: "TODAS" },
  { label: "Vacias", value: "DISPONIBLE" },
  { label: "Ocupadas", value: "OCUPADA" },
];

const SORT_OPTIONS: { label: string; value: SortMode }[] = [
  { label: "Flujo", value: "FLUJO" },
  { label: "Codigo", value: "CODIGO" },
  { label: "Zona", value: "ZONA" },
  { label: "Pedido", value: "PEDIDO" },
];

const FLOW_PRIORITY: Record<TableStatus, number> = {
  OCUPADA: 0,
  RESERVADA: 1,
  DISPONIBLE: 2,
};

const byTableCode = (a: string, b: string) =>
  a.localeCompare(b, "es", { numeric: true, sensitivity: "base" });

const statusCardTone: Record<TableStatus, string> = {
  DISPONIBLE: "border-emerald-200 bg-emerald-50/70",
  RESERVADA: "border-amber-200 bg-amber-50/70",
  OCUPADA: "border-rose-200 bg-rose-50/70",
};

const statusBadgeTone: Record<TableStatus, string> = {
  DISPONIBLE: "border-emerald-300 bg-emerald-100 text-emerald-800",
  RESERVADA: "border-amber-300 bg-amber-100 text-amber-800",
  OCUPADA: "border-rose-300 bg-rose-100 text-rose-800",
};

const statCardTone = [
  "border-slate-200 bg-white text-slate-900",
  "border-emerald-200 bg-emerald-50/80 text-emerald-900",
  "border-amber-200 bg-amber-50/80 text-amber-900",
  "border-rose-200 bg-rose-50/80 text-rose-900",
] as const;

const getCardClassName = ({
  table,
  active,
}: {
  table: RestaurantTable;
  active: boolean;
}) => {
  if (active) {
    return "border-2 border-slate-700 bg-slate-100 shadow-[0_0_0_1px_rgba(51,65,85,0.12)]";
  }

  return `border ${statusCardTone[table.status]} hover:border-slate-300 hover:bg-white`;
};

const summarizeCodes = (codes: string[], maxVisible = 3) => {
  if (codes.length <= maxVisible) return codes.join(", ");
  const visible = codes.slice(0, maxVisible).join(", ");
  return `${visible} +${codes.length - maxVisible}`;
};

const mesaLabelById = (id: number) => `MESA ${id}`;
const mesaLabel = (table: Pick<RestaurantTable, "id" | "code">) =>
  String(table.code ?? "").trim() || mesaLabelById(table.id);
const toMoney = (value: number) => `S/. ${Number(value || 0).toFixed(2)}`;
const toDateTime = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleString("es-PE", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "-";
const parseMoneyInput = (value: string) => {
  const normalized = value.replace(",", ".").replace(/[^0-9.]/g, "");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
};
const createTicketNumber = () => `TK-${String(Date.now()).slice(-8)}`;

const PAYMENT_METHOD_LABEL: Record<TablePaymentMethod, string> = {
  EFECTIVO: "Efectivo",
  TARJETA: "Tarjeta",
  YAPE: "Yape",
  TRANSFERENCIA: "Transferencia",
};

const PAYMENT_METHODS: { label: string; value: TablePaymentMethod }[] = [
  { label: PAYMENT_METHOD_LABEL.EFECTIVO, value: "EFECTIVO" },
  { label: PAYMENT_METHOD_LABEL.TARJETA, value: "TARJETA" },
  { label: PAYMENT_METHOD_LABEL.YAPE, value: "YAPE" },
  { label: PAYMENT_METHOD_LABEL.TRANSFERENCIA, value: "TRANSFERENCIA" },
];

type FreeMesaOption = {
  idMesa: number;
  nombre: string;
};

type CombineDialogContentProps = {
  mesas: FreeMesaOption[];
  onExecute: (selectedIds: number[]) => void;
  onClose: () => void;
};

function CombineDialogContent({
  mesas,
  onExecute,
  onClose,
}: CombineDialogContentProps) {
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  const selectedMesas = useMemo(
    () => mesas.filter((mesa) => selectedIds.includes(mesa.idMesa)),
    [mesas, selectedIds],
  );

  const handleAdd = (value: string) => {
    const parsed = toPositiveInteger(value);
    if (!parsed) return;
    setSelectedIds((previous) =>
      previous.includes(parsed) ? previous : [...previous, parsed],
    );
  };

  const handleRemoveLast = () => {
    setSelectedIds((previous) =>
      previous.slice(0, Math.max(0, previous.length - 1)),
    );
  };

  const handleExecute = () => {
    if (selectedIds.length < 2) {
      toast.error("Selecciona al menos 2 mesas libres.");
      return;
    }
    onExecute(selectedIds);
  };

  return (
    <div>
      <div className="relative flex min-h-9 items-center justify-center bg-cyan-500 px-10 py-2 text-center text-sm font-bold text-white">
        UNIR MESAS
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar ventana de unir mesas"
          title="Cerrar"
          className="absolute right-2 rounded-md p-1 text-white hover:bg-cyan-600"
        >
          <X size={20} />
        </button>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(90px,130px)] gap-2 p-3">
        <div className="space-y-2">
          <label className="space-y-1">
            <span className="text-xs font-semibold text-slate-700">
              N de Mesa:
            </span>
            <div className="flex gap-2">
              <select
                value=""
                onChange={(event) => handleAdd(event.target.value)}
                className="h-9 min-w-0 w-full rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold text-slate-800 outline-none ring-[#96312a]/20 transition focus:border-[#96312a] focus:ring-2"
              >
                <option value="">Seleccionar</option>
                {mesas.filter((mesa) => !selectedIds.includes(mesa.idMesa)).map((mesa) => (
                    <option key={mesa.idMesa} value={mesa.idMesa}>
                      {mesa.nombre}
                    </option>
                  ))}
              </select>
            </div>
          </label>

          <div className="h-36 overflow-y-auto rounded-md border border-slate-300 bg-white p-2 text-xs font-semibold text-slate-800">
            {selectedMesas.length === 0 ? (
              <p className="text-slate-400">Lista vacia</p>
            ) : (
              <div className="space-y-1">
                {selectedMesas.map((mesa) => (
                  <p key={mesa.idMesa}>{mesa.nombre}</p>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={handleExecute}
            className="inline-flex h-11 w-full items-center justify-center rounded-md border-2 border-slate-300 bg-[#ff8a00] px-2 text-xs font-bold text-white transition-colors hover:bg-[#e97d00]"
          >
            REALIZAR LA UNION
          </button>
          <button
            type="button"
            onClick={handleRemoveLast}
            className="inline-flex h-11 w-full items-center justify-center rounded-md border-2 border-slate-300 bg-[#ff8a00] px-2 text-xs font-bold text-white transition-colors hover:bg-[#e97d00]"
          >
            QUITAR DE LA LISTA
          </button>
        </div>
      </div>
    </div>
  );
}

type ChangeTableDialogContentProps = {
  sourceTables: RestaurantTable[];
  targetTables: RestaurantTable[];
  onExecute: (sourceId: number, targetId: number) => void;
  onClose: () => void;
};

function ChangeTableDialogContent({
  sourceTables,
  targetTables,
  onExecute,
  onClose,
}: ChangeTableDialogContentProps) {
  const [sourceId, setSourceId] = useState("");
  const [targetId, setTargetId] = useState("");

  const selectedSourceId = Number(sourceId);

  const availableTargets = useMemo(
    () => targetTables.filter((table) => table.id !== selectedSourceId),
    [targetTables, selectedSourceId],
  );

  const handleExecute = () => {
    const from = Number(sourceId);
    const to = Number(targetId);
    if (
      !Number.isFinite(from) ||
      !Number.isFinite(to) ||
      from <= 0 ||
      to <= 0
    ) {
      toast.error("Selecciona origen y destino.");
      return;
    }
    if (from === to) {
      toast.error("Origen y destino no pueden ser iguales.");
      return;
    }
    if (!sourceTables.some((table) => table.id === from) || !availableTargets.some((table) => table.id === to)) {
      toast.error("Selecciona mesas válidas de origen y destino.");
      return;
    }
    onExecute(from, to);
  };

  return (
    <div>
      <div className="relative flex min-h-9 items-center justify-center bg-cyan-500 px-10 py-2 text-center text-sm font-bold text-white">
        CAMBIO DE MESA
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar ventana de cambio de mesa"
          title="Cerrar"
          className="absolute right-2 rounded-md p-1 text-white hover:bg-cyan-600"
        >
          <X size={20} />
        </button>
      </div>
      <div className="space-y-3 p-3">
      <div className="mx-auto max-w-sm space-y-2">
        <label className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-2">
          <span className="text-xs font-semibold text-slate-700">
            De la mesa:
          </span>
          <select
            value={sourceId}
            onChange={(event) => setSourceId(event.target.value)}
            className="h-10 w-full rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-800 outline-none ring-[#96312a]/20 transition focus:border-[#96312a] focus:ring-2"
          >
            <option value="">Seleccione</option>
            {sourceTables.map((table) => (
              <option key={table.id} value={table.id}>
                {mesaLabel(table)}
              </option>
            ))}
          </select>
        </label>

        <label className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-2">
          <span className="text-xs font-semibold text-slate-700">
            A la mesa:
          </span>
          <select
            value={targetId}
            onChange={(event) => setTargetId(event.target.value)}
            className="h-10 w-full rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-800 outline-none ring-[#96312a]/20 transition focus:border-[#96312a] focus:ring-2"
          >
            <option value="">Seleccione</option>
            {availableTargets.map((table) => (
                <option key={table.id} value={table.id}>
                  {mesaLabel(table)}
                </option>
              ))}
          </select>
        </label>
      </div>

      <div className="flex justify-center">
        <button
          type="button"
          onClick={handleExecute}
          className="inline-flex h-10 items-center justify-center rounded-md border-2 border-slate-300 bg-[#ff8a00] px-4 text-xs font-bold text-white transition-colors hover:bg-[#e97d00]"
        >
          REALIZAR CAMBIO
        </button>
      </div>
      </div>
    </div>
  );
}

type MenuCatalogItem = {
  id: string;
  code: string;
  detalleId?: number;
  category: string;
  name: string;
  price: number;
  cost?: number;
};

const DEFAULT_MENU_PRODUCTS: MenuCatalogItem[] = [
  {
    id: "p1",
    code: "CH-001",
    category: "CHIFA",
    name: "AEROPUERTO COMPARTIDO",
    price: 18,
  },
  {
    id: "p2",
    code: "CH-002",
    category: "CHIFA",
    name: "CHAUFA COMPARTIDO",
    price: 17,
  },
  {
    id: "p3",
    code: "CH-003",
    category: "CHIFA",
    name: "AEROPUERTO DE POLLO",
    price: 13,
  },
  {
    id: "p4",
    code: "CR-001",
    category: "CRIOLLOS",
    name: "LOMO SALTADO",
    price: 22,
  },
  {
    id: "p5",
    code: "CR-002",
    category: "CRIOLLOS",
    name: "AJI DE GALLINA",
    price: 19,
  },
  {
    id: "p6",
    code: "EN-001",
    category: "ENTRADA",
    name: "TEQUENOS",
    price: 12,
  },
  {
    id: "p7",
    code: "EN-002",
    category: "ENTRADA",
    name: "ALITAS BBQ",
    price: 20,
  },
  {
    id: "p8",
    code: "PB-001",
    category: "POLLO A LA BRASA",
    name: "1/4 POLLO + PAPAS",
    price: 17,
  },
  {
    id: "p9",
    code: "PB-002",
    category: "POLLO A LA BRASA",
    name: "1/2 POLLO + PAPAS",
    price: 32,
  },
  {
    id: "p10",
    code: "PB-003",
    category: "POLLO A LA BRASA",
    name: "POLLO ENTERO + PAPAS",
    price: 62,
  },
  {
    id: "p11",
    code: "BB-001",
    category: "BEBIDAS",
    name: "INCA KOLA 500ML",
    price: 5,
  },
  {
    id: "p12",
    code: "BB-002",
    category: "BEBIDAS",
    name: "COCA COLA 1.5L",
    price: 10,
  },
];

const TABLES_MENU_ENDPOINT_DEFAULT = "/Productos/catalogo-duenasb";

const resolveTablesMenuEndpoint = () => {
  const rawEndpoint = String(
    import.meta.env.VITE_TABLES_MENU_ENDPOINT ?? "",
  ).trim();
  if (!rawEndpoint) return buildApiUrl(TABLES_MENU_ENDPOINT_DEFAULT);
  if (/^https?:\/\//i.test(rawEndpoint)) return rawEndpoint;
  return buildApiUrl(
    rawEndpoint.startsWith("/") ? rawEndpoint : `/${rawEndpoint}`,
  );
};

const MENU_ENDPOINT = resolveTablesMenuEndpoint();

type CatalogProductApi = {
  idProducto?: number | string;
  productoNombre?: string;
  productoVenta?: number | string;
  productoCosto?: number | string;
  productoUM?: string;
};

type CatalogSublineApi = {
  idSubLinea?: number | string;
  nombreSublinea?: string;
  productos?: CatalogProductApi[];
};

type MesaSeleccionCabeceraApi = {
  idOrden?: unknown;
  clienteId?: unknown;
  clienteRazon?: unknown;
  fechaOrdenTexto?: unknown;
  horaFinTexto?: unknown;
  ordenSerie?: unknown;
  ordenNumero?: unknown;
  nroMesas?: unknown;
  observaciones?: unknown;
  usuario?: unknown;
  estadoOrden?: unknown;
};

type MesaSeleccionDetalleApi = {
  detalleId?: unknown;
  idProducto?: unknown;
  productoNombre?: unknown;
  precioUnitario?: unknown;
  cantidad?: unknown;
  importe?: unknown;
  productoCosto?: unknown;
  productoVentaB?: unknown;
  idOrden?: unknown;
  estadoDetalle?: unknown;
  enviarIMP?: unknown;
};

type MesaSeleccionApi = {
  idMesa?: unknown;
  nroMesa?: unknown;
  estadoMesa?: unknown;
  tieneOrdenActiva?: unknown;
  modoApertura?: unknown;
  tipoRegistro?: unknown;
  codigoPedidoOrden?: unknown;
  serie?: unknown;
  correlativoTicket?: unknown;
  cabecera?: unknown;
  detalles?: unknown;
  revision?: unknown;
};

type MesaSelectionResult = {
  order: TableOrder | null;
  initialCode: string;
  status: TableStatus;
  mesaIds: number[];
  revision: string;
};

type GuardarPedidoDetallePayload = {
  detalleId: number;
  idProducto: number;
  cantidad: number;
  precioUnitario: number;
  importe?: number;
  estadoDetalle: string;
};

type GuardarPedidoPayload = {
  idOrden: number;
  revisionMesa: string;
  clienteId: number;
  serie: string;
  numero: string;
  nroMesas: string;
  observaciones: string;
  usuario: string;
  total: number;
  estadoOrden: string;
  estadoMesa: string;
  tipoRegistro: string;
  mesas: number[];
  detalles: GuardarPedidoDetallePayload[];
};

type GuardarPedidoResponseApi = {
  ok?: unknown;
  resultado?: unknown;
  idOrden?: unknown;
  estadoMesa?: unknown;
  message?: unknown;
};

type CambioMesaResponseApi = {
  ok?: unknown;
  resultado?: unknown;
  idOrden?: unknown;
  idMesaOcupada?: unknown;
  idMesaLibre?: unknown;
  mesasActualizadasCsv?: unknown;
  message?: unknown;
};

type MesaListApiItem = {
  idMesa?: unknown;
  nroMesa?: unknown;
  capacidad?: unknown;
  ubicacion?: unknown;
  estado?: unknown;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object";

const sanitizeDelimitedText = (value: string) =>
  value.replaceAll("Â¬", "¬").replaceAll("\uFFFD", "¬");

const toPositiveInteger = (value: unknown) => {
  const numeric =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value)
        : NaN;
  const parsed = Math.trunc(numeric);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

const toPositiveIntegerLoose = (value: unknown) => {
  const direct = toPositiveInteger(value);
  if (direct > 0) return direct;
  const digits = String(value ?? "")
    .replace(/[^\d]/g, "")
    .trim();
  return toPositiveInteger(digits);
};

const toDecimal = (value: unknown) => {
  const raw = String(value ?? "").trim();
  if (!raw) return 0;
  const normalized = raw.replace(/[^\d,.-]/g, "").replace(",", ".");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
};

const toBooleanFlag = (value: unknown): boolean => {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value > 0;
  const normalized = String(value ?? "")
    .trim()
    .toLowerCase();
  return normalized === "true" || normalized === "1" || normalized === "si";
};

const safeTrim = (value: unknown) => String(value ?? "").trim();

const resolveSessionUsername = () => {
  if (typeof window === "undefined") return "USUARIO";
  try {
    const raw = window.localStorage.getItem("sgo.auth.session");
    if (!raw) return "USUARIO";
    const parsed = JSON.parse(raw) as {
      user?: { displayName?: unknown; username?: unknown };
      usuario?: unknown;
      username?: unknown;
    };
    return (
      safeTrim(parsed?.user?.displayName) ||
      safeTrim(parsed?.user?.username) ||
      safeTrim(parsed?.usuario) ||
      safeTrim(parsed?.username) ||
      "USUARIO"
    );
  } catch {
    return "USUARIO";
  }
};

const normalizeRawCatalogPayload = (payload: unknown, depth = 0): string => {
  if (depth > 3) return "";
  if (typeof payload === "string") return payload.trim();

  if (Array.isArray(payload)) {
    for (const item of payload) {
      const nested = normalizeRawCatalogPayload(item, depth + 1);
      if (nested) return nested;
    }
    return "";
  }

  if (!payload || typeof payload !== "object") return "";
  const record = payload as Record<string, unknown>;

  for (const key of ["data", "result", "value", "payload", "contenido"]) {
    if (!(key in record)) continue;
    const nested = normalizeRawCatalogPayload(record[key], depth + 1);
    if (nested) return nested;
  }

  for (const value of Object.values(record)) {
    const nested = normalizeRawCatalogPayload(value, depth + 1);
    if (nested) return nested;
  }

  return "";
};

const normalizeCatalogArrayPayload = (
  payload: unknown,
  depth = 0,
): CatalogSublineApi[] => {
  if (depth > 3) return [];

  if (Array.isArray(payload)) {
    const hasCatalogSections = payload.some(
      (item) =>
        isRecord(item) &&
        ("idSubLinea" in item ||
          "nombreSublinea" in item ||
          "productos" in item),
    );

    if (hasCatalogSections) {
      return payload as CatalogSublineApi[];
    }

    for (const item of payload) {
      const nested = normalizeCatalogArrayPayload(item, depth + 1);
      if (nested.length > 0) return nested;
    }
    return [];
  }

  if (!isRecord(payload)) return [];

  for (const key of ["data", "result", "value", "payload", "contenido"]) {
    if (!(key in payload)) continue;
    const nested = normalizeCatalogArrayPayload(payload[key], depth + 1);
    if (nested.length > 0) return nested;
  }

  for (const value of Object.values(payload)) {
    const nested = normalizeCatalogArrayPayload(value, depth + 1);
    if (nested.length > 0) return nested;
  }

  return [];
};

const parseCatalogRows = (section: string) =>
  sanitizeDelimitedText(section)
    .split("¬")
    .map((row) => row.trim())
    .filter(Boolean);

const parseMenuCatalog = (payload: unknown): MenuCatalogItem[] => {
  const catalogArray = normalizeCatalogArrayPayload(payload);
  if (catalogArray.length > 0) {
    const products = new Map<string, MenuCatalogItem>();

    for (const section of catalogArray) {
      const categoryId = toPositiveInteger(section.idSubLinea);
      const categoryName = String(section.nombreSublinea ?? "").trim();
      const category =
        categoryName ||
        (categoryId > 0 ? `SUBLINEA ${categoryId}` : "SIN CATEGORIA");
      const sectionProducts = Array.isArray(section.productos)
        ? section.productos
        : [];

      for (const product of sectionProducts) {
        const productId = toPositiveInteger(product?.idProducto);
        const name = String(product?.productoNombre ?? "").trim();
        if (!productId || !name) continue;

        const normalized: MenuCatalogItem = {
          id: String(productId),
          code: `PRD-${productId}`,
          category,
          name,
          price: Math.max(0, toDecimal(product?.productoVenta)),
          cost:
            product?.productoCosto == null
              ? undefined
              : toDecimal(product.productoCosto),
        };

        products.set(normalized.id, normalized);
      }
    }

    return Array.from(products.values()).sort((a, b) =>
      byTableCode(a.name, b.name),
    );
  }

  const raw = normalizeRawCatalogPayload(payload);
  if (!raw) return [];

  const sections = sanitizeDelimitedText(raw).split("[");
  if (sections.length < 3) return [];

  const categoryRows = parseCatalogRows(sections[1]);
  const productRows = parseCatalogRows(sections[2]);

  const categoryMap = new Map<number, string>();
  for (const row of categoryRows) {
    const [idRaw = "", nameRaw = ""] = row.split("|");
    const categoryId = toPositiveInteger(idRaw);
    const categoryName = String(nameRaw ?? "").trim();
    if (categoryId > 0 && categoryName) {
      categoryMap.set(categoryId, categoryName);
    }
  }

  const products = new Map<string, MenuCatalogItem>();
  for (const row of productRows) {
    const columns = row.split("|").map((part) => part.trim());
    const productId = toPositiveInteger(columns[0]);
    if (!productId) continue;

    let code = columns[1] || `PRD-${productId}`;
    let name = columns[1] || `ITEM ${productId}`;
    let price = toDecimal(columns[2]);
    let cost = columns[5] === undefined ? undefined : toDecimal(columns[5]);
    let categoryId = toPositiveInteger(columns[columns.length - 1]);

    // Formato del SP compartido: id|nombre|venta|cantidad|um|costo|enviarImp|idSubLinea
    if (columns.length >= 8 && Number.isFinite(toDecimal(columns[2]))) {
      name = columns[1] || name;
      code = `PRD-${productId}`;
      price = toDecimal(columns[2]);
      categoryId = toPositiveInteger(columns[7]) || categoryId;
    }

    // Formato alternativo histórico: id|codigo|descripcion|...|preVenta|preCosto|idSubLinea
    if (columns.length >= 9) {
      code = columns[1] || code;
      name = columns[2] || name;
      const priceCandidate = toDecimal(columns[6]);
      cost = toDecimal(columns[7]);
      if (priceCandidate > 0) {
        price = priceCandidate;
      }
      categoryId = toPositiveInteger(columns[8]) || categoryId;
    }

    const category = categoryMap.get(categoryId) ?? "SIN CATEGORIA";
    const normalized: MenuCatalogItem = {
      id: String(productId),
      code,
      category,
      name,
      price: Math.max(0, price),
      cost,
    };

    products.set(normalized.id, normalized);
  }

  return Array.from(products.values()).sort((a, b) =>
    byTableCode(a.name, b.name),
  );
};

const isAxiosLikeError = (value: unknown): boolean => {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    Boolean(record.isAxiosError) || ("response" in record && "config" in record)
  );
};

const fetchTablesCatalog = async (): Promise<MenuCatalogItem[]> => {
  const response = await apiRequest<unknown>({
    url: MENU_ENDPOINT,
    method: "GET",
    fallback: "",
  });

  if (isAxiosLikeError(response)) return [];
  return parseMenuCatalog(response);
};

const unwrapApiPayload = (payload: unknown, depth = 0): unknown => {
  if (depth > 4) return payload;
  if (!isRecord(payload)) return payload;

  for (const key of ["data", "result", "value", "payload", "contenido"]) {
    if (!(key in payload)) continue;
    return unwrapApiPayload(payload[key], depth + 1);
  }

  return payload;
};

const parseMesasFromPayload = (payload: unknown): FreeMesaOption[] => {
  const raw = unwrapApiPayload(payload);
  if (!Array.isArray(raw)) return [];

  return raw
    .map((item) => {
      if (!isRecord(item)) return null;
      const idMesa = toPositiveInteger(item.idMesa);
      if (!idMesa) return null;
      const nombre = safeTrim(item.nombre) || mesaLabelById(idMesa);
      return { idMesa, nombre };
    })
    .filter((item): item is FreeMesaOption => Boolean(item))
    .sort((a, b) => byTableCode(a.nombre, b.nombre));
};

const parseMesaListPayload = (payload: unknown): RestaurantTable[] => {
  const raw = unwrapApiPayload(payload);
  const rows = Array.isArray(raw)
    ? (raw as MesaListApiItem[])
    : isRecord(raw)
      ? ((Object.values(raw).find(Array.isArray) as
          | MesaListApiItem[]
          | undefined) ?? [])
      : [];

  return rows
    .map((item) => {
      const id = toPositiveInteger(item?.idMesa);
      if (!id) return null;
      const code = safeTrim(item?.nroMesa) || String(id);
      const zone = safeTrim(item?.ubicacion) || "Sin ubicacion";
      const capacity = toPositiveInteger(item?.capacidad);
      return {
        id,
        code,
        zone,
        capacity: capacity > 0 ? capacity : undefined,
        status: toTableStatusFromMesaSelection(item?.estado),
        updatedAt: new Date().toISOString(),
      } as RestaurantTable;
    })
    .filter((item): item is RestaurantTable => Boolean(item))
    .sort((a, b) => a.id - b.id);
};

const fetchMesasLibres = async (): Promise<FreeMesaOption[] | undefined> => {
  const response = await apiRequest<unknown>({
    url: buildApiUrl("/Mesa/libres"),
    method: "GET",
    fallback: [],
  });

  if (isAxiosLikeError(response)) {
    toast.error("No se pudo cargar mesas libres.");
    return undefined;
  }

  return parseMesasFromPayload(response);
};

const fetchChangeMesaOptions = async (): Promise<
  | {
      sourceTables: RestaurantTable[];
      targetTables: RestaurantTable[];
    }
  | undefined
> => {
  const [mesaListResponse, libresResponse] = await Promise.all([
    apiRequest<unknown>({
      url: buildApiUrl("/Mesa/list"),
      method: "GET",
      fallback: [],
    }),
    apiRequest<unknown>({
      url: buildApiUrl("/Mesa/libres"),
      method: "GET",
      fallback: [],
    }),
  ]);

  if (isAxiosLikeError(mesaListResponse)) {
    toast.error("No se pudo cargar mesas del tablero.");
    return undefined;
  }
  if (isAxiosLikeError(libresResponse)) {
    toast.error("No se pudo cargar mesas libres.");
    return undefined;
  }

  const allTables = parseMesaListPayload(mesaListResponse);
  const libres = parseMesasFromPayload(libresResponse);
  const sourceTables = allTables.filter(
    (table) => table.status === "OCUPADA" || table.status === "RESERVADA",
  );
  const tableById = new Map(allTables.map((table) => [table.id, table]));
  const targetTables = libres
    .map((mesa) => {
      const fromList = tableById.get(mesa.idMesa);
      if (fromList) return fromList;
      return {
        id: mesa.idMesa,
        code: safeTrim(mesa.nombre) || String(mesa.idMesa),
        zone: "Sin ubicacion",
        status: "DISPONIBLE",
        updatedAt: new Date().toISOString(),
      } as RestaurantTable;
    })
    .sort((a, b) => a.id - b.id);

  return { sourceTables, targetTables };
};

const fetchMesasCombinadasByOrden = async (
  idOrden: number,
): Promise<number[] | undefined> => {
  const safeIdOrden = toPositiveInteger(idOrden);
  if (!safeIdOrden) return undefined;

  const response = await apiRequest<unknown>({
    url: buildApiUrl(`/Mesa/${safeIdOrden}/combinadas`),
    method: "GET",
    fallback: [],
  });

  if (isAxiosLikeError(response)) return undefined;
  return parseMesasFromPayload(response).map((mesa) => mesa.idMesa);
};

const toTableStatusFromMesaSelection = (value: unknown): TableStatus => {
  const normalized = String(value ?? "")
    .trim()
    .toUpperCase();
  if (normalized === "OCUPADA" || normalized === "OCUPADO") return "OCUPADA";
  if (normalized === "RESERVADA" || normalized === "RESERVADO")
    return "RESERVADA";
  return "DISPONIBLE";
};

const buildSelectionInitialCode = (selection: MesaSeleccionApi) => {
  const serie = String(selection.serie ?? "").trim() || "0001";
  const correlativo = String(selection.correlativoTicket ?? "").trim();
  if (correlativo) return `PED-${serie}-${correlativo}`;

  const codigoPedido = String(selection.codigoPedidoOrden ?? "").trim();
  if (codigoPedido && codigoPedido !== "0") return `PED-${codigoPedido}`;

  return `PED-${String(Date.now()).slice(-6)}`;
};

const mapMesaDetalleToOrderItem = (
  detalle: MesaSeleccionDetalleApi,
  index: number,
): TableOrderItem | null => {
  const detailId = toPositiveInteger(detalle.detalleId);
  const productId = toPositiveInteger(detalle.idProducto);
  const qty = toDecimal(detalle.cantidad) > 0 ? toDecimal(detalle.cantidad) : 1;
  const amountFromApi = toDecimal(detalle.importe);
  const priceFromApi = toDecimal(detalle.precioUnitario);
  const derivedPrice = qty > 0 ? amountFromApi / qty : 0;
  const price = Number(
    (priceFromApi > 0 ? priceFromApi : derivedPrice).toFixed(2),
  );
  const amount = Number(
    (amountFromApi > 0 ? amountFromApi : price * qty).toFixed(2),
  );
  const name = String(detalle.productoNombre ?? "").trim();

  const stableId = detailId || productId || index + 1;
  return {
    id: productId > 0 ? String(productId) : `det-${stableId}`,
    code: productId > 0 ? `PRD-${productId}` : `DET-${stableId}`,
    detalleId: detailId > 0 ? detailId : undefined,
    name: name || `ITEM ${stableId}`,
    category:
      String(detalle.estadoDetalle ?? "").trim() ||
      String(detalle.enviarIMP ?? "").trim() ||
      undefined,
    price,
    cost:
      detalle.productoCosto == null
        ? undefined
        : toDecimal(detalle.productoCosto),
    qty,
    amount,
  };
};

const mapMesaSelectionToTableOrder = (
  selection: MesaSeleccionApi,
): TableOrder | null => {
  const hasActiveOrder = toBooleanFlag(selection.tieneOrdenActiva);
  if (!hasActiveOrder) return null;

  const headerPayload = selection.cabecera;
  const cabecera = isRecord(headerPayload)
    ? (headerPayload as MesaSeleccionCabeceraApi)
    : null;
  const details = Array.isArray(selection.detalles)
    ? (selection.detalles as MesaSeleccionDetalleApi[])
    : [];

  const items = details
    .map((detalle, index) => mapMesaDetalleToOrderItem(detalle, index))
    .filter((item): item is TableOrderItem => Boolean(item));

  const total = Number(
    items.reduce((sum, item) => sum + item.amount, 0).toFixed(2),
  );
  const idOrden =
    toPositiveInteger(cabecera?.idOrden) ||
    toPositiveInteger(selection.codigoPedidoOrden);
  const ordenSerie = String(
    cabecera?.ordenSerie ?? selection.serie ?? "",
  ).trim();
  const ordenNumero = String(
    cabecera?.ordenNumero ?? selection.correlativoTicket ?? "",
  ).trim();
  const savedNotes = String(cabecera?.observaciones ?? "").trim();
  const nameMatch = savedNotes.match(/^NOMBRE: ([^\r\n]+)(?:\r?\n|$)/i);
  const customerName = nameMatch?.[1].trim();
  const notes = nameMatch
    ? savedNotes.slice(nameMatch[0].length).trim()
    : savedNotes;
  const code =
    ordenSerie && ordenNumero
      ? `${ordenSerie}-${ordenNumero}`
      : idOrden > 0
        ? `PED-${idOrden}`
        : buildSelectionInitialCode(selection);

  return {
    code,
    total,
    items: items.length > 0 ? items : undefined,
    notes: notes || undefined,
    customerName: customerName || undefined,
    backendOrderId: idOrden > 0 ? idOrden : undefined,
    serie: ordenSerie || undefined,
    numero: ordenNumero || undefined,
    updatedAt: new Date().toISOString(),
  };
};

const fetchMesaRevision = async (tableId: number): Promise<string | null> => {
  const response = await apiRequest<unknown>({
    url: buildApiUrl(`/Mesa/${tableId}/seleccion?serie=0001`),
    method: "GET",
    config: { timeout: 10000 },
    fallback: null,
  });
  if (isAxiosLikeError(response)) return null;
  const selection = unwrapApiPayload(response);
  if (!isRecord(selection) || toPositiveInteger(selection.idMesa) !== tableId)
    return null;
  return safeTrim(selection.revision) || null;
};

const fetchOrderByMesa = async (
  tableId: number,
  serie = "0001",
): Promise<MesaSelectionResult | undefined> => {
  const mesaId = Math.trunc(Number(tableId) || 0);
  if (mesaId <= 0) {
    toast.error("idMesa debe ser mayor a 0.");
    return undefined;
  }

  const response = await apiRequest<unknown>({
    url: buildApiUrl(
      `/Mesa/${mesaId}/seleccion?serie=${encodeURIComponent(serie)}`,
    ),
    method: "GET",
    config: { timeout: 15000 },
    fallback: null,
  });

  if (isAxiosLikeError(response)) {
    const status = Number(
      (response as { response?: { status?: unknown } })?.response?.status,
    );
    if (status === 400) {
      toast.error("idMesa debe ser mayor a 0.");
      return undefined;
    }
    toast.error("No se pudo consultar seleccion de mesa.");
    return undefined;
  }

  const payload = unwrapApiPayload(response);
  if (!isRecord(payload)) {
    toast.error("Respuesta invalida en seleccion de mesa.");
    return undefined;
  }

  const selection = payload as MesaSeleccionApi;
  const status = toTableStatusFromMesaSelection(selection.estadoMesa);
  const initialCode = buildSelectionInitialCode(selection);
  const order = mapMesaSelectionToTableOrder(selection);
  let mesaIds = [mesaId];

  const orderedMesaIds = order?.backendOrderId
    ? await fetchMesasCombinadasByOrden(order.backendOrderId)
    : undefined;
  if (orderedMesaIds && orderedMesaIds.length > 0) {
    mesaIds = Array.from(new Set(orderedMesaIds.filter((id) => id > 0)));
  }

  if (mesaIds.length === 0) {
    mesaIds = [mesaId];
  }

  const revision = safeTrim(selection.revision);
  if (!revision) {
    toast.error(
      "El servidor debe actualizarse para proteger los pedidos concurrentes.",
    );
    return undefined;
  }
  return { order, initialCode, status, mesaIds, revision };
};

const resolveSerieNumeroFromOrder = (order: TableOrder) => {
  const explicitSerie = safeTrim(order.serie);
  const explicitNumero = safeTrim(order.numero);
  if (explicitSerie || explicitNumero) {
    return {
      serie: explicitSerie || "0001",
      numero: explicitNumero,
    };
  }

  const byHyphen = safeTrim(order.code).match(/(\d{4})-(\d{3,})$/);
  if (byHyphen) {
    return { serie: byHyphen[1], numero: byHyphen[2] };
  }

  return { serie: "0001", numero: "" };
};

const resolveFloorLabel = (zone: string) => {
  const normalized = safeTrim(zone)
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (
    normalized.includes("SEGUNDO") ||
    normalized.includes("2DO") ||
    normalized.includes("PISO 2")
  ) {
    return "SEGUNDO PISO";
  }

  if (
    normalized.includes("PRIMER") ||
    normalized.includes("1ER") ||
    normalized.includes("PISO 1")
  ) {
    return "PRIMER PISO";
  }

  return normalized || "PRIMER PISO";
};

const printDispatchTicketForMozo = async ({
  table,
  order,
  waiterName,
  dispatchItems,
}: {
  table: RestaurantTable;
  order: TableOrder;
  waiterName: string;
  dispatchItems: DispatchTicketLine[];
}) => {
  try {
    const [{ pdf }, { default: DispatchTicket }] = await Promise.all([
      import("@react-pdf/renderer"),
      import("@/components/DispatchTicket"),
    ]);
    const blob = await pdf(
      <DispatchTicket
        issuedAt={order.updatedAt}
        tableLabel={mesaLabel(table)}
        locationLabel={resolveFloorLabel(table.zone)}
        clientName={safeTrim(order.customerName) || "PUBLICO GENERAL"}
        waiterName={safeTrim(waiterName) || "USUARIO"}
        observations={safeTrim(order.notes)}
        items={dispatchItems}
      />,
    ).toBlob();

    await printWithAgent(blob, "despacho");
  } catch (error) {
    console.error("Error al generar ticket de despacho", error);
    toast.error(
      error instanceof Error
        ? error.message
        : "No se pudo imprimir el ticket de despacho.",
    );
  }
};

const buildGuardarPedidoPayload = ({
  table,
  order,
  usuario,
  mesaIds,
  mesaNamesById,
  revisionMesa,
}: {
  table: RestaurantTable;
  order: TableOrder;
  usuario: string;
  mesaIds: number[];
  mesaNamesById: Map<number, string>;
  revisionMesa: string;
}): GuardarPedidoPayload | null => {
  const { serie, numero } = resolveSerieNumeroFromOrder(order);
  const normalizedMesaIds = Array.from(
    new Set(mesaIds.map((id) => toPositiveInteger(id)).filter((id) => id > 0)),
  );
  const safeMesaIds =
    normalizedMesaIds.length > 0 ? normalizedMesaIds : [table.id];
  const nroMesas = safeMesaIds
    .map((id) => safeTrim(mesaNamesById.get(id)) || mesaLabelById(id))
    .join(",");

  const detalles = (order.items ?? []).map((item) => {
    const idProducto =
      toPositiveIntegerLoose(item.id) || toPositiveIntegerLoose(item.code);
    const cantidad = Number(Number(item.qty || 0).toFixed(3));
    const precioUnitario = Number(Number(item.price || 0).toFixed(2));
    const importe = Number(
      Number(item.amount || precioUnitario * cantidad).toFixed(2),
    );

    if (!idProducto || cantidad <= 0) return null;

    return {
      detalleId: toPositiveIntegerLoose(item.detalleId),
      idProducto,
      cantidad,
      precioUnitario,
      importe,
      estadoDetalle: "PENDIENTE",
    } as GuardarPedidoDetallePayload;
  });

  const normalizedDetalles = detalles.filter(
    (detalle): detalle is GuardarPedidoDetallePayload => Boolean(detalle),
  );
  if (normalizedDetalles.length === 0) return null;

  return {
    idOrden: toPositiveInteger(order.backendOrderId),
    revisionMesa,
    clienteId: 1,
    serie,
    numero,
    nroMesas,
    observaciones: [
      safeTrim(order.customerName) && `NOMBRE: ${safeTrim(order.customerName)}`,
      safeTrim(order.notes),
    ]
      .filter(Boolean)
      .join("\n")
      .toUpperCase(),
    usuario: safeTrim(usuario) || "USUARIO",
    total: Number(Number(order.total || 0).toFixed(2)),
    estadoOrden: "REGISTRADO",
    estadoMesa: "OCUPADA",
    tipoRegistro: "-",
    mesas: safeMesaIds,
    detalles: normalizedDetalles,
  };
};

const parseApiErrorMessage = (value: unknown) => {
  if (typeof value === "string") return value.trim();
  if (!isRecord(value)) return "";
  const direct =
    safeTrim(value.message) || safeTrim(value.error) || safeTrim(value.title);
  if (direct) return direct;
  return "";
};

const isGuardarPedidoSuccess = (value: GuardarPedidoResponseApi) => {
  const okFlag = toBooleanFlag(value.ok);
  const resultFlag = toBooleanFlag(value.resultado);
  return okFlag || resultFlag;
};

const syncMesasCombinadas = async ({
  idOrden,
  mesaIds,
}: {
  idOrden: number;
  mesaIds: number[];
}) => {
  const safeIdOrden = toPositiveInteger(idOrden);
  const normalizedIds = Array.from(
    new Set(mesaIds.map((id) => toPositiveInteger(id)).filter((id) => id > 0)),
  );

  if (!safeIdOrden || normalizedIds.length < 2) return;

  const baseId = normalizedIds[0];
  let orderedIds = [baseId];

  for (const mesaId of normalizedIds.slice(1)) {
    const idMesasOrden = orderedIds.join(",");
    const response = await apiRequest<unknown>({
      url: buildApiUrl("/Mesa/combinadas/agregar"),
      method: "POST",
      data: {
        idOrden: safeIdOrden,
        idMesa: mesaId,
        idMesasOrden,
      },
      fallback: null,
    });

    if (isAxiosLikeError(response)) {
      const errorMessage =
        parseApiErrorMessage(
          (response as { response?: { data?: unknown } })?.response?.data,
        ) || "No se pudo sincronizar mesas combinadas.";
      toast.error(errorMessage);
      return;
    }

    const payload = unwrapApiPayload(response);
    const result = isRecord(payload)
      ? (payload as {
          ok?: unknown;
          resultado?: unknown;
          mesas?: Array<{ idMesa?: unknown }>;
          mesasIdsCsv?: unknown;
        })
      : {};

    if (!toBooleanFlag(result.ok) && !toBooleanFlag(result.resultado)) {
      continue;
    }

    const fromArray = Array.isArray(result.mesas)
      ? result.mesas
          .map((mesa) => toPositiveInteger(mesa?.idMesa))
          .filter((id) => id > 0)
      : [];
    const fromCsv = safeTrim(result.mesasIdsCsv)
      .split(",")
      .map((value) => toPositiveInteger(value))
      .filter((id) => id > 0);
    const merged = fromArray.length > 0 ? fromArray : fromCsv;
    if (merged.length > 0) {
      orderedIds = Array.from(new Set(merged));
    }
  }
};

type OrderLine = {
  item: MenuCatalogItem;
  qty: number;
};

type OrderMobileTab = "PRODUCTOS" | "CARRITO";

type DispatchTicketLine = {
  cantidad: number;
  descripcion: string;
};

type OrderDialogContentProps = {
  table: RestaurantTable;
  mesaIds: number[];
  revisionMesa: string;
  tableLabels: string[];
  catalog: MenuCatalogItem[];
  initialCode: string;
  initialOrder?: TableOrder;
  onClose: () => void;
  onVoid?: () => Promise<string | null>;
  onSave: (payload: {
    order: TableOrder;
    itemCount: number;
    dispatchItems: DispatchTicketLine[];
  }) => Promise<boolean> | boolean;
};

function OrderDialogContent({
  table,
  mesaIds,
  revisionMesa,
  tableLabels,
  catalog,
  initialCode,
  initialOrder,
  onClose,
  onVoid,
  onSave,
}: OrderDialogContentProps) {
  const [category, setCategory] = useState("TODOS");
  const [search, setSearch] = useState("");
  const [lines, setLines] = useState<OrderLine[]>(() => {
    const items = initialOrder?.items ?? [];
    return items
      .map((item, index) => {
        const qty = Number(item.qty) > 0 ? Number(item.qty) : 1;
        const price = Number(item.price) || Number(item.amount) / qty || 0;
        const normalized: MenuCatalogItem = {
          id: item.id || `custom-${item.code || index}-${index}`,
          code: item.code || `ITM-${index + 1}`,
          detalleId: toPositiveIntegerLoose(item.detalleId) || undefined,
          category: item.category || "TODOS",
          name: item.name || `ITEM ${index + 1}`,
          price,
          cost:
            catalog.find((product) => product.id === item.id)?.cost ??
            item.cost,
        };
        return { item: normalized, qty };
      })
      .filter((line) => line.item.name.trim().length > 0);
  });
  const [observation, setObservation] = useState(initialOrder?.notes ?? "");
  const [quantityDrafts, setQuantityDrafts] = useState<Record<string, string>>(
    {},
  );
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [customerName, setCustomerName] = useState(
    initialOrder?.customerName ?? "",
  );
  const [isSaving, setIsSaving] = useState(false);
  const [showVoidConfirmation, setShowVoidConfirmation] = useState(false);
  const [voidFromEmptySave, setVoidFromEmptySave] = useState(false);
  const [voidError, setVoidError] = useState("");
  const [isVoiding, setIsVoiding] = useState(false);
  const [changedRemotely, setChangedRemotely] = useState(false);
  const changedRemotelyRef = useRef(false);
  useEffect(() => {
    let disposed = false;
    let version = 0;
    let retryDelay = 1000;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const checkRevision = async (checkVersion: number) => {
      const currentRevision = await fetchMesaRevision(table.id);
      if (disposed || checkVersion !== version) return;
      if (!currentRevision) {
        timer = setTimeout(() => void checkRevision(checkVersion), retryDelay);
        retryDelay = Math.min(retryDelay * 2, 30000);
        return;
      }
      retryDelay = 1000;
      if (currentRevision !== revisionMesa) {
        changedRemotelyRef.current = true;
        setChangedRemotely(true);
        setShowVoidConfirmation(false);
      }
    };

    const onChange = (event: Event) => {
      const change = (event as CustomEvent<MesasEvent>).detail;
      if (
        !change.mesas?.length ||
        change.mesas.some((id) => mesaIds.includes(id))
      ) {
        if (changedRemotelyRef.current) return;
        version += 1;
        if (timer) clearTimeout(timer);
        const checkVersion = version;
        timer = setTimeout(() => void checkRevision(checkVersion), 250);
      }
    };
    window.addEventListener(MESAS_CHANGED_EVENT, onChange);
    return () => {
      disposed = true;
      if (timer) clearTimeout(timer);
      window.removeEventListener(MESAS_CHANGED_EVENT, onChange);
    };
  }, [mesaIds, revisionMesa, table.id]);
  const [mobileTab, setMobileTab] = useState<OrderMobileTab>("PRODUCTOS");
  const hasDraft =
    !initialOrder &&
    Boolean(lines.length || customerName.trim() || observation.trim());

  const [generatedCode] = useState(initialOrder?.code || initialCode);

  const categories = useMemo(
    () => [
      "TODOS",
      ...Array.from(new Set(catalog.map((product) => product.category)))
        .filter(
          (name) =>
            Boolean(name.trim()) && name.trim().toUpperCase() !== "TODOS",
        )
        .sort(byTableCode),
    ],
    [catalog],
  );

  useEffect(() => {
    if (!categories.includes(category)) {
      setCategory("TODOS");
    }
  }, [categories, category]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((product) => {
      if (category !== "TODOS" && product.category !== category) return false;
      if (!q) return true;
      return [product.name, product.code].join(" ").toLowerCase().includes(q);
    });
  }, [catalog, category, search]);

  const total = useMemo(
    () => lines.reduce((sum, line) => sum + line.item.price * line.qty, 0),
    [lines],
  );

  const itemCount = useMemo(
    () => Number(lines.reduce((sum, line) => sum + line.qty, 0).toFixed(2)),
    [lines],
  );

  const addItem = (item: MenuCatalogItem) => {
    setQuantityDrafts((previous) => {
      const next = { ...previous };
      delete next[item.id];
      return next;
    });
    setLines((previous) => {
      const existing = previous.find((line) => line.item.id === item.id);
      if (existing) {
        return previous.map((line) =>
          line.item.id === item.id
            ? { ...line, qty: Number((line.qty + 1).toFixed(2)) }
            : line,
        );
      }
      return [...previous, { item, qty: 1 }];
    });
  };

  const updateQty = (itemId: string, diff: number) => {
    setQuantityDrafts((previous) => {
      const next = { ...previous };
      delete next[itemId];
      return next;
    });
    setLines((previous) =>
      previous
        .map((line) =>
          line.item.id === itemId
            ? {
                ...line,
                qty: Math.max(0, Number((line.qty + diff).toFixed(2))),
              }
            : line,
        )
        .filter((line) => line.qty > 0),
    );
  };

  const setLineQty = (itemId: string, value: string) => {
    if (!/^\d*(?:[.,]\d{0,2})?$/.test(value)) return;
    setQuantityDrafts((previous) => ({ ...previous, [itemId]: value }));
    const nextQty = Number(value.replace(",", "."));
    if (!Number.isFinite(nextQty) || nextQty <= 0) return;
    setLines((previous) =>
      previous.map((line) =>
        line.item.id === itemId ? { ...line, qty: nextQty } : line,
      ),
    );
  };

  const finishLineQty = (itemId: string) => {
    setQuantityDrafts((previous) => {
      const next = { ...previous };
      delete next[itemId];
      return next;
    });
  };

  const removeLine = (itemId: string) => {
    finishLineQty(itemId);
    setPriceDrafts((previous) => {
      const next = { ...previous };
      delete next[itemId];
      return next;
    });
    setLines((previous) => previous.filter((line) => line.item.id !== itemId));
  };

  const getCost = (item: MenuCatalogItem) =>
    catalog.find((product) => product.id === item.id)?.cost ?? item.cost;

  const setLinePrice = (itemId: string, value: string) => {
    if (!/^\d*(?:[.,]\d{0,2})?$/.test(value)) return;
    setPriceDrafts((previous) => ({ ...previous, [itemId]: value }));
    const price = Number(value.replace(",", "."));
    setLines((previous) =>
      previous.map((line) =>
        line.item.id === itemId
          ? {
              ...line,
              item: { ...line.item, price: Number.isFinite(price) ? price : 0 },
            }
          : line,
      ),
    );
  };

  const updateLinePrice = (itemId: string, diff: number) => {
    setPriceDrafts((previous) => {
      const next = { ...previous };
      delete next[itemId];
      return next;
    });
    setLines((previous) => previous.map((line) =>
      line.item.id === itemId
        ? { ...line, item: { ...line.item, price: Math.max(0, Number((line.item.price + diff).toFixed(2))) } }
        : line,
    ));
  };

  const renderPriceInput = (
    line: OrderLine,
    group: string,
    mobile = false,
  ) => {
    const cost = getCost(line.item);
    const invalid =
      cost == null || line.item.price <= 0 || line.item.price < cost;
    return (
      <NavigableNumberInput
        type="text"
        inputMode="decimal"
        navGroup={group}
        value={priceDrafts[line.item.id] ?? line.item.price}
        onChange={(value) => setLinePrice(line.item.id, value)}
        aria-label={`Precio unitario de ${line.item.name}`}
        aria-invalid={invalid}
        title={
          cost == null ? "Costo no disponible" : `Costo: S/ ${cost.toFixed(2)}`
        }
        className={`${mobile ? "h-9 min-w-0 w-full rounded px-1 text-center text-sm font-bold focus:border-[#96312a] focus:ring-2 focus:ring-[#96312a]/20" : "h-9 w-20 rounded px-1 text-center text-base pointer-coarse:h-11 lg:text-sm"} border text-slate-800 outline-none ${invalid ? "border-red-500 bg-red-50" : "border-slate-300 bg-white"}`}
      />
    );
  };

  const resolveLineKey = ({
    id,
    code,
    name,
  }: {
    id?: unknown;
    code?: unknown;
    name?: unknown;
  }) => {
    const safeId = safeTrim(id);
    if (safeId) return `ID:${safeId}`;

    const safeCode = safeTrim(code).toUpperCase();
    if (safeCode) return `COD:${safeCode}`;

    return `NOM:${safeTrim(name).toUpperCase()}`;
  };

  const handleSave = async () => {
    if (isSaving || isVoiding || changedRemotelyRef.current) return;
    if (lines.length === 0) {
      if (onVoid) {
        setVoidFromEmptySave(true);
        setVoidError("");
        setShowVoidConfirmation(true);
        return;
      }
      toast.error("Agrega productos al pedido.");
      return;
    }
    const invalidPrice = lines.find((line) => {
      const cost = getCost(line.item);
      return cost == null || line.item.price <= 0 || line.item.price < cost;
    });
    if (invalidPrice) {
      const cost = getCost(invalidPrice.item);
      toast.error(
        cost == null
          ? `No se pudo verificar el costo de ${invalidPrice.item.name}.`
          : `El precio de ${invalidPrice.item.name} debe ser mayor que cero y no menor que S/ ${cost.toFixed(2)}.`,
      );
      return;
    }
    const savedNotes = [
      customerName.trim() && `NOMBRE: ${customerName.trim()}`,
      observation.trim(),
    ]
      .filter(Boolean)
      .join("\n")
      .toUpperCase();
    if (savedNotes.length > 300) {
      toast.error(
        "El nombre y la observación no pueden superar 300 caracteres en total.",
      );
      return;
    }

    const items: TableOrderItem[] = lines.map((line) => ({
      id: line.item.id,
      code: line.item.code,
      detalleId: toPositiveIntegerLoose(line.item.detalleId) || undefined,
      name: line.item.name,
      category: line.item.category,
      price: line.item.price,
      cost: getCost(line.item),
      qty: line.qty,
      amount: Number((line.item.price * line.qty).toFixed(2)),
    }));

    const nextOrder: TableOrder = {
      code: generatedCode,
      total: Number(total.toFixed(2)),
      items,
      notes: observation.trim() || undefined,
      customerName: customerName.trim() || undefined,
      backendOrderId: initialOrder?.backendOrderId,
      serie: initialOrder?.serie,
      numero: initialOrder?.numero,
      updatedAt: new Date().toISOString(),
    };

    const currentQtyByKey = new Map<
      string,
      { qty: number; descripcion: string }
    >();
    for (const line of lines) {
      const key = resolveLineKey({
        id: line.item.id,
        code: line.item.code,
        name: line.item.name,
      });
      const prev = currentQtyByKey.get(key);
      currentQtyByKey.set(key, {
        qty: (prev?.qty ?? 0) + Math.max(0, Number(line.qty) || 0),
        descripcion: safeTrim(line.item.name) || "ITEM",
      });
    }

    const initialQtyByKey = new Map<string, number>();
    for (const item of initialOrder?.items ?? []) {
      const key = resolveLineKey({
        id: item.id,
        code: item.code,
        name: item.name,
      });
      const prev = initialQtyByKey.get(key) ?? 0;
      initialQtyByKey.set(key, prev + Math.max(0, Number(item.qty) || 0));
    }

    const dispatchItems: DispatchTicketLine[] = [];
    for (const [key, current] of currentQtyByKey.entries()) {
      const initialQty = initialQtyByKey.get(key) ?? 0;
      const delta = Math.max(0, current.qty - initialQty);
      if (delta > 0) {
        dispatchItems.push({
          cantidad: Number(delta.toFixed(3)),
          descripcion: current.descripcion,
        });
      }
    }

    try {
      setIsSaving(true);
      const saved = await onSave({
        order: nextOrder,
        itemCount,
        dispatchItems,
      });
      if (saved === false) return;
    } finally {
      setIsSaving(false);
    }
  };

  const handleVoid = async () => {
    if (isSaving || isVoiding || changedRemotelyRef.current) return;

    if (!onVoid) {
      onClose();
      return;
    }

    setIsVoiding(true);
    setVoidError("");
    try {
      const currentRevision = await fetchMesaRevision(table.id);
      if (!currentRevision) {
        setVoidError("No se pudo verificar el pedido. Intenta nuevamente.");
        return;
      }
      if (currentRevision !== revisionMesa || changedRemotelyRef.current) {
        changedRemotelyRef.current = true;
        setChangedRemotely(true);
        setShowVoidConfirmation(false);
        return;
      }
      const error = await onVoid();
      if (error) setVoidError(error);
      else onClose();
    } finally {
      setIsVoiding(false);
    }
  };

  return (
    <div className="flex h-[calc(100dvh-1rem)] min-h-[31rem] min-w-0 flex-col gap-2 sm:h-[calc(100dvh-6rem)] lg:h-[min(720px,calc(100dvh-7rem))] lg:gap-3">
      {changedRemotely && (
        <p
          role="alert"
          className="rounded-md bg-amber-100 px-3 py-2 text-sm font-medium text-amber-900"
        >
          El pedido de esta mesa cambió desde que lo abriste. Cierra y vuelve a
          abrirlo antes de guardar o anular.
        </p>
      )}
      <div className="relative flex min-h-11 shrink-0 items-center justify-center rounded-t bg-cyan-600 px-12 py-2 text-center text-sm font-bold text-white">
        ORDEN DE PEDIDO {tableLabels.join(", ")}
        <button
          type="button"
          onClick={onClose}
          disabled={isVoiding}
          aria-label="Cerrar orden de pedido"
          title="Cerrar"
          className="absolute right-0 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-md text-white hover:bg-cyan-700 focus-visible:outline-2 focus-visible:outline-white"
        >
          <X size={20} />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileTab("PRODUCTOS")}
          aria-pressed={mobileTab === "PRODUCTOS"}
          className={`inline-flex h-12 items-center justify-center gap-2 rounded-lg border text-sm font-bold transition-colors ${
            mobileTab === "PRODUCTOS"
              ? "border-[#ff8a00] bg-[#ff8a00] text-white"
              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
          }`}
        >
          <Search size={17} />
          Productos
        </button>
        <button
          type="button"
          onClick={() => setMobileTab("CARRITO")}
          aria-pressed={mobileTab === "CARRITO"}
          className={`inline-flex h-12 items-center justify-center gap-2 rounded-lg border text-sm font-bold transition-colors ${
            mobileTab === "CARRITO"
              ? "border-[#ff8a00] bg-[#ff8a00] text-white"
              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
          }`}
        >
          <ShoppingCart size={17} />
          Carrito ({itemCount})
        </button>
      </div>

      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(125px,0.32fr)_minmax(0,1fr)_minmax(395px,1.15fr)]">
        <aside className="hidden min-h-0 min-w-0 flex-col rounded-lg border border-orange-300 bg-[#ff8a00] p-2 lg:flex">
          <p className="mb-2 text-xs font-bold text-white">Categoria</p>
          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain pr-1">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`block w-full rounded px-2 py-2 text-left text-xs font-bold transition-colors ${
                  category === cat
                    ? "bg-white text-[#ff8a00]"
                    : "text-white hover:bg-[#ff9a2e]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </aside>

        <section
          className={`min-h-0 min-w-0 flex-col gap-2 rounded-lg border border-slate-300 bg-white p-2 sm:p-3 lg:flex ${
            mobileTab === "PRODUCTOS" ? "flex" : "hidden"
          }`}
        >
          <label className="flex shrink-0 items-center gap-2 lg:hidden">
            <span className="text-xs font-bold text-slate-700">Categoría</span>
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="h-11 min-w-0 flex-1 rounded-md border border-orange-300 bg-white px-3 text-base font-semibold text-slate-800 focus:border-orange-500"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar descripcion o codigo"
              className="h-11 min-w-0 rounded-md border border-slate-300 px-3 text-base outline-none ring-[#96312a]/20 focus:border-[#96312a] focus:ring-2 lg:text-sm"
            />
            <div className="inline-flex h-11 items-center rounded-md border border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-700">
              {filteredProducts.length}
            </div>
          </div>

          <div className="min-h-0 flex-1 sm:hidden">
            <div className="h-full min-h-0 space-y-2 overflow-y-auto pr-1">
              {filteredProducts.length === 0 ? (
                <div className="rounded-md border border-slate-200 px-3 py-6 text-center text-sm font-semibold text-slate-400">
                  Sin productos
                </div>
              ) : (
                filteredProducts.map((product) => (
                  <article
                    key={product.id}
                    className="grid grid-cols-[minmax(0,1fr)_48px] gap-3 rounded-md border border-slate-200 bg-white p-3"
                  >
                    <div className="min-w-0">
                      <p className="break-words text-sm font-bold leading-snug text-slate-800">
                        {product.name}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-slate-500">
                        S/. {product.price.toFixed(2)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => addItem(product)}
                      aria-label={`Agregar ${product.name}`}
                      title="Agregar"
                      className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-slate-300 bg-[#ff8a00] text-white hover:bg-[#e97d00]"
                    >
                      <Plus size={18} />
                    </button>
                  </article>
                ))
              )}
            </div>
          </div>

          <div className="hidden min-h-0 flex-1 overflow-y-auto rounded-md border border-slate-300 sm:block">
            <table className="min-w-full text-xs">
              <thead className="sticky top-0 bg-slate-100">
                <tr>
                  <th className="px-2 py-2 text-left">Descripcion</th>
                  <th className="px-2 py-2 text-right">Precio</th>
                  <th className="px-2 py-2 text-right">+</th>
                </tr>
              </thead>
              <tbody>
                {filteredProducts.length === 0 ? (
                  <tr>
                    <td
                      colSpan={3}
                      className="px-2 py-6 text-center font-semibold text-slate-400"
                    >
                      Sin productos
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((product) => (
                    <tr key={product.id} className="border-t border-slate-200">
                      <td className="px-2 py-2 font-semibold text-slate-700">
                        {product.name}
                      </td>
                      <td className="px-2 py-2 text-right">
                        {product.price.toFixed(2)}
                      </td>
                      <td className="px-2 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => addItem(product)}
                          aria-label={`Agregar ${product.name}`}
                          title="Agregar"
                          className="inline-flex size-8 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 pointer-coarse:size-11"
                        >
                          <Plus size={16} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="sticky bottom-0 flex justify-end border-t border-slate-200 bg-white/95 pt-2 text-right lg:hidden">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase text-slate-500">
                Total
              </p>
              <p className="truncate text-base font-bold text-slate-900">
                S/. {total.toFixed(2)}
              </p>
            </div>
          </div>
        </section>

        <section
          className={`min-h-0 min-w-0 flex-col gap-2 rounded-lg border border-slate-300 bg-white p-2 sm:p-3 lg:flex ${
            mobileTab === "CARRITO" ? "flex" : "hidden"
          }`}
        >
          <TextField
            fullWidth
            size="small"
            label="Nombre"
            value={customerName}
            onChange={(event) => setCustomerName(event.target.value)}
            inputProps={{ maxLength: 200 }}
            sx={orderFieldSx}
          />
          <TextField
            fullWidth
            size="small"
            label="Observación"
            multiline
            value={observation}
            onChange={(event) => setObservation(event.target.value)}
            rows={2}
            sx={orderFieldSx}
          />

          <div className="min-h-0 flex-1 sm:hidden">
            <div className="h-full min-h-0 space-y-2 overflow-y-auto pr-1">
              {lines.length === 0 ? (
                <div className="rounded-md border border-slate-200 px-3 py-6 text-center text-sm font-semibold text-slate-400">
                  Sin productos
                </div>
              ) : (
                lines.map((line) => (
                  <article
                    key={line.item.id}
                    className="rounded-md border border-slate-200 bg-white p-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="min-w-0 break-words text-sm font-bold leading-snug text-slate-800">
                        {line.item.name}
                      </p>
                      <button
                        type="button"
                        onClick={() => removeLine(line.item.id)}
                        aria-label={`Eliminar ${line.item.name}`}
                        title="Eliminar"
                        className="inline-flex h-9 w-9 flex-none items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                    <div className="ml-auto mt-4 flex w-44 max-w-full flex-col gap-3">
                    <div className="relative flex items-center gap-1 rounded-md border border-slate-300 bg-slate-50 p-1">
                        <span className="pointer-events-none absolute left-2 top-0 -translate-y-1/2 bg-white px-1 text-[11px] font-medium leading-none text-slate-600">Precio unitario (S/)</span>
                        <button type="button" onClick={() => updateLinePrice(line.item.id, -1)} aria-label={`Reducir precio unitario de ${line.item.name}`} title="Reducir precio en S/ 1" className="inline-flex h-9 w-8 shrink-0 items-center justify-center rounded bg-white text-slate-700 hover:bg-slate-100"><Minus size={16} /></button>
                        {renderPriceInput(line, "order-price-mobile", true)}
                        <button type="button" onClick={() => updateLinePrice(line.item.id, 1)} aria-label={`Aumentar precio unitario de ${line.item.name}`} title="Aumentar precio en S/ 1" className="inline-flex h-9 w-8 shrink-0 items-center justify-center rounded bg-white text-slate-700 hover:bg-slate-100"><Plus size={16} /></button>
                    </div>
                    <div className="relative flex items-center gap-1 rounded-md border border-slate-300 bg-slate-50 p-1">
                      <span className="pointer-events-none absolute left-2 top-0 -translate-y-1/2 bg-white px-1 text-[11px] font-medium leading-none text-slate-600">Cantidad</span>
                      <button
                        type="button"
                        onClick={() => updateQty(line.item.id, -1)}
                        aria-label={`Restar ${line.item.name}`}
                        title="Restar"
                        className="inline-flex h-9 w-8 shrink-0 items-center justify-center rounded bg-white text-slate-700 hover:bg-slate-100"
                      >
                        <Minus size={16} />
                      </button>
                      <NavigableNumberInput
                        type="text"
                        navGroup="order-quantity-mobile"
                        inputMode="decimal"
                        value={quantityDrafts[line.item.id] ?? line.qty}
                        onChange={(value) => setLineQty(line.item.id, value)}
                        onBlur={() => finishLineQty(line.item.id)}
                        aria-label={`Cantidad de ${line.item.name}`}
                        className="h-9 min-w-0 w-full rounded border border-slate-300 bg-white text-center text-sm font-bold text-slate-800 outline-none ring-[#96312a]/20 [appearance:textfield] focus:border-[#96312a] focus:ring-2 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                      />
                      <button
                        type="button"
                        onClick={() => updateQty(line.item.id, 1)}
                        aria-label={`Sumar ${line.item.name}`}
                        title="Sumar"
                        className="inline-flex h-9 w-8 shrink-0 items-center justify-center rounded bg-white text-slate-700 hover:bg-slate-100"
                      >
                        <Plus size={16} />
                      </button>
                    </div>
                    </div>
                    <div className="mt-2 border-t border-slate-200 pt-2 text-right">
                      <p className="text-xs font-semibold text-slate-600">Importe total</p>
                      <p className="text-2xl font-bold text-slate-900">
                        S/. {(line.item.price * line.qty).toFixed(2)}
                      </p>
                    </div>
                  </article>
                ))
              )}
            </div>
          </div>

          <div className="hidden min-h-0 flex-1 overflow-auto overscroll-contain rounded-md border border-slate-300 sm:block">
            <table className="min-w-full text-xs">
              <thead className="sticky top-0 bg-slate-100">
                <tr>
                  <th className="px-2 py-2 text-left">Descripcion</th>
                  <th className="px-2 py-2 text-right">Cant</th>
                  <th className="px-2 py-2 text-right">Precio unit.</th>
                  <th className="px-2 py-2 text-right">Importe</th>
                  <th className="px-2 py-2 text-right">Accion</th>
                </tr>
              </thead>
              <tbody>
                {lines.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-2 py-6 text-center font-semibold text-slate-400"
                    >
                      Sin productos
                    </td>
                  </tr>
                ) : (
                  lines.map((line) => (
                    <tr
                      key={line.item.id}
                      className="border-t border-slate-200"
                    >
                      <td className="px-2 py-2 font-semibold text-slate-700">
                        {line.item.name}
                      </td>
                      <td className="px-2 py-2 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => updateQty(line.item.id, -1)}
                            aria-label={`Restar ${line.item.name}`}
                            title="Restar"
                            className="inline-flex size-9 items-center justify-center rounded border border-slate-300 bg-white hover:bg-slate-100 pointer-coarse:h-11 pointer-coarse:w-8"
                          >
                            <Minus size={14} />
                          </button>
                          <NavigableNumberInput
                            type="text"
                            navGroup="order-quantity-desktop"
                            inputMode="decimal"
                            value={quantityDrafts[line.item.id] ?? line.qty}
                            onChange={(value) =>
                              setLineQty(line.item.id, value)
                            }
                            onBlur={() => finishLineQty(line.item.id)}
                            aria-label={`Cantidad de ${line.item.name}`}
                            className="h-9 w-20 rounded border border-slate-300 bg-white px-1 text-center text-base text-slate-800 outline-none ring-[#96312a]/20 focus:border-[#96312a] focus:ring-2 pointer-coarse:h-11 lg:text-sm"
                          />
                          <button
                            type="button"
                            onClick={() => updateQty(line.item.id, 1)}
                            aria-label={`Sumar ${line.item.name}`}
                            title="Sumar"
                            className="inline-flex size-9 items-center justify-center rounded border border-slate-300 bg-white hover:bg-slate-100 pointer-coarse:h-11 pointer-coarse:w-8"
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                      </td>
                      <td className="px-2 py-2 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => updateLinePrice(line.item.id, -1)}
                            aria-label={`Reducir precio unitario de ${line.item.name}`}
                            title="Reducir precio en S/ 1"
                            className="inline-flex size-9 items-center justify-center rounded border border-slate-300 bg-white hover:bg-slate-100 pointer-coarse:h-11 pointer-coarse:w-8"
                          >
                            <Minus size={14} />
                          </button>
                          {renderPriceInput(line, "order-price-desktop")}
                          <button
                            type="button"
                            onClick={() => updateLinePrice(line.item.id, 1)}
                            aria-label={`Aumentar precio unitario de ${line.item.name}`}
                            title="Aumentar precio en S/ 1"
                            className="inline-flex size-9 items-center justify-center rounded border border-slate-300 bg-white hover:bg-slate-100 pointer-coarse:h-11 pointer-coarse:w-8"
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                      </td>
                      <td className="px-2 py-2 text-right">
                        {(line.item.price * line.qty).toFixed(2)}
                      </td>
                      <td className="px-2 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => removeLine(line.item.id)}
                          aria-label={`Eliminar ${line.item.name}`}
                          title="Eliminar"
                          className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="grid shrink-0 grid-cols-3 gap-2 border-t border-slate-200 pt-2">
            <button
              type="button"
              onClick={() => {
                void handleSave();
              }}
              disabled={isSaving || isVoiding || changedRemotely}
              className="inline-flex h-11 items-center justify-center rounded-md border-2 border-slate-300 bg-[#ff8a00] px-2 text-xs font-bold text-white hover:bg-[#e97d00] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
            >
              {isSaving ? "Guardando..." : "Guardar"}
            </button>
            <button
              type="button"
              disabled={isSaving || isVoiding || Boolean(initialOrder)}
              title={
                initialOrder
                  ? "Anula el pedido actual antes de crear uno nuevo"
                  : undefined
              }
              onClick={() => {
                if (initialOrder) return;
                setLines([]);
                setQuantityDrafts({});
                setPriceDrafts({});
                setObservation("");
                setCustomerName("");
                setSearch("");
                setCategory("TODOS");
              }}
              className="inline-flex h-11 items-center justify-center rounded-md border-2 border-slate-300 bg-white px-2 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Nuevo
            </button>
            <button
              type="button"
              onClick={() => {
                setVoidFromEmptySave(false);
                setVoidError("");
                setShowVoidConfirmation(true);
              }}
              disabled={
                isSaving ||
                isVoiding ||
                changedRemotely ||
                (!onVoid && !hasDraft)
              }
              className="inline-flex h-11 items-center justify-center rounded-md border border-red-300 bg-red-50 px-2 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50"
            >
              {isVoiding ? "Anulando…" : "Anular"}
            </button>
          </div>
          <div className="grid shrink-0 grid-cols-2 gap-2" aria-live="polite">
            <div className="rounded-md bg-[#4a005f] px-3 py-3 text-white">
              <p className="text-xs font-semibold uppercase">Ítems</p>
              <p className="text-xl font-bold">{itemCount}</p>
            </div>
            <div className="rounded-md bg-[#4a005f] px-3 py-3 text-right text-white">
              <p className="text-xs font-semibold uppercase">Total</p>
              <p className="text-xl font-bold">S/ {total.toFixed(2)}</p>
            </div>
          </div>
        </section>
      </div>
      <Dialog
        open={showVoidConfirmation}
        onClose={() => {
          if (!isVoiding) setShowVoidConfirmation(false);
        }}
        disableEscapeKeyDown={isVoiding}
        aria-labelledby="void-order-title"
        aria-describedby="void-order-description"
        maxWidth="xs"
        fullWidth
        slotProps={{
          paper: { sx: { m: 2, width: "calc(100% - 32px)", borderRadius: 3 } },
        }}
      >
        <DialogTitle id="void-order-title" sx={{ pb: 1, fontWeight: 700 }}>
          {voidFromEmptySave ? "¿Guardar sin productos?" : onVoid ? "¿Anular pedido?" : "¿Descartar borrador?"}
        </DialogTitle>
        <DialogContent>
          <p
            id="void-order-description"
            className="text-sm leading-relaxed text-slate-600"
          >
            {voidFromEmptySave
              ? "Al quitar todos los productos, el pedido quedará anulado y se liberará la mesa."
              : onVoid
              ? `El pedido de ${mesaLabel(table)} quedará anulado.`
              : "Se perderán los cambios de este pedido sin guardar."}
          </p>
          {voidError && (
            <p
              role="alert"
              className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800"
            >
              {voidError}
            </p>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pt: 0, pb: 2.5, gap: 1 }}>
          <Button
            autoFocus
            variant="outlined"
            color="inherit"
            disabled={isVoiding}
            onClick={() => setShowVoidConfirmation(false)}
            sx={{ flex: 1, minHeight: 44, textTransform: "none" }}
          >
            Volver
          </Button>
          <Button
            variant="contained"
            color="error"
            disabled={isVoiding}
            onClick={() => void handleVoid()}
            sx={{ flex: 1, minHeight: 44, textTransform: "none" }}
          >
            {isVoiding ? "Anulando…" : voidFromEmptySave ? "Anular y liberar" : onVoid ? "Anular pedido" : "Descartar"}
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}

type PaymentDialogContentProps = {
  table: RestaurantTable;
  order: TableOrder;
  onClose: () => void;
  onSave: (order: TableOrder) => void;
};

function PaymentDialogContent({
  table,
  order,
  onClose,
  onSave,
}: PaymentDialogContentProps) {
  const [method, setMethod] = useState<TablePaymentMethod>(
    order.payment?.method ?? "EFECTIVO",
  );
  const [receivedInput, setReceivedInput] = useState(
    order.payment?.method === "EFECTIVO"
      ? order.payment.received.toFixed(2)
      : order.total.toFixed(2),
  );
  const [ticketNumber] = useState(order.ticket?.number || createTicketNumber());

  const receivedAmount =
    method === "EFECTIVO" ? parseMoneyInput(receivedInput) : order.total;
  const change = Math.max(0, receivedAmount - order.total);
  const pending = Math.max(0, order.total - receivedAmount);
  const previewPaidAt = order.payment?.paidAt ?? new Date().toISOString();

  const handleSave = () => {
    if (order.total <= 0) {
      toast.error("El pedido no tiene total.");
      return;
    }
    if (method === "EFECTIVO" && pending > 0) {
      toast.error("El monto recibido es menor al total.");
      return;
    }

    const now = new Date().toISOString();
    onSave({
      ...order,
      payment: {
        method,
        received: Number(receivedAmount.toFixed(2)),
        change: Number(change.toFixed(2)),
        paidAt: now,
      },
      ticket: {
        number: ticketNumber,
        issuedAt: now,
      },
      updatedAt: now,
    });
  };

  return (
    <div className="space-y-3">
      <div className="rounded-md bg-cyan-600 py-2 text-center text-sm font-bold text-white">
        PAGO
      </div>

      <div className="grid gap-3 lg:grid-cols-[280px_1fr]">
        <section className="space-y-2 rounded-lg border border-slate-300 bg-white p-3">
          <div className="rounded-md border border-slate-300 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700">
            {mesaLabel(table)} · {order.code}
          </div>

          <label className="space-y-1">
            <span className="text-xs font-semibold text-slate-700">Metodo</span>
            <select
              value={method}
              onChange={(event) =>
                setMethod(event.target.value as TablePaymentMethod)
              }
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-800 outline-none ring-[#96312a]/20 transition focus:border-[#96312a] focus:ring-2"
            >
              {PAYMENT_METHODS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-xs font-semibold text-slate-700">
              Recibido
            </span>
            <input
              type="number"
              min={0}
              step="0.01"
              data-no-uppercase="true"
              value={
                method === "EFECTIVO" ? receivedInput : order.total.toFixed(2)
              }
              onChange={(event) => setReceivedInput(event.target.value)}
              disabled={method !== "EFECTIVO"}
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-800 outline-none ring-[#96312a]/20 transition [appearance:textfield] focus:border-[#96312a] focus:ring-2 disabled:bg-slate-100 disabled:text-slate-500 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
          </label>

          <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
            <div className="rounded-md border border-slate-300 bg-slate-50 px-2 py-2 text-slate-700">
              Total: {toMoney(order.total)}
            </div>
            <div className="rounded-md border border-slate-300 bg-slate-50 px-2 py-2 text-slate-700">
              Vuelto: {toMoney(change)}
            </div>
          </div>

          {method === "EFECTIVO" && pending > 0 ? (
            <p className="rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-700">
              Falta: {toMoney(pending)}
            </p>
          ) : null}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex h-10 items-center justify-center rounded-md border-2 border-slate-300 bg-[#ff8a00] text-xs font-bold text-white transition-colors hover:bg-[#e97d00]"
            >
              Guardar pago
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 items-center justify-center rounded-md border border-slate-300 bg-white text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100"
            >
              Salir
            </button>
          </div>
        </section>

        <section className="rounded-lg border border-slate-300 bg-white p-3">
          <div className="space-y-1 border-b border-dashed border-slate-300 pb-2 text-center">
            <p className="text-sm font-bold text-slate-900">TICKET</p>
            <p className="text-[11px] font-semibold text-slate-600">
              {ticketNumber}
            </p>
          </div>
          <div className="mt-2 space-y-1 text-xs font-semibold text-slate-700">
            <p>{mesaLabel(table)}</p>
            <p>Pedido: {order.code}</p>
            <p>Metodo: {PAYMENT_METHOD_LABEL[method]}</p>
            <p>Hora: {toDateTime(previewPaidAt)}</p>
          </div>
          <div className="mt-2 max-h-56 overflow-y-auto rounded-md border border-slate-300">
            <table className="min-w-full text-xs">
              <tbody>
                {(order.items ?? []).map((item) => (
                  <tr key={item.id} className="border-t border-slate-200">
                    <td className="px-2 py-1 font-semibold text-slate-700">
                      {item.name}
                    </td>
                    <td className="px-2 py-1 text-right">{item.qty}</td>
                    <td className="px-2 py-1 text-right">
                      {toMoney(item.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-2 space-y-1 rounded-md bg-slate-900 px-3 py-2 text-xs font-bold text-white">
            <p className="flex items-center justify-between">
              <span>Total</span>
              <span>{toMoney(order.total)}</span>
            </p>
            <p className="flex items-center justify-between">
              <span>Recibido</span>
              <span>{toMoney(receivedAmount)}</span>
            </p>
            <p className="flex items-center justify-between">
              <span>Vuelto</span>
              <span>{toMoney(change)}</span>
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}

type TicketDialogContentProps = {
  table: RestaurantTable;
  order: TableOrder;
  onClose: () => void;
  onRelease: () => void;
};

function TicketDialogContent({
  table,
  order,
  onClose,
  onRelease,
}: TicketDialogContentProps) {
  const [isMobileViewport, setIsMobileViewport] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(max-width: 767px)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const media = window.matchMedia("(max-width: 767px)");
    const onChange = (event: MediaQueryListEvent) => {
      setIsMobileViewport(event.matches);
    };
    media.addEventListener("change", onChange);
    return () => {
      media.removeEventListener("change", onChange);
    };
  }, []);

  const itemCount = useMemo(
    () => (order.items ?? []).reduce((sum, item) => sum + item.qty, 0),
    [order.items],
  );

  const ticketPreviewProps = useMemo(() => {
    const mappedItems = (order.items ?? []).map((item, index) => {
      const numericId = Number(String(item.id).replace(/\D/g, ""));
      return {
        productId:
          Number.isFinite(numericId) && numericId > 0 ? numericId : index + 1,
        codigo: item.code || `ITM-${index + 1}`,
        nombre: item.name || `ITEM ${index + 1}`,
        unidadMedida: "UND",
        precio:
          Number(item.price) ||
          Number(item.amount) / (Number(item.qty) > 0 ? Number(item.qty) : 1) ||
          0,
        cantidad: Number(item.qty) > 0 ? Number(item.qty) : 1,
      };
    });

    return {
      clientName: mesaLabel(table),
      clientId: "-",
      docType: "boleta" as const,
      paymentMethod: order.payment
        ? PAYMENT_METHOD_LABEL[order.payment.method]
        : "Pendiente",
      items: mappedItems,
      totals: {
        subTotal: Number(order.total || 0),
        total: Number(order.total || 0),
        itemCount,
      },
      noteId: table.id,
      documentNumber: order.ticket?.number || order.code,
      summary: {
        operacionGravada: Number(order.total || 0),
        descuento: 0,
        showDiscount: false,
        subtotal: Number(order.total || 0),
        igv: 0,
        total: Number(order.total || 0),
      },
    };
  }, [
    itemCount,
    order.code,
    order.items,
    order.payment,
    order.ticket?.number,
    order.total,
    table,
  ]);

  const previewKey = useMemo(
    () =>
      [
        table.id,
        order.code,
        order.ticket?.number ?? "",
        order.total.toFixed(2),
        itemCount,
      ].join("|"),
    [itemCount, order.code, order.ticket?.number, order.total, table.id],
  );

  return (
    <div className="space-y-3">
      <div className="rounded-md bg-cyan-600 py-2 text-center text-sm font-bold text-white">
        TICKET
      </div>

      <section className="rounded-lg border border-slate-300 bg-white p-3">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_180px]">
          <div className="overflow-hidden rounded-lg border border-slate-300 bg-white">
            {isMobileViewport ? (
              <div className="p-3 text-xs font-semibold text-slate-600">
                Vista PDF deshabilitada en celular.
              </div>
            ) : (
              <div className="h-[min(60dvh,38rem)]">
                <Suspense
                  fallback={
                    <p role="status" className="p-3">
                      Cargando ticket…
                    </p>
                  }
                >
                  <TicketPreview key={previewKey} {...ticketPreviewProps} />
                </Suspense>
              </div>
            )}
          </div>

          <div className="space-y-2 rounded-lg border border-slate-300 bg-slate-50 p-2 text-xs font-semibold text-slate-700">
            <p>{mesaLabel(table)}</p>
            <p>Ticket: {order.ticket?.number ?? "-"}</p>
            <p>Total: {toMoney(order.total)}</p>
            <p>Items: {itemCount}</p>
            <p>
              Metodo:{" "}
              {order.payment ? PAYMENT_METHOD_LABEL[order.payment.method] : "-"}
            </p>
            <p>
              Hora:{" "}
              {toDateTime(order.payment?.paidAt ?? order.ticket?.issuedAt)}
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onRelease}
          className="inline-flex h-10 items-center justify-center rounded-md border-2 border-slate-300 bg-[#ff8a00] text-xs font-bold text-white transition-colors hover:bg-[#e97d00]"
        >
          Cobrar y liberar
        </button>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-10 items-center justify-center rounded-md border border-slate-300 bg-white text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100"
        >
          Cerrar
        </button>
      </div>
    </div>
  );
}

export default function TablesBoardPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const tables = useTablesStore((state) => state.tables);
  const fetchTables = useTablesStore((state) => state.fetchTables);
  const setTableStatus = useTablesStore((state) => state.setTableStatus);
  const saveOrder = useTablesStore((state) => state.saveOrder);
  const clearOrder = useTablesStore((state) => state.clearOrder);
  const releaseTable = useTablesStore((state) => state.releaseTable);
  const resetTables = useTablesStore((state) => state.resetTables);
  const openDialog = useDialogStore((state) => state.openDialog);
  const closeDialog = useDialogStore((state) => state.closeDialog);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("TODAS");
  const [zoneFilter, setZoneFilter] = useState("TODAS");
  const [sortMode, setSortMode] = useState<SortMode>("CODIGO");
  const [menuCatalog, setMenuCatalog] = useState<MenuCatalogItem[]>(
    DEFAULT_MENU_PRODUCTS,
  );

  const [activeTableId, setActiveTableId] = useState<number | null>(null);
  const [openingTableId, setOpeningTableId] = useState<number | null>(null);
  const [loadingCombine, setLoadingCombine] = useState(false);
  const [loadingChangeTable, setLoadingChangeTable] = useState(false);
  const selectionCacheRef = useRef(new Map<number, MesaSelectionResult>());
  const openingTableRef = useRef<number | null>(null);
  const selectionVersionRef = useRef(0);
  const mesaVersionsRef = useRef(new Map<number, number>());
  const boardMountedRef = useRef(false);
  const realtimeRefreshTimerRef = useRef<
    ReturnType<typeof setTimeout> | undefined
  >(undefined);
  const consumedLocationKeysRef = useRef<Set<string>>(new Set());
  const handleTableClickRef = useRef<(table: RestaurantTable) => Promise<void>>(
    async () => {},
  );

  useEffect(() => {
    boardMountedRef.current = true;
    return () => {
      boardMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    void fetchTables({ page: 1, pageSize: 100 });
  }, [fetchTables]);

  useEffect(
    () => () => {
      if (realtimeRefreshTimerRef.current)
        clearTimeout(realtimeRefreshTimerRef.current);
    },
    [],
  );
  const invalidateRealtime = (change: MesasEvent) => {
    const ids = Array.isArray(change.mesas)
      ? change.mesas.filter((id) => Number.isInteger(id) && id > 0)
      : [];
    if (!ids.length) {
      selectionVersionRef.current += 1;
    } else {
      ids.forEach((id) => mesaVersionsRef.current.set(id, (mesaVersionsRef.current.get(id) ?? 0) + 1));
    }
    if (ids.length) {
      ids.forEach((id) => selectionCacheRef.current.delete(id));
    } else {
      selectionCacheRef.current.clear();
    }
    window.dispatchEvent(
      new CustomEvent(MESAS_CHANGED_EVENT, {
        detail: { ...change, mesas: ids },
      }),
    );
    if (
      ids.length &&
      ["OCUPADA", "LIBRE", "DISPONIBLE", "RESERVADA"].includes(
        String(change.estado ?? "").toUpperCase(),
      )
    ) {
      ids.forEach((id) => {
        clearOrder(id);
        setTableStatus(id, toTableStatusFromMesaSelection(change.estado));
      });
    } else {
      if (realtimeRefreshTimerRef.current)
        clearTimeout(realtimeRefreshTimerRef.current);
      realtimeRefreshTimerRef.current = setTimeout(
        () => void fetchTables({ page: 1, pageSize: 100 }),
        250,
      );
    }
  };
  const realtimeConnected = useMesasRealtime({
    enabled: true,
    onChange: invalidateRealtime,
    onSync: () => invalidateRealtime({}),
  });

  useEffect(() => {
    let cancelled = false;

    const loadCatalog = async () => {
      const fromApi = await fetchTablesCatalog();
      if (cancelled || fromApi.length === 0) return;
      setMenuCatalog(fromApi);
    };

    void loadCatalog();

    return () => {
      cancelled = true;
    };
  }, []);

  const zones = useMemo(
    () =>
      Array.from(new Set(tables.map((table) => table.zone))).sort(byTableCode),
    [tables],
  );
  const effectiveZoneFilter =
    zoneFilter === "TODAS" || zones.includes(zoneFilter) ? zoneFilter : "TODAS";

  const visibleTables = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    const filtered = tables.filter((table) => {
      if (statusFilter !== "TODAS" && table.status !== statusFilter)
        return false;
      if (
        effectiveZoneFilter !== "TODAS" &&
        table.zone !== effectiveZoneFilter
      ) {
        return false;
      }
      if (!normalizedSearch) return true;

      const fields = [
        table.code,
        table.zone,
        STATUS_LABEL[table.status],
        table.order?.code ?? "",
      ]
        .join(" ")
        .toLowerCase();

      return fields.includes(normalizedSearch);
    });

    switch (sortMode) {
      case "CODIGO":
        return [...filtered].sort((a, b) => byTableCode(a.code, b.code));
      case "ZONA":
        return [...filtered].sort((a, b) => {
          const zoneComparison = byTableCode(a.zone, b.zone);
          if (zoneComparison !== 0) return zoneComparison;
          return byTableCode(a.code, b.code);
        });
      case "PEDIDO":
        return [...filtered].sort((a, b) => {
          const orderComparison =
            Number(Boolean(b.order)) - Number(Boolean(a.order));
          if (orderComparison !== 0) return orderComparison;
          return byTableCode(a.code, b.code);
        });
      case "FLUJO":
      default:
        return [...filtered].sort((a, b) => {
          const statusComparison =
            FLOW_PRIORITY[a.status] - FLOW_PRIORITY[b.status];
          if (statusComparison !== 0) return statusComparison;
          return byTableCode(a.code, b.code);
        });
    }
  }, [tables, search, statusFilter, effectiveZoneFilter, sortMode]);

  const stats = useMemo(() => {
    const totals = {
      available: 0,
      occupied: 0,
      withOrder: 0,
    };

    for (const table of tables) {
      if (table.status === "DISPONIBLE") totals.available += 1;
      if (table.status === "OCUPADA") totals.occupied += 1;
      if (table.order) totals.withOrder += 1;
    }

    return totals;
  }, [tables]);

  const effectiveActiveTableId = useMemo(() => {
    if (visibleTables.length === 0) return null;
    if (activeTableId !== null) {
      const found = visibleTables.some((table) => table.id === activeTableId);
      if (found) return activeTableId;
    }
    return visibleTables[0].id;
  }, [visibleTables, activeTableId]);

  const activeTable = useMemo(
    () => tables.find((table) => table.id === effectiveActiveTableId) ?? null,
    [tables, effectiveActiveTableId],
  );

  const activeCombinationId = activeTable?.combinationId ?? null;

  const activeCombinationTables = useMemo(() => {
    if (!activeCombinationId) return [];
    return tables
      .filter((table) => table.combinationId === activeCombinationId)
      .sort((a, b) => byTableCode(a.code, b.code));
  }, [tables, activeCombinationId]);

  const combinationGroups = useMemo(() => {
    const groups = new Map<string, RestaurantTable[]>();

    for (const table of tables) {
      if (!table.combinationId) continue;
      const current = groups.get(table.combinationId) ?? [];
      current.push(table);
      groups.set(table.combinationId, current);
    }

    return Array.from(groups.values())
      .map((group) => [...group].sort((a, b) => byTableCode(a.code, b.code)))
      .sort((a, b) => byTableCode(a[0]?.code ?? "", b[0]?.code ?? ""));
  }, [tables]);

  const combinationCodesByTableId = useMemo(() => {
    const next = new Map<number, number[]>();

    for (const group of combinationGroups) {
      const ids = group.map((table) => table.id);
      for (const table of group) {
        next.set(table.id, ids);
      }
    }

    return next;
  }, [combinationGroups]);

  const tableLabelById = useMemo(
    () => new Map(tables.map((table) => [table.id, mesaLabel(table)])),
    [tables],
  );

  const resolveTableLabelById = (tableId: number) =>
    tableLabelById.get(tableId) ?? mesaLabelById(tableId);

  const openOrderDialogForTable = (
    table: RestaurantTable,
    initialOrder?: TableOrder,
    initialCode?: string,
    linkedMesaIds?: number[],
    revisionMesa = "",
  ) => {
    const generatedCode =
      String(initialCode ?? "").trim() || `PED-${String(Date.now()).slice(-6)}`;
    const mesasForOrder = Array.from(
      new Set(
        [table.id, ...(linkedMesaIds ?? [])]
          .map((id) => toPositiveInteger(id))
          .filter((id) => id > 0),
      ),
    );
    const mesaNamesById = new Map<number, string>(
      tables.map((item) => [item.id, mesaLabel(item)]),
    );
    const idOrden = toPositiveInteger(initialOrder?.backendOrderId);

    openDialog({
      content: (
        <OrderDialogContent
          table={table}
          mesaIds={mesasForOrder}
          revisionMesa={revisionMesa}
          tableLabels={(linkedMesaIds?.length
            ? mesasForOrder
            : (combinationCodesByTableId.get(table.id) ?? mesasForOrder)
          ).map((id) => mesaNamesById.get(id) || mesaLabelById(id))}
          catalog={menuCatalog}
          initialCode={generatedCode}
          initialOrder={initialOrder}
          onClose={closeDialog}
          onVoid={
            idOrden
              ? async () => {
                  const response = await apiRequest<unknown>({
                    url: buildApiUrl(`/Mesa/pedido/${idOrden}/estado`),
                    method: "PUT",
                    data: { estado: "ANULADO" },
                    fallback: null,
                  });
                  const result = unwrapApiPayload(response);
                  if (!isRecord(result) || !toBooleanFlag(result.ok)) {
                    const message = isAxiosLikeError(response)
                      ? parseApiErrorMessage(
                          (response as { response?: { data?: unknown } })
                            .response?.data,
                        )
                      : "";
                    return message || "No se pudo anular el pedido.";
                  }

                  clearOrder(table.id);
                  selectionCacheRef.current.clear();
                  await fetchTables({ page: 1, pageSize: 100 });
                  toast.success("Pedido anulado.");
                  return null;
                }
              : undefined
          }
          onSave={async ({ order, dispatchItems }) => {
            const waiterForTicket = resolveSessionUsername();
            const payload = buildGuardarPedidoPayload({
              table,
              order,
              usuario: waiterForTicket,
              mesaIds: mesasForOrder,
              mesaNamesById,
              revisionMesa,
            });
            if (!payload) {
              toast.error("Hay items sin producto valido. Revisa el pedido.");
              return false;
            }

            const saveResponse = await apiRequest<unknown>({
              url: buildApiUrl("/Mesa/pedido/guardar"),
              method: "POST",
              data: payload,
              fallback: null,
            });

            if (isAxiosLikeError(saveResponse)) {
              const errorMessage =
                parseApiErrorMessage(
                  (saveResponse as { response?: { data?: unknown } })?.response
                    ?.data,
                ) || "No se pudo guardar el pedido.";
              toast.error(errorMessage);
              return false;
            }

            const parsedResponse = unwrapApiPayload(saveResponse);
            const backendResponse = isRecord(parsedResponse)
              ? (parsedResponse as GuardarPedidoResponseApi)
              : ({} as GuardarPedidoResponseApi);

            if (!isGuardarPedidoSuccess(backendResponse)) {
              const message =
                parseApiErrorMessage(parsedResponse) ||
                "El servidor no confirmo el guardado del pedido.";
              toast.error(message);
              return false;
            }

            selectionCacheRef.current.clear();

            const savedOrderId = toPositiveInteger(backendResponse.idOrden);
            const orderIdForCombine =
              savedOrderId ||
              toPositiveInteger(order.backendOrderId) ||
              toPositiveInteger(payload.idOrden);
            await syncMesasCombinadas({
              idOrden: orderIdForCombine,
              mesaIds: payload.mesas,
            });
            const refreshed = await fetchOrderByMesa(table.id, payload.serie);
            const orderToPersist =
              refreshed?.order ??
              ({
                ...order,
                backendOrderId: savedOrderId || order.backendOrderId,
                serie: payload.serie,
                numero: safeTrim(order.numero) || safeTrim(payload.numero),
                updatedAt: new Date().toISOString(),
              } as TableOrder);

            saveOrder(table.id, orderToPersist);
            setTableStatus(table.id, "OCUPADA");
            if (dispatchItems.length > 0) {
              void printDispatchTicketForMozo({
                table,
                order: orderToPersist,
                waiterName: waiterForTicket,
                dispatchItems,
              });
            }
            await fetchTables({ page: 1, pageSize: 100 });
            setActiveTableId(table.id);
            closeDialog();
            toast.success("Se registró correctamente.");
            return true;
          }}
        />
      ),
      maxWidth: "xl",
      fullWidth: true,
      mobileFullScreen: true,
      hideCancelButton: true,
      disableBackdropClose: false,
    });
  };

  const handleOpenOrderDialog = () => {
    if (!activeTable) {
      toast.error("Selecciona una mesa.");
      return;
    }
    void handleTableClick(activeTable);
  };

  const handleTableClick = async (table: RestaurantTable) => {
    if (openingTableRef.current !== null) return;

    setActiveTableId(table.id);
    openingTableRef.current = table.id;
    setOpeningTableId(table.id);

    try {
      let selectionFromApi = selectionCacheRef.current.get(table.id);
      if (!selectionFromApi) {
        for (let attempt = 0; attempt < 3; attempt += 1) {
          const version = selectionVersionRef.current;
          const mesaVersions = new Map(mesaVersionsRef.current);
          selectionFromApi = await fetchOrderByMesa(table.id, "0001");
          if (!boardMountedRef.current || !selectionFromApi) return;
          const affectedIds = [table.id, ...selectionFromApi.mesaIds];
          if (version === selectionVersionRef.current && affectedIds.every(
            (id) => (mesaVersions.get(id) ?? 0) === (mesaVersionsRef.current.get(id) ?? 0),
          )) break;
          selectionFromApi = undefined;
        }
        if (!selectionFromApi) {
          toast.info("La mesa sigue actualizándose. Intenta abrirla nuevamente.");
          return;
        }
        if (selectionFromApi)
          selectionCacheRef.current.set(table.id, selectionFromApi);
      }

      if (!selectionFromApi) {
        return;
      }

      if (selectionFromApi.status !== table.status) {
        if (selectionFromApi.status === "DISPONIBLE") {
          releaseTable(table.id);
        } else {
          setTableStatus(table.id, selectionFromApi.status);
        }
      }

      if (selectionFromApi.order) {
        saveOrder(table.id, selectionFromApi.order);
      } else {
        clearOrder(table.id);
      }

      openOrderDialogForTable(
        table,
        selectionFromApi.order ?? undefined,
        selectionFromApi.initialCode,
        selectionFromApi.mesaIds,
        selectionFromApi.revision,
      );
    } finally {
      openingTableRef.current = null;
      setOpeningTableId((current) => (current === table.id ? null : current));
    }
  };

  useEffect(() => {
    handleTableClickRef.current = handleTableClick;
  }, [handleTableClick]);

  useEffect(() => {
    const navState = (location.state as TablesNavigationState | null) ?? null;
    const mesaId = toPositiveInteger(navState?.openMesaId);
    if (mesaId <= 0) return;

    const alreadyConsumed = consumedLocationKeysRef.current.has(location.key);
    if (alreadyConsumed) return;

    const targetTable = tables.find((table) => table.id === mesaId);
    if (!targetTable) return;

    consumedLocationKeysRef.current.add(location.key);
    void handleTableClickRef.current(targetTable);
    navigate("/sales/tables", { replace: true, state: null });
  }, [location.key, location.state, navigate, tables]);

  const handleOpenPaymentDialog = () => {
    if (!activeTable) {
      toast.error("Selecciona una mesa.");
      return;
    }
    if (!activeTable.order) {
      toast.error("La mesa no tiene pedido.");
      return;
    }

    openDialog({
      title: "..PAGO",
      content: (
        <PaymentDialogContent
          table={activeTable}
          order={activeTable.order}
          onClose={closeDialog}
          onSave={(nextOrder) => {
            saveOrder(activeTable.id, nextOrder);
            setActiveTableId(activeTable.id);
            closeDialog();
            toast.success(`Pago registrado en ${mesaLabel(activeTable)}.`);
          }}
        />
      ),
      maxWidth: "lg",
      fullWidth: true,
      hideCancelButton: true,
      disableBackdropClose: false,
    });
  };

  const handleOpenTicketDialog = () => {
    if (!activeTable) {
      toast.error("Selecciona una mesa.");
      return;
    }
    if (!activeTable.order?.payment || !activeTable.order?.ticket) {
      toast.error("Primero registra el pago.");
      return;
    }

    openDialog({
      title: "..TICKET",
      content: (
        <TicketDialogContent
          table={activeTable}
          order={activeTable.order}
          onClose={closeDialog}
          onRelease={() => {
            selectionCacheRef.current.clear();
            releaseTable(activeTable.id);
            setActiveTableId(activeTable.id);
            closeDialog();
            toast.success(`${mesaLabel(activeTable)} liberada.`);
          }}
        />
      ),
      maxWidth: "sm",
      fullWidth: true,
      hideCancelButton: true,
      disableBackdropClose: false,
    });
  };

  const handleClearOrder = () => {
    if (!activeTable) return;
    if (!activeTable.order) {
      toast.error("La mesa no tiene pedido.");
      return;
    }
    clearOrder(activeTable.id);
    selectionCacheRef.current.clear();
    toast.success("Pedido anulado.");
  };

  const handleResetDemo = async () => {
    selectionCacheRef.current.clear();
    const synced = await fetchTables({ page: 1, pageSize: 100 });
    if (!synced) {
      resetTables();
      toast.error("No se pudo recargar desde BD. Se restauraron mesas demo.");
    } else {
      toast.success("Mesas recargadas desde BD.");
    }
    setSearch("");
    setStatusFilter("TODAS");
    setZoneFilter("TODAS");
    setSortMode("CODIGO");
  };

  const handleOpenCombineDialog = async () => {
    if (loadingCombine) return;
    setLoadingCombine(true);

    try {
      const mesasLibres = await fetchMesasLibres();
      if (!mesasLibres || mesasLibres.length < 2) {
        toast.error("Necesitas al menos 2 mesas libres.");
        return;
      }

      const handleExecute = async (selectedIds: number[]) => {
        const mesaIds = Array.from(
          new Set(
            selectedIds
              .map((id) => toPositiveInteger(id))
              .filter((id) => id > 0),
          ),
        );
        if (mesaIds.length < 2) {
          toast.error("Selecciona al menos 2 mesas libres.");
          return;
        }

        const baseId = mesaIds[0];
        const baseTable = tables.find((table) => table.id === baseId);
        if (!baseTable) {
          toast.error("Mesa base no encontrada en tablero.");
          return;
        }

        closeDialog();
        setActiveTableId(baseId);

        const selectionFromApi = await fetchOrderByMesa(baseId, "0001");
        if (!selectionFromApi) {
          return;
        }

        if (selectionFromApi.status !== baseTable.status) {
          if (selectionFromApi.status === "DISPONIBLE") {
            releaseTable(baseTable.id);
          } else {
            setTableStatus(baseTable.id, selectionFromApi.status);
          }
        }

        if (selectionFromApi.order) {
          saveOrder(baseTable.id, selectionFromApi.order);
        } else {
          clearOrder(baseTable.id);
        }

        openOrderDialogForTable(
          baseTable,
          selectionFromApi.order ?? undefined,
          selectionFromApi.initialCode,
          mesaIds,
          selectionFromApi.revision,
        );

        toast.success("Selección de mesas completada.");
      };

      openDialog({
        content: (
          <CombineDialogContent
            mesas={mesasLibres}
            onClose={closeDialog}
            onExecute={(selectedIds) => {
              void handleExecute(selectedIds);
            }}
          />
        ),
        maxWidth: "sm",
        fullWidth: true,
        hideCancelButton: true,
        disableBackdropClose: false,
      });
    } finally {
      setLoadingCombine(false);
    }
  };

  const handleChangeTablesQuick = async () => {
    if (loadingChangeTable) return;
    setLoadingChangeTable(true);

    try {
      const options = await fetchChangeMesaOptions();
      if (!options) return;
      const { sourceTables, targetTables } = options;

      if (sourceTables.length === 0) {
        toast.error("No hay mesas ocupadas o reservadas.");
        return;
      }
      if (targetTables.length === 0) {
        toast.error("No hay mesas libres para mover el pedido.");
        return;
      }

      openDialog({
        content: (
          <ChangeTableDialogContent
            sourceTables={sourceTables}
            targetTables={targetTables}
            onClose={closeDialog}
            onExecute={(sourceId, targetId) => {
              void (async () => {
                const response = await apiRequest<unknown>({
                  url: buildApiUrl("/Mesa/combinadas/cambiar"),
                  method: "POST",
                  data: {
                    idMesaOcupada: sourceId,
                    idMesaLibre: targetId,
                  },
                  fallback: null,
                });

                if (isAxiosLikeError(response)) {
                  const errorMessage =
                    parseApiErrorMessage(
                      (response as { response?: { data?: unknown } })?.response
                        ?.data,
                    ) || "No se pudo realizar cambio de mesa.";
                  toast.error(errorMessage);
                  return;
                }

                const payload = unwrapApiPayload(response);
                const result = isRecord(payload)
                  ? (payload as CambioMesaResponseApi)
                  : ({} as CambioMesaResponseApi);

                const ok =
                  toBooleanFlag(result.ok) || toBooleanFlag(result.resultado);
                const rawResult = safeTrim(result.resultado).toLowerCase();
                if (!ok) {
                  if (rawResult === "sin_orden_activa") {
                    toast.error("La mesa origen no tiene orden activa.");
                  } else {
                    toast.error(
                      parseApiErrorMessage(payload) ||
                        "No se pudo realizar cambio de mesa.",
                    );
                  }
                  return;
                }

                selectionCacheRef.current.clear();
                await fetchTables({ page: 1, pageSize: 100 });
                setActiveTableId(targetId);
                closeDialog();
                toast.success("Se cambió correctamente.");
              })();
            }}
          />
        ),
        maxWidth: "sm",
        fullWidth: true,
        hideCancelButton: true,
        disableBackdropClose: false,
      });
    } finally {
      setLoadingChangeTable(false);
    }
  };

  const handleTakeAwayQuick = () => {
    if (!activeTable) return;
    selectionCacheRef.current.clear();
    clearOrder(activeTable.id);
    releaseTable(activeTable.id);
    toast.success(`${mesaLabel(activeTable)} liberada para para llevar.`);
  };

  const handleOrdersListQuick = () => {
    setSortMode("PEDIDO");
    setStatusFilter("OCUPADA");
    setSearch("");
    toast.success("Mostrando mesas con pedidos.");
  };

  return (
    <div className="space-y-3">
      <section className="grid grid-cols-2 gap-1 sm:gap-2">
        <article
          className={`min-w-0 rounded-xl border px-2 py-2 sm:px-3 ${statCardTone[1]}`}
        >
          <p className="truncate text-[10px] font-semibold uppercase tracking-normal sm:text-xs sm:tracking-wide">
            Libres
          </p>
          <p className="mt-1 text-lg font-semibold sm:text-2xl">
            {stats.available}
          </p>
        </article>

        <article
          className={`min-w-0 rounded-xl border px-2 py-2 sm:px-3 ${statCardTone[3]}`}
        >
          <p className="truncate text-[10px] font-semibold uppercase tracking-normal sm:text-xs sm:tracking-wide">
            Ocupadas
          </p>
          <p className="mt-1 text-lg font-semibold sm:text-2xl">
            {stats.occupied}
          </p>
        </article>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,10rem)_minmax(0,10rem)]">
          <label className="relative col-span-2 min-w-0 md:col-span-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              data-no-uppercase="true"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar mesa"
              className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 text-sm text-slate-800 outline-none ring-[#96312a]/25 transition focus:border-[#96312a] focus:ring-2"
            />
          </label>

          <select
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value as StatusFilter)
            }
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none ring-[#96312a]/25 transition focus:border-[#96312a] focus:ring-2"
          >
            {STATUS_FILTERS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <select
            value={effectiveZoneFilter}
            onChange={(event) => setZoneFilter(event.target.value)}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none ring-[#96312a]/25 transition focus:border-[#96312a] focus:ring-2"
          >
            <option value="TODAS">Todas las zonas</option>
            {zones.map((zone) => (
              <option key={zone} value={zone}>
                {zone}
              </option>
            ))}
          </select>
        </div>
      </section>

      {combinationGroups.length > 0 ? (
        <section className="rounded-2xl border border-[#e9b086] bg-[#fffaf5] p-3 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-[#7a2a1f] px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-white">
              Grupos {combinationGroups.length}
            </span>
            {combinationGroups.map((group) => {
              const labels = group.map((table) => mesaLabel(table));
              return (
                <span
                  key={group[0]?.combinationId ?? labels.join("-")}
                  className="inline-flex rounded-full border border-[#e9b086] bg-white px-2 py-1 text-[11px] font-semibold text-[#7a2a1f]"
                >
                  {labels.join(" + ")}
                </span>
              );
            })}
          </div>
        </section>
      ) : null}

      <section className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Armchair className="h-4 w-4 text-slate-700" />
              Mesas ({visibleTables.length})
            </h2>
            <p className="text-xs text-slate-500">Pedidos {stats.withOrder}</p>
          </div>

          {visibleTables.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-8 text-center text-sm text-slate-500">
              No hay mesas para este filtro.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {visibleTables.map((table) => {
                const isActive = table.id === effectiveActiveTableId;
                const isCombined = Boolean(table.combinationId);
                const groupIds = combinationCodesByTableId.get(table.id) ?? [];
                const combinedWithLabels = groupIds
                  .filter((id) => id !== table.id)
                  .map((id) => resolveTableLabelById(id));

                return (
                  <button
                    key={table.id}
                    type="button"
                    onClick={() => void handleTableClick(table)}
                    disabled={openingTableId !== null}
                    title="Abrir mesa"
                    className={`relative min-h-[132px] rounded-2xl p-3 text-left transition ${getCardClassName(
                      {
                        table,
                        active: isActive,
                      },
                    )}`}
                    aria-pressed={isActive}
                    aria-busy={openingTableId === table.id}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-2xl font-semibold text-slate-900">
                        {mesaLabel(table)}
                      </p>
                      <span
                        className={`inline-flex rounded-full border px-2 py-1 text-[10px] font-semibold ${statusBadgeTone[table.status]}`}
                      >
                        {STATUS_LABEL[table.status]}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-1">
                      {openingTableId === table.id && (
                        <span role="status" aria-label={`Abriendo ${mesaLabel(table)}`} className="inline-flex rounded-md bg-white p-2 text-slate-700">
                          <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin motion-reduce:animate-none" />
                        </span>
                      )}
                      {table.order?.payment ? (
                        <span className="inline-flex rounded-full border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                          PAGADO
                        </span>
                      ) : null}
                      {isCombined ? (
                        <span className="inline-flex rounded-full border border-[#e9b086] bg-[#fff2e8] px-2 py-0.5 text-[10px] font-semibold text-[#96312a]">
                          COMB{" "}
                          {combinedWithLabels.length > 0
                            ? summarizeCodes(combinedWithLabels, 2)
                            : "GRP"}
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <aside className="rounded-2xl border border-slate-300 bg-[#efefef] p-3 shadow-sm xl:sticky xl:top-3 xl:self-start">
          {!activeTable ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white px-3 py-8 text-center text-sm text-slate-500">
              Selecciona una mesa.
            </div>
          ) : (
            <div className="space-y-3">
              <section className="rounded-xl border border-slate-300 bg-white p-3">
                <div className="text-center">
                  <img
                    src="/logo.jpg"
                    alt="Logo restaurante"
                    className="mx-auto h-40 w-40 rounded-full border-4 border-yellow-300 object-cover"
                  />
                </div>

                <div className="mt-3 space-y-2 text-xs font-semibold text-slate-700">
                  <p className="underline">Leyenda:</p>
                  <div className="flex items-center justify-between">
                    <span>LIBRE:</span>
                    <span className="h-4 w-24 border border-slate-300 bg-emerald-300" />
                  </div>
                  <div className="flex items-center justify-between">
                    <span>OCUPADA:</span>
                    <span className="h-4 w-24 border border-slate-300 bg-red-500" />
                  </div>
                </div>
              </section>

              <section className="rounded-xl border border-slate-300 bg-white p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-2xl font-bold text-slate-900">
                    {mesaLabel(activeTable)}
                  </p>
                  <span
                    className={`inline-flex rounded-full border px-2 py-1 text-[11px] font-semibold ${statusBadgeTone[activeTable.status]}`}
                  >
                    {STATUS_LABEL[activeTable.status]}
                  </span>
                </div>
                {activeTable.combinationId ? (
                  <p className="mt-2 text-[11px] font-semibold text-[#96312a]">
                    Grupo:{" "}
                    {activeCombinationTables
                      .map((table) => mesaLabel(table))
                      .join(" + ")}
                  </p>
                ) : null}
                {activeTable.order ? (
                  <p className="mt-1 text-[11px] font-semibold text-blue-700">
                    Pedido: {activeTable.order.code}
                  </p>
                ) : null}
                {activeTable.order?.payment ? (
                  <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                    Pagado:{" "}
                    {PAYMENT_METHOD_LABEL[activeTable.order.payment.method]}
                  </p>
                ) : null}
              </section>

              <section className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleOpenCombineDialog}
                  disabled={loadingCombine}
                  className={`inline-flex h-11 items-center justify-center rounded-md border-2 border-slate-300 text-sm font-bold transition-colors ${
                    loadingCombine
                      ? "cursor-not-allowed bg-slate-300 text-slate-500"
                      : "bg-[#ff8a00] text-white hover:bg-[#e97d00]"
                  }`}
                >
                  {loadingCombine ? "Cargando..." : "Unir Mesas"}
                </button>
                <button
                  type="button"
                  onClick={handleChangeTablesQuick}
                  disabled={loadingChangeTable}
                  className={`inline-flex h-11 items-center justify-center rounded-md border-2 border-slate-300 text-sm font-bold transition-colors ${
                    loadingChangeTable
                      ? "cursor-not-allowed bg-slate-300 text-slate-500"
                      : "bg-[#ff8a00] text-white hover:bg-[#e97d00]"
                  }`}
                >
                  {loadingChangeTable ? "Cargando..." : "Cambio Mesas"}
                </button>
                <button
                  type="button"
                  onClick={handleTakeAwayQuick}
                  className="inline-flex h-11 items-center justify-center rounded-md border-2 border-slate-300 bg-[#ff8a00] text-sm font-bold text-white transition-colors hover:bg-[#e97d00]"
                >
                  Para llevar
                </button>
                <button
                  type="button"
                  onClick={handleOrdersListQuick}
                  className="inline-flex h-11 items-center justify-center rounded-md border-2 border-slate-300 bg-[#ff8a00] text-sm font-bold text-white transition-colors hover:bg-[#e97d00]"
                >
                  Lista de Pedidos
                </button>
              </section>
              {/**  <section className="rounded-xl border border-slate-300 bg-white p-3">
                <p className="text-xs font-bold text-slate-600">
                  Orden de pedido
                </p>
                <div className="mt-2 rounded-md border border-slate-300 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700">
                  {activeTable.order
                    ? `${activeTable.order.code} · ${
                        activeTable.order.items?.reduce(
                          (sum, item) => sum + item.qty,
                          0,
                        ) ?? 0
                      } items · ${toMoney(activeTable.order.total)}${
                        activeTable.order.payment
                          ? ` · ${PAYMENT_METHOD_LABEL[activeTable.order.payment.method]}`
                          : ""
                      }`
                    : "Sin pedido"}
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleOpenOrderDialog}
                    className="inline-flex h-10 items-center justify-center rounded-md bg-slate-800 text-xs font-bold text-white transition-colors hover:bg-slate-700"
                  >
                    Tomar pedido
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenPaymentDialog}
                    disabled={!activeTable.order}
                    className={`inline-flex h-10 items-center justify-center rounded-md border-2 border-slate-300 text-xs font-bold transition-colors ${
                      activeTable.order
                        ? "bg-[#ff8a00] text-white hover:bg-[#e97d00]"
                        : "cursor-not-allowed bg-slate-300 text-slate-500"
                    }`}
                  >
                    Pagar
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenTicketDialog}
                    disabled={
                      !activeTable.order?.payment || !activeTable.order?.ticket
                    }
                    className={`inline-flex h-10 items-center justify-center rounded-md border border-slate-300 text-xs font-bold transition-colors ${
                      activeTable.order?.payment && activeTable.order?.ticket
                        ? "bg-white text-slate-700 hover:bg-slate-100"
                        : "cursor-not-allowed bg-slate-100 text-slate-400"
                    }`}
                  >
                    Ticket
                  </button>
                  <button
                    type="button"
                    onClick={handleClearOrder}
                    className="inline-flex h-10 items-center justify-center rounded-md border border-slate-300 bg-white text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100"
                  >
                    Anular pedido
                  </button>
                </div>
              </section> */}
            </div>
          )}
        </aside>
      </section>
    </div>
  );
}
