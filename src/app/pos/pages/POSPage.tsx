import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useLocation, useNavigate } from "react-router";
import { useForm } from "react-hook-form";
import {
  ShoppingCart,
  Trash2,
  UserPlus,
} from "lucide-react";
import { SaleProductCatalog } from "@/app/sales/components/SaleProductCatalog";
import NavigableNumberInput from "@/components/inputs/NavigableNumberInput";
import SearchInput from "@/components/inputs/SearchInput";
import { HookForm } from "@/components/forms/HookForm";
import { HookFormAutocomplete } from "@/components/forms/HookFormAutocomplete";
import { HookFormInput } from "@/components/forms/HookFormInput";
import { HookFormSelect } from "@/components/forms/HookFormSelect";
import { usePosStore, selectTotals } from "@/app/pos/store/pos.store";
import { useClientsStore } from "@/app/customers/store/customers.store";
import CustomerFormBase from "@/app/customers/components/CustomerFormBase";
import { useDialogStore } from "@/app/store/dialog.store";
import { usePosCartDraftPersistence } from "@/app/pos/hooks/usePosCartDraftPersistence";
import type { Product } from "@/app/products/types/product";
import type { PosCartItem } from "@/app/pos/types/pos";
import type { Client } from "@/app/customers/types/customer";
import { toast } from "@/shared/ui/toast";
import { apiRequest } from "@/shared/helpers/apiRequest";
import { buildApiUrl } from "@/shared/config/api";
import {
  buildSaleMonetarySummary,
  roundCurrency,
} from "@/shared/helpers/saleMonetary";

interface MesaReadyToChargeApi {
  idMesa?: unknown;
  nroMesa?: unknown;
  capacidad?: unknown;
  ubicacion?: unknown;
  estadoMesa?: unknown;
  idOrden?: unknown;
  clienteId?: unknown;
  fechaOrden?: unknown;
  horaFin?: unknown;
  ordenSerie?: unknown;
  ordenNumero?: unknown;
  ticket?: unknown;
  nroMesas?: unknown;
  usuario?: unknown;
  total?: unknown;
  estadoOrden?: unknown;
  minutosAbierta?: unknown;
}

interface NotaDetalleApi {
  detalleId?: unknown;
  idProducto?: unknown;
  productoId?: unknown;
  productId?: unknown;
  ProductoId?: unknown;
  detalleCantidad?: unknown;
  cantidad?: unknown;
  detallePrecio?: unknown;
  precioUnitario?: unknown;
  precio?: unknown;
  detalleCosto?: unknown;
  costo?: unknown;
  productoVentaB?: unknown;
  preVentaB?: unknown;
  precioMinimo?: unknown;
  detalleDescripcion?: unknown;
  descripcion?: unknown;
  productoNombre?: unknown;
  codigo?: unknown;
  productoCodigo?: unknown;
  codigoProducto?: unknown;
  detalleUm?: unknown;
  unidadMedida?: unknown;
  valorUM?: unknown;
  ValorUM?: unknown;
  factor?: unknown;
  stock?: unknown;
  cantidadSaldo?: unknown;
}

interface MesaSelectionCabeceraApi {
  idOrden?: unknown;
}

interface MesaSelectionApi {
  idMesa?: unknown;
  codigoPedidoOrden?: unknown;
  cabecera?: unknown;
  detalles?: unknown;
}

interface MesaReadyToCharge {
  idMesa: number;
  nroMesa: string;
  capacidad: number;
  ubicacion: string;
  estadoMesa: string;
  idOrden: number;
  clienteId: number;
  fechaOrden: string;
  horaFin: string;
  ordenSerie: string;
  ordenNumero: string;
  ticket: string;
  nroMesas: string;
  usuario: string;
  total: number;
  estadoOrden: string;
  minutosAbierta: number;
}

type PosPaymentDraft = {
  docTypeCode: "03" | "01" | "101";
  paymentMethod: "EFECTIVO" | "TARJETA" | "TRANSFERENCIA" | "YAPE";
  clienteId: number | null;
  customerName: string;
  customerId: string;
  bankEntity: string;
  nroOperacion: string;
};

type PosPaymentFormValues = PosPaymentDraft & {
  correlativeDisplay: string;
  paymentDeposit: string;
  paymentCash: string;
  otherDocument: string;
  customerEmail: string;
};

type PosCatalogProduct = Product & {
  catalogKey: string;
  detalleId?: number;
  isVariation?: boolean;
  baseProductId?: number;
  valorUM?: number;
};

type CustomerOption = {
  value: string;
  label: string;
  dni?: string;
  ruc?: string;
  nombreRazon?: string;
  id?: number;
  inputValue?: string;
};

interface CatalogProductApi {
  idProducto?: unknown;
  productoCodigo?: unknown;
  productoNombre?: unknown;
  productoVenta?: unknown;
  productoVentaB?: unknown;
  productoCosto?: unknown;
  productoUM?: unknown;
  productoCantidad?: unknown;
  cantidad?: unknown;
  productoEstado?: unknown;
  aplicaINV?: unknown;
}

interface CatalogSublineApi {
  idSubLinea?: unknown;
  nombreSublinea?: unknown;
  productos?: unknown;
}

const PRODUCTS_CATALOG_ENDPOINT = "/Productos/catalogo-duenasb";
const POS_RESET_AFTER_PAYMENT_KEY = "sgo:pos:reset-after-payment";
const KITCHEN_ACTIVE_STATES = "REGISTRADO,EN_PREPARACION";


const toPositiveInt = (value: unknown, fallback = 0) => {
  const numeric = Number(value);
  const parsed = Math.trunc(numeric);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const toNonNegativeNumber = (value: unknown, fallback = 0) => {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric >= 0 ? numeric : fallback;
};

const normalizeText = (value: unknown, fallback = "") => {
  const text = String(value ?? "").trim();
  return text || fallback;
};

const formatMoney = (value: unknown) => {
  const numeric = Number(value ?? 0);
  if (!Number.isFinite(numeric)) return "0.00";
  return numeric.toFixed(2);
};

const parseMesasReadyPayload = (payload: unknown): MesaReadyToChargeApi[] => {
  if (Array.isArray(payload)) return payload as MesaReadyToChargeApi[];
  if (!payload || typeof payload !== "object") return [];

  const arrayCandidate = Object.values(payload as Record<string, unknown>).find(
    Array.isArray,
  );
  return Array.isArray(arrayCandidate)
    ? (arrayCandidate as MesaReadyToChargeApi[])
    : [];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object";

const resolveMesaSelectionPayload = (
  payload: unknown,
  depth = 0,
): MesaSelectionApi | null => {
  if (depth > 4 || !isRecord(payload)) return null;

  const record = payload as Record<string, unknown>;
  const hasSelectionKeys =
    "detalles" in record ||
    "cabecera" in record ||
    "codigoPedidoOrden" in record ||
    "idMesa" in record;
  if (hasSelectionKeys) return record as MesaSelectionApi;

  for (const value of Object.values(record)) {
    if (Array.isArray(value)) continue;
    const nested = resolveMesaSelectionPayload(value, depth + 1);
    if (nested) return nested;
  }

  return null;
};

const parseNotaDetallesPayload = (payload: unknown): NotaDetalleApi[] => {
  if (Array.isArray(payload)) return payload as NotaDetalleApi[];
  if (!payload || typeof payload !== "object") return [];

  const arrayCandidate = Object.values(payload as Record<string, unknown>).find(
    Array.isArray,
  );
  return Array.isArray(arrayCandidate)
    ? (arrayCandidate as NotaDetalleApi[])
    : [];
};

const mapNotaDetalleToPosItem = (detalle: NotaDetalleApi): PosCartItem => {
  const detalleId = Number(detalle?.detalleId ?? 0);
  const cantidad = Number(detalle?.detalleCantidad ?? detalle?.cantidad ?? 0);
  const precio = Number(
    detalle?.detallePrecio ??
      detalle?.precioUnitario ??
      detalle?.precio ??
      detalle?.detalleCosto ??
      0,
  );
  const precioMinimo = Number(
    detalle?.productoVentaB ?? detalle?.preVentaB ?? detalle?.precioMinimo ?? 0,
  );
  const productId = Number(
    detalle?.idProducto ??
      detalle?.productoId ??
      detalle?.productId ??
      detalle?.ProductoId ??
      0,
  );
  const valorUM = Number(
    detalle?.valorUM ?? detalle?.ValorUM ?? detalle?.factor ?? 1,
  );
  const codigoRaw = String(
    detalle?.codigo ?? detalle?.productoCodigo ?? detalle?.codigoProducto ?? "",
  ).trim();
  const nombreRaw = String(
    detalle?.detalleDescripcion ??
      detalle?.descripcion ??
      detalle?.productoNombre ??
      "",
  ).trim();
  const unidadMedidaRaw = String(
    detalle?.detalleUm ?? detalle?.unidadMedida ?? "",
  ).trim();
  const stock = Number(detalle?.stock ?? detalle?.cantidadSaldo ?? 0);

  return {
    productId: Number.isFinite(productId) ? productId : 0,
    codigo: codigoRaw || String(productId || ""),
    nombre: nombreRaw || "Producto",
    unidadMedida: unidadMedidaRaw || "UND",
    precio: Math.max(
      Number.isFinite(precio) ? precio : 0,
      Number.isFinite(precioMinimo) ? Math.max(precioMinimo, 0) : 0,
    ),
    precioMinimo: Number.isFinite(precioMinimo) ? Math.max(precioMinimo, 0) : 0,
    cantidad: Number.isFinite(cantidad) ? cantidad : 0,
    valorUM: Number.isFinite(valorUM) && valorUM > 0 ? valorUM : 1,
    stock: Number.isFinite(stock) ? stock : undefined,
    detalleId:
      Number.isFinite(detalleId) && detalleId > 0 ? detalleId : undefined,
  };
};

const mapMesaReadyToCharge = (
  item: MesaReadyToChargeApi,
): MesaReadyToCharge | null => {
  const idMesa = toPositiveInt(item.idMesa, 0);
  const idOrden = toPositiveInt(item.idOrden, 0);

  if (!idMesa || !idOrden) return null;

  return {
    idMesa,
    nroMesa: normalizeText(item.nroMesa, `MESA ${idMesa}`),
    capacidad: toPositiveInt(item.capacidad, 0),
    ubicacion: normalizeText(item.ubicacion, "Sin ubicacion"),
    estadoMesa: normalizeText(item.estadoMesa, "POR SALIR"),
    idOrden,
    clienteId: toPositiveInt(item.clienteId, 0),
    fechaOrden: normalizeText(item.fechaOrden),
    horaFin: normalizeText(item.horaFin),
    ordenSerie: normalizeText(item.ordenSerie),
    ordenNumero: normalizeText(item.ordenNumero),
    ticket: normalizeText(item.ticket),
    nroMesas: normalizeText(item.nroMesas),
    usuario: normalizeText(item.usuario, "-"),
    total: toNonNegativeNumber(item.total, 0),
    estadoOrden: normalizeText(item.estadoOrden, "-"),
    minutosAbierta: toPositiveInt(item.minutosAbierta, 0),
  };
};

const sanitizeDelimitedText = (value: string) =>
  value.replaceAll("Â¬", "¬").replaceAll("\uFFFD", "¬");

const toDecimal = (value: unknown) => {
  const raw = String(value ?? "").trim();
  if (!raw) return 0;
  const normalized = raw.replace(/[^\d,.-]/g, "").replace(",", ".");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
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

    if (hasCatalogSections) return payload as CatalogSublineApi[];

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

const parseCatalogState = (value: unknown): Product["estado"] => {
  const normalized = String(value ?? "")
    .trim()
    .toUpperCase();
  if (normalized === "INACTIVO") return "INACTIVO";
  if (normalized === "ARCHIVADO") return "archivado";
  return "ACTIVO";
};

const buildPosCatalogProduct = (input: {
  id: number;
  codigo: string;
  nombre: string;
  unidadMedida: string;
  precioVenta: number;
  precioVentaB: number;
  precioCosto: number;
  stock: number;
  estado: Product["estado"];
  aplicaINV: Product["aplicaINV"];
  catalogKey: string;
}): PosCatalogProduct => ({
  id: input.id,
  codigo: input.codigo,
  nombre: input.nombre,
  unidadMedida: input.unidadMedida,
  valorCritico: 0,
  preCosto: input.precioCosto,
  preVenta: input.precioVenta,
  preVentaB: input.precioVentaB,
  aplicaINV: input.aplicaINV,
  cantidad: input.stock,
  usuario: "POS",
  estado: input.estado,
  images: [],
  catalogKey: input.catalogKey,
  isVariation: false,
  baseProductId: input.id,
  valorUM: 1,
});

const parseProductsCatalogPayload = (payload: unknown): PosCatalogProduct[] => {
  const byKey = new Map<string, PosCatalogProduct>();
  const addProduct = (product: PosCatalogProduct) => {
    const dedupeKey = `${product.id}-${product.unidadMedida}-${product.codigo}`;
    byKey.set(dedupeKey, product);
  };

  const catalogArray = normalizeCatalogArrayPayload(payload);
  if (catalogArray.length > 0) {
    for (const section of catalogArray) {
      const sectionProducts = Array.isArray(section.productos)
        ? (section.productos as CatalogProductApi[])
        : [];
      for (const product of sectionProducts) {
        const id = toPositiveInt(product.idProducto, 0);
        const nombre = normalizeText(product.productoNombre);
        if (!id || !nombre) continue;

        const codigo = normalizeText(product.productoCodigo, `PRD-${id}`);
        const unidadMedida = normalizeText(product.productoUM, "UND");
        const precioVenta = Math.max(0, toDecimal(product.productoVenta));
        const precioVentaB = Math.max(0, toDecimal(product.productoVentaB));
        const precioCosto = Math.max(0, toDecimal(product.productoCosto));
        const stock = Math.max(
          0,
          toDecimal(product.productoCantidad ?? product.cantidad),
        );
        const aplicaINV =
          normalizeText(product.aplicaINV).toUpperCase() === "N" ? "N" : "S";
        const estado = parseCatalogState(product.productoEstado);

        addProduct(
          buildPosCatalogProduct({
            id,
            codigo,
            nombre,
            unidadMedida,
            precioVenta,
            precioVentaB,
            precioCosto,
            stock,
            estado,
            aplicaINV,
            catalogKey: `${id}-${unidadMedida}`,
          }),
        );
      }
    }

    return Array.from(byKey.values()).filter(
      (row) => row.estado !== "INACTIVO",
    );
  }

  const raw = normalizeRawCatalogPayload(payload);
  if (!raw) return [];

  const sections = sanitizeDelimitedText(raw).split("[");
  const productRows =
    sections.length >= 3
      ? parseCatalogRows(sections[2])
      : parseCatalogRows(raw);

  for (const row of productRows) {
    const columns = row.split("|").map((part) => part.trim());
    const id = toPositiveInt(columns[0], 0);
    if (!id) continue;

    let codigo = `PRD-${id}`;
    let nombre = columns[1] || `ITEM ${id}`;
    let precioVenta = Math.max(0, toDecimal(columns[2]));
    const stock = Math.max(0, toDecimal(columns[3]));
    const unidadMedida = normalizeText(columns[4], "UND");
    let precioCosto = Math.max(0, toDecimal(columns[5]));

    if (columns.length >= 9) {
      codigo = columns[1] || codigo;
      nombre = columns[2] || nombre;
      const precioCandidate = Math.max(0, toDecimal(columns[6]));
      if (precioCandidate > 0) precioVenta = precioCandidate;
      const costoCandidate = Math.max(0, toDecimal(columns[7]));
      if (costoCandidate > 0) precioCosto = costoCandidate;
    }

    if (!normalizeText(nombre)) continue;

    addProduct(
      buildPosCatalogProduct({
        id,
        codigo: normalizeText(codigo, `PRD-${id}`),
        nombre: normalizeText(nombre, `ITEM ${id}`),
        unidadMedida,
        precioVenta,
        precioVentaB: 0,
        precioCosto,
        stock,
        estado: "ACTIVO",
        aplicaINV: "S",
        catalogKey: `${id}-${unidadMedida}`,
      }),
    );
  }

  return Array.from(byKey.values()).filter((row) => row.estado !== "INACTIVO");
};

const getCartItemKey = (item: Pick<PosCartItem, "productId" | "detalleId">) =>
  Number(item.detalleId ?? 0) || Number(item.productId ?? 0);

function PosQuantityInput({ label, quantity, group, disabled, onQuantityChange }: {
  label: string;
  quantity: number;
  group: string;
  disabled: boolean;
  onQuantityChange: (quantity: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <NavigableNumberInput
      type="text"
      inputMode="decimal"
      navGroup={group}
      aria-label={label}
      disabled={disabled}
      value={draft ?? (quantity || "")}
      placeholder="0"
      onChange={(value) => {
        if (!/^\d*(?:[.,]\d{0,2})?$/.test(value)) return;
        setDraft(value);
        const parsed = Number(value.replace(",", "."));
        if (Number.isSafeInteger(Math.round(parsed * 100))) onQuantityChange(parsed);
      }}
      onBlur={() => setDraft(null)}
      className="ml-auto h-8 w-24 rounded-md border border-slate-300 bg-white px-2 text-right text-sm text-slate-800 outline-none focus:border-red-400 focus:ring-1 focus:ring-red-100 disabled:bg-slate-50"
    />
  );
}

const POSPage = () => {
  const [selectedMesaOrderId, setSelectedMesaOrderId] = useState("");
  const [showCatalog, setShowCatalog] = useState(true);
  const [productSearch, setProductSearch] = useState("");
  const productSearchRef = useRef<HTMLInputElement>(null);
  const productsPanelRef = useRef<HTMLDivElement>(null);
  const paymentPanelRef = useRef<HTMLElement>(null);
  const [catalogProducts, setCatalogProducts] = useState<PosCatalogProduct[]>(
    [],
  );
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [mesasReadyToCharge, setMesasReadyToCharge] = useState<
    MesaReadyToCharge[]
  >([]);
  const [loadingMesasReadyToCharge, setLoadingMesasReadyToCharge] =
    useState(false);
  const [loadingMesaOrder, setLoadingMesaOrder] = useState(false);
  const [paymentDraft, setPaymentDraft] = useState<PosPaymentDraft>({
    docTypeCode: "03",
    paymentMethod: "EFECTIVO",
    clienteId: null,
    customerName: "",
    customerId: "",
    bankEntity: "-",
    nroOperacion: "",
  });
  const paymentFormMethods = useForm<PosPaymentFormValues>({
    defaultValues: {
      docTypeCode: "03",
      paymentMethod: "EFECTIVO",
      clienteId: null,
      customerName: "",
      customerId: "",
      bankEntity: "-",
      nroOperacion: "",
      correlativeDisplay: "",
      paymentDeposit: "",
      paymentCash: "",
      otherDocument: "",
      customerEmail: "",
    },
  });
  const {
    watch,
    setValue: setPaymentFormValue,
    getValues: getPaymentFormValues,
  } = paymentFormMethods;
  const docTypeCode = watch("docTypeCode");
  const paymentMethod = watch("paymentMethod");
  const clienteId = watch("clienteId");
  const customerName = watch("customerName");
  const customerId = watch("customerId");
  const bankEntity = watch("bankEntity");
  const nroOperacion = watch("nroOperacion");
  const navigate = useNavigate();
  const location = useLocation();
  const items = usePosStore((state) => state.items);
  const totals = usePosStore(selectTotals);
  const updateQuantity = usePosStore((state) => state.updateQuantity);
  const removeItem = usePosStore((state) => state.removeItem);
  const setStoreItems = usePosStore((state) => state.setItems);
  const setServerItemsInStore = usePosStore(
    (state) => state.setServerItemsFromNota,
  );
  const setEditingNotaInStore = usePosStore((state) => state.setEditingNota);
  const setEditingModeInStore = usePosStore((state) => state.setEditingMode);
  const editingNotaId = usePosStore((state) => state.editingNotaId);
  const clearEditingNota = usePosStore((state) => state.clearEditingNota);
  const clearCart = usePosStore((state) => state.clearCart);
  const { clients, fetchClients, addClient } = useClientsStore();
  const openDialog = useDialogStore((state) => state.openDialog);
  const { resetDraftForNewSale } = usePosCartDraftPersistence({
    enabled: true,
    autosave: true,
    hydrateFromStorage: true,
  });
  const customerDocLabel = docTypeCode === "01" ? "RUC" : "DNI";
  const requiresBankSelection =
    paymentMethod === "TRANSFERENCIA" || paymentMethod === "YAPE";
  const requiresOperationNumber = paymentMethod !== "EFECTIVO";
  const isTableOrderCartLocked =
    loadingMesaOrder || toPositiveInt(selectedMesaOrderId, 0) > 0;
  const isProforma = docTypeCode === "101";
  const fiscalSummary = useMemo(() => {
    const totalAmount = roundCurrency(totals.total);

    if (isProforma) {
      const subtotalWithoutIgv = roundCurrency(
        items.reduce((acc, item) => {
          const quantity = Number(item.cantidad ?? 0);
          const safeQuantity =
            Number.isFinite(quantity) && quantity > 0 ? quantity : 0;
          const unitPriceWithoutIgv = roundCurrency(Number(item.precio ?? 0));
          return acc + safeQuantity * unitPriceWithoutIgv;
        }, 0),
      );

      return {
        gravada: subtotalWithoutIgv,
        igv: 0,
        documentTotal: subtotalWithoutIgv,
        cardAdditional:
          paymentMethod === "TARJETA"
            ? roundCurrency(subtotalWithoutIgv * 0.05)
            : 0,
      };
    }

    const summary = buildSaleMonetarySummary({
      lines: items.map((item) => ({
        quantity: Number(item.cantidad ?? 0),
        unitPrice: Number(item.precio ?? 0),
        unitMeasure: item.unidadMedida ?? "UND",
      })),
      pricesIncludeIgv: true,
      targetTotalWithIgv: totalAmount,
    });
    const documentTotal = roundCurrency(summary.totalWithIgv);

    return {
      gravada: roundCurrency(summary.subtotalWithoutIgv),
      igv: roundCurrency(summary.igv),
      documentTotal,
      cardAdditional:
        paymentMethod === "TARJETA" ? roundCurrency(documentTotal * 0.05) : 0,
    };
  }, [isProforma, items, paymentMethod, totals.total]);
  const totalAPagar = roundCurrency(
    fiscalSummary.documentTotal + fiscalSummary.cardAdditional,
  );

  useEffect(() => {
    const selectedClient = clients.find((client) => client.id === Number(clienteId));
    setPaymentFormValue("otherDocument", docTypeCode === "01" ? selectedClient?.dni ?? "" : selectedClient?.ruc ?? "");
    setPaymentFormValue("customerEmail", selectedClient?.email ?? "");
    setPaymentFormValue("paymentDeposit", paymentMethod === "EFECTIVO" ? "" : formatMoney(totalAPagar));
    setPaymentFormValue("paymentCash", paymentMethod === "EFECTIVO" ? formatMoney(totalAPagar) : "");
  }, [clients, clienteId, docTypeCode, paymentMethod, setPaymentFormValue, totalAPagar]);

  useEffect(() => {
    setPaymentDraft({
      docTypeCode,
      paymentMethod,
      clienteId: Number(clienteId) > 0 ? Number(clienteId) : null,
      customerName: normalizeText(customerName),
      customerId: normalizeText(customerId),
      bankEntity: normalizeText(bankEntity, "-"),
      nroOperacion: normalizeText(nroOperacion),
    });
  }, [
    bankEntity,
    clienteId,
    customerId,
    customerName,
    docTypeCode,
    nroOperacion,
    paymentMethod,
  ]);

  useEffect(() => {
    const currentBank = normalizeText(getPaymentFormValues("bankEntity"));
    if (paymentMethod === "EFECTIVO") {
      if (currentBank !== "-") {
        setPaymentFormValue("bankEntity", "-", { shouldDirty: false });
      }
      setPaymentFormValue("nroOperacion", "", { shouldDirty: false });
      return;
    }
    if (paymentMethod === "TARJETA") {
      if (!currentBank || currentBank === "-") {
        setPaymentFormValue("bankEntity", "BCP", { shouldDirty: false });
      }
      setPaymentFormValue("nroOperacion", "", { shouldDirty: false });
      return;
    }
    if (!currentBank || currentBank === "-") {
      setPaymentFormValue("bankEntity", "BCP", { shouldDirty: false });
    }
  }, [getPaymentFormValues, paymentMethod, setPaymentFormValue]);

  useEffect(() => {
    if (!clients.length) {
      fetchClients();
    }
  }, [clients.length, fetchClients]);

  const uniqueClients = useMemo(() => {
    const seen = new Set<string>();
    const result: Client[] = [];
    clients.forEach((client, index) => {
      const dniKey = client.dni ? normalizeText(client.dni) : "";
      const rucKey = client.ruc ? normalizeText(client.ruc) : "";
      const idKey =
        client.id !== undefined && client.id !== null ? `id-${client.id}` : "";
      const nameKey = client.nombreRazon ? `name-${client.nombreRazon}` : "";
      const key =
        (dniKey && `dni-${dniKey}`) ||
        (rucKey && `ruc-${rucKey}`) ||
        idKey ||
        nameKey ||
        `idx-${index}`;
      if (seen.has(key)) return;
      seen.add(key);
      result.push(client);
    });
    return result;
  }, [clients]);

  const clientOptions = useMemo<CustomerOption[]>(
    () =>
      uniqueClients.map((client) => ({
        value: client.nombreRazon ?? "",
        label: client.nombreRazon ?? "",
        dni: client.dni ?? "",
        ruc: client.ruc ?? "",
        id: client.id,
      })),
    [uniqueClients],
  );

  const facturaClientOptions = useMemo(
    () =>
      clientOptions.filter(
        (client) => normalizeText(client.label).toUpperCase() !== "VARIOS",
      ),
    [clientOptions],
  );

  const dniOptions = useMemo<CustomerOption[]>(
    () =>
      uniqueClients
        .filter((client) => client.dni?.trim())
        .map((client) => ({
          value: (client.dni ?? "").trim(),
          label: (client.dni ?? "").trim(),
          dni: (client.dni ?? "").trim(),
          nombreRazon: (client.nombreRazon ?? "").trim(),
          id: client.id,
        })),
    [uniqueClients],
  );

  const rucOptions = useMemo<CustomerOption[]>(
    () =>
      uniqueClients
        .filter((client) => client.ruc?.trim())
        .map((client) => ({
          value: (client.ruc ?? "").trim(),
          label: (client.ruc ?? "").trim(),
          ruc: (client.ruc ?? "").trim(),
          nombreRazon: (client.nombreRazon ?? "").trim(),
          id: client.id,
        })),
    [uniqueClients],
  );

  const facturaRucOptions = useMemo(
    () =>
      rucOptions.filter(
        (option) =>
          normalizeText(option.nombreRazon).toUpperCase() !== "VARIOS",
      ),
    [rucOptions],
  );

  const resolveDocumentValue = useCallback(
    (value: CustomerOption | string | null, type: "dni" | "ruc") => {
      const source = type === "ruc" ? rucOptions : dniOptions;
      const rawValue =
        typeof value === "object" && value !== null
          ? (value.inputValue ?? value.value ?? value.label)
          : value;
      const match = source.find(
        (option) => String(option.value) === String(rawValue),
      );
      const docFromMatch = match
        ? normalizeText(type === "ruc" ? match.ruc : match.dni)
        : "";
      return docFromMatch || normalizeText(rawValue);
    },
    [dniOptions, rucOptions],
  );

  const filterDocumentOptions = (
    options: CustomerOption[],
    state: { inputValue: string },
  ) => {
    const input = normalizeText(state.inputValue).toLowerCase();
    const filtered = options.filter((option) => {
      const label = normalizeText(option.label).toLowerCase();
      const value = normalizeText(option.value).toLowerCase();
      const doc = normalizeText(option.dni ?? option.ruc ?? "").toLowerCase();
      return (
        input === "" ||
        label.includes(input) ||
        value.includes(input) ||
        doc.includes(input)
      );
    });

    if (input) {
      const exists = filtered.some((option) => {
        const label = normalizeText(option.label).toLowerCase();
        const value = normalizeText(option.value).toLowerCase();
        const doc = normalizeText(option.dni ?? option.ruc ?? "").toLowerCase();
        return label === input || value === input || doc === input;
      });

      if (!exists) {
        filtered.push({
          label: `Usar ${customerDocLabel}: ${state.inputValue}`,
          value: state.inputValue,
          inputValue: state.inputValue,
        });
      }
    }

    return filtered;
  };

  const handleCustomerOptionSelected = (option: CustomerOption | null) => {
    if (!option) {
      setPaymentFormValue("customerName", "", { shouldDirty: true });
      setPaymentFormValue("customerId", "", { shouldDirty: true });
      setPaymentFormValue("clienteId", null, { shouldDirty: true });
      return;
    }

    const selectedName = normalizeText(option.nombreRazon ?? option.label);
    const docValue =
      docTypeCode === "01"
        ? normalizeText(option.ruc)
        : normalizeText(option.dni);

    setPaymentFormValue("customerName", selectedName, { shouldDirty: true });
    setPaymentFormValue("customerId", docValue, { shouldDirty: true });
    setPaymentFormValue("clienteId", option.id ?? null, { shouldDirty: true });
  };

  const ensureExistingCustomerByName = () => {
    const typedName = normalizeText(getPaymentFormValues("customerName"));
    if (!typedName) return;

    const options = docTypeCode === "01" ? facturaClientOptions : clientOptions;
    const matchedOption = options.find(
      (option) =>
        normalizeText(option.label).toLowerCase() === typedName.toLowerCase(),
    );

    if (!matchedOption) {
      toast.error(
        "Intentaste seleccionar un cliente que no existe, por favor agrega el cliente y seleccionalo.",
      );
      setPaymentFormValue("customerName", "", { shouldDirty: true });
      setPaymentFormValue("customerId", "", { shouldDirty: true });
      setPaymentFormValue("clienteId", null, { shouldDirty: true });
      return;
    }

    handleCustomerOptionSelected(matchedOption);
  };

  const mesaSelectOptions = useMemo(
    () =>
      mesasReadyToCharge.map((mesa) => ({
        value: String(mesa.idOrden),
        label: `${mesa.nroMesa}${
          mesa.estadoOrden && mesa.estadoOrden !== "-"
            ? ` - ${mesa.estadoOrden.replace(/_/g, " ")}`
            : ""
        }`,
      })),
    [mesasReadyToCharge],
  );

  const fetchProductCatalog = useCallback(async () => {
    setLoadingProducts(true);
    try {
      const response = await apiRequest<unknown>({
        url: buildApiUrl(PRODUCTS_CATALOG_ENDPOINT),
        method: "GET",
        fallback: [],
      });
      const parsedProducts = parseProductsCatalogPayload(response);
      setCatalogProducts(parsedProducts);
    } catch (error) {
      console.error("Error al cargar productos para POS", error);
      toast.error("No se pudo cargar la tabla de productos.");
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  const fetchMesasReadyToCharge = async (silent = false) => {
    if (!silent) setLoadingMesasReadyToCharge(true);
    try {
      const [readyToChargeResponse, kitchenResponse] = await Promise.all([
        apiRequest<unknown>({
          url: buildApiUrl("/Mesa/pedidos?estado=TERMINADO"),
          method: "GET",
          fallback: [],
        }),
        apiRequest<unknown>({
          url: buildApiUrl(
            `/Mesa/cocina/mesas?estados=${KITCHEN_ACTIVE_STATES}`,
          ),
          method: "GET",
          fallback: [],
        }),
      ]);

      const rowsByOrderId = new Map<number, MesaReadyToCharge>();
      for (const response of [kitchenResponse, readyToChargeResponse]) {
        const rows = parseMesasReadyPayload(response)
          .map(mapMesaReadyToCharge)
          .filter((row): row is MesaReadyToCharge => Boolean(row));

        for (const row of rows) {
          rowsByOrderId.set(row.idOrden, row);
        }
      }

      const rows = Array.from(rowsByOrderId.values()).sort((a, b) => {
        const mesaComparison = a.nroMesa.localeCompare(b.nroMesa, "es", {
          numeric: true,
          sensitivity: "base",
        });
        if (mesaComparison !== 0) return mesaComparison;
        return a.idOrden - b.idOrden;
      });

      setMesasReadyToCharge(rows);
    } catch (error) {
      console.error("Error al listar mesas listas para cobrar", error);
      if (!silent) {
        toast.error("No se pudo cargar la lista de mesas para cobrar.");
      }
    } finally {
      if (!silent) setLoadingMesasReadyToCharge(false);
    }
  };

  useEffect(() => {
    void fetchProductCatalog();
    void fetchMesasReadyToCharge(false);

    const refreshMs = 30000;
    const intervalId = window.setInterval(() => {
      void fetchMesasReadyToCharge(true);
    }, refreshMs);

    return () => window.clearInterval(intervalId);
  }, [fetchProductCatalog]);

  useEffect(() => {
    const routeState =
      (location.state as {
        preserveCart?: boolean;
        resetCart?: boolean;
      } | null) ?? null;
    const preserveCart = routeState?.preserveCart === true;
    const resetCart = routeState?.resetCart === true;
    const resetAfterPayment =
      typeof window !== "undefined" &&
      window.sessionStorage.getItem(POS_RESET_AFTER_PAYMENT_KEY) === "1";
    if (resetCart || resetAfterPayment) {
      if (resetAfterPayment && typeof window !== "undefined") {
        window.sessionStorage.removeItem(POS_RESET_AFTER_PAYMENT_KEY);
      }
      clearCart();
      clearEditingNota();
      setSelectedMesaOrderId("");
      void resetDraftForNewSale();
      return;
    }
    if (preserveCart) return;

    clearEditingNota();
    setSelectedMesaOrderId("");
  }, [clearCart, clearEditingNota, location.state, resetDraftForNewSale]);

  useEffect(() => {
    const currentEditingOrderId = toPositiveInt(editingNotaId, 0);
    if (currentEditingOrderId <= 0) return;
    const nextValue = String(currentEditingOrderId);
    setSelectedMesaOrderId((current) =>
      current === nextValue ? current : nextValue,
    );
  }, [editingNotaId]);

  const openMesaForPayment = async (mesa: MesaReadyToCharge) => {
    setLoadingMesaOrder(true);
    try {
      const serieForSelection = normalizeText(mesa.ordenSerie, "0001");
      const selectionResponse = await apiRequest<unknown>({
        url: buildApiUrl(
          `/Mesa/${mesa.idMesa}/seleccion?serie=${encodeURIComponent(
            serieForSelection,
          )}`,
        ),
        method: "GET",
        fallback: null,
      });

      const selection = resolveMesaSelectionPayload(selectionResponse);
      const cabecera = isRecord(selection?.cabecera)
        ? (selection?.cabecera as MesaSelectionCabeceraApi)
        : null;
      const resolvedOrderId = toPositiveInt(
        cabecera?.idOrden ?? selection?.codigoPedidoOrden ?? mesa.idOrden,
        mesa.idOrden,
      );
      let rawItems = Array.isArray(selection?.detalles)
        ? (selection?.detalles as NotaDetalleApi[])
        : [];

      if (!rawItems.length && resolvedOrderId > 0) {
        const fallbackResponse = await apiRequest<unknown>({
          url: buildApiUrl(`/Nota/${resolvedOrderId}/detalles`),
          method: "GET",
          config: { headers: { Accept: "text/plain" } },
          fallback: [],
        });
        rawItems = parseNotaDetallesPayload(fallbackResponse);
      }

      const mappedItems = rawItems
        .map(mapNotaDetalleToPosItem)
        .filter((item) => Number(item.cantidad ?? 0) > 0);

      if (!mappedItems.length) {
        toast.error("La mesa no tiene pedidos para cobrar.");
        return;
      }

      clearCart();
      clearEditingNota();
      setStoreItems(mappedItems);
      setServerItemsInStore(mappedItems);
      setEditingNotaInStore(resolvedOrderId);
      setEditingModeInStore(true);
      setSelectedMesaOrderId(String(resolvedOrderId));
      setProductSearch("");
      setShowCatalog(false);
    } catch (error) {
      console.error("Error al obtener detalle de mesa para cobro", error);
      toast.error("No se pudo cargar el pedido de la mesa.");
    } finally {
      setLoadingMesaOrder(false);
    }
  };

  const handleMesaOrderSelect = (orderIdValue: string) => {
    if (loadingMesaOrder) return;
    const resolvedOrderId = toPositiveInt(orderIdValue, 0);
    if (!resolvedOrderId) {
      setSelectedMesaOrderId("");
      setProductSearch("");
      setShowCatalog(true);
      clearCart();
      clearEditingNota();
      setEditingNotaInStore(null);
      setEditingModeInStore(false);
      setServerItemsInStore([]);
      toast.success(
        "Nuevo seleccionado: carrito limpio para venta para llevar.",
      );
      return;
    }

    const mesa = mesasReadyToCharge.find(
      (item) => item.idOrden === resolvedOrderId,
    );
    if (!mesa) {
      toast.error("No se encontro la mesa seleccionada.");
      return;
    }

    void openMesaForPayment(mesa);
  };

  const validatePaymentDraft = () => {
    const customerName = normalizeText(paymentDraft.customerName);
    const customerId = normalizeText(paymentDraft.customerId);
    const customerDigitsOnly = customerId.replace(/\D/g, "");

    if (!customerName) {
      toast.error("Ingresa nombre del cliente.");
      return false;
    }

    if (paymentDraft.docTypeCode === "01") {
      if (customerName.toUpperCase() === "VARIOS") {
        toast.error("Para Factura el cliente no puede ser VARIOS.");
        return false;
      }
      if (customerDigitsOnly.length !== 11) {
        toast.error("RUC invalido. Debe tener 11 digitos.");
        return false;
      }
    } else if (paymentDraft.docTypeCode !== "101") {
      if (customerDigitsOnly.length !== 8) {
        toast.error("DNI invalido. Debe tener 8 digitos.");
        return false;
      }
    }

    if (requiresBankSelection) {
      const bankEntity = normalizeText(paymentDraft.bankEntity, "-");
      if (bankEntity === "-") {
        toast.error("Selecciona entidad bancaria.");
        return false;
      }
    }

    if (requiresOperationNumber && !normalizeText(paymentDraft.nroOperacion)) {
      toast.error("Ingresa N° de operación.");
      return false;
    }

    return true;
  };

  const showCart = () => {
    setProductSearch("");
    setShowCatalog(false);
    productSearchRef.current?.focus({ preventScroll: true });
  };

  const handleProductsKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Escape" || event.defaultPrevented || event.nativeEvent.isComposing) return;
    if ((event.target as HTMLElement).closest("select")) return;
    event.preventDefault();
    event.stopPropagation();
    showCart();
  };

  const handleProductSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter" && event.key !== "ArrowDown") return;
    const group = showCatalog ? "pos-catalog-quantity" : "pos-cart-quantity";
    const firstInput = Array.from(
      productsPanelRef.current?.querySelectorAll<HTMLInputElement>(`[data-nav-group="${group}"]`) ?? [],
    ).find((input) => !input.disabled && input.getClientRects().length > 0);
    if (!firstInput) return;
    event.preventDefault();
    firstInput.focus();
  };

  const goToPayment = () => {
    if (loadingMesaOrder) return;
    if (!items.length) {
      toast.error("Agrega productos al carrito.");
      return;
    }

    const hasInvalidQuantity = items.some(
      (item) => Number(item.cantidad ?? 0) <= 0,
    );
    if (hasInvalidQuantity) {
      toast.error("Hay productos con cantidad invalida.");
      return;
    }
    if (!validatePaymentDraft()) {
      paymentPanelRef.current?.focus();
      paymentPanelRef.current?.scrollIntoView({ block: "nearest" });
      return;
    }

    const normalizedPath = location.pathname.toLowerCase();
    const resolvedEditingOrderId = toPositiveInt(editingNotaId, 0);
    const paymentPrefill = {
      docTypeCode: paymentDraft.docTypeCode,
      paymentMethod: paymentDraft.paymentMethod,
      clienteId: paymentDraft.clienteId,
      customerName: normalizeText(paymentDraft.customerName),
      customerId: normalizeText(paymentDraft.customerId),
      bankEntity: normalizeText(paymentDraft.bankEntity, "-"),
      nroOperacion: normalizeText(paymentDraft.nroOperacion),
    };
    if (resolvedEditingOrderId > 0) {
      const tablePaymentTarget = normalizedPath.includes("/sales/")
        ? `/sales/pos/table-payment/${resolvedEditingOrderId}?mode=edit&from=table_charge`
        : `/pos/payment/${resolvedEditingOrderId}?mode=edit&from=table_charge`;
      navigate(tablePaymentTarget, {
        state: { paymentPrefill, preserveCart: true },
      });
      return;
    }

    const paymentTarget = normalizedPath.includes("/sales/")
      ? "/sales/pos/payment?from=takeaway"
      : "/pos/payment?from=takeaway";
    // Flujo de productos = nuevo registro para llevar, nunca edicion de nota.
    setEditingNotaInStore(null);
    setEditingModeInStore(false);
    setServerItemsInStore([]);
    clearEditingNota();
    navigate(paymentTarget, {
      state: { paymentPrefill, preserveCart: true },
    });
  };

  const handleOpenCreateClientModal = () => {
    openDialog({
      title: "Registrar cliente",
      maxWidth: "lg",
      fullWidth: true,
      confirmText: "Guardar",
      cancelText: "Cancelar",
      content: <CustomerFormBase mode="create" variant="modal" onSave={async () => false} onNew={() => {}} />,
      onConfirm: async (rawData) => {
        const data = (rawData ?? {}) as Partial<Client>;
        const payload: Omit<Client, "id"> = {
          nombreRazon: normalizeText(data.nombreRazon).toUpperCase(),
          ruc: normalizeText(data.ruc),
          dni: normalizeText(data.dni),
          direccionFiscal: normalizeText(data.direccionFiscal),
          direccionDespacho: normalizeText(data.direccionDespacho),
          telefonoMovil: normalizeText(data.telefonoMovil),
          email: normalizeText(data.email),
          registradoPor: normalizeText(data.registradoPor, "Admin"),
          estado: normalizeText(data.estado, "ACTIVO"),
          fecha: data.fecha ?? null,
        };
        if (!payload.nombreRazon) {
          toast.error("El nombre o razón social es obligatorio.");
          return false;
        }
        const result = await addClient(payload);
        if (!result.ok) {
          toast.error(result.error ?? "No se pudo crear el cliente.");
          return false;
        }
        await fetchClients();
        const createdClient = useClientsStore.getState().clients.find((client) =>
          (payload.ruc && client.ruc === payload.ruc) ||
          (payload.dni && client.dni === payload.dni) ||
          client.nombreRazon.toLowerCase() === payload.nombreRazon.toLowerCase()
        );
        setPaymentFormValue("customerName", createdClient?.nombreRazon ?? payload.nombreRazon, { shouldDirty: true });
        setPaymentFormValue("customerId", docTypeCode === "01" ? payload.ruc : payload.dni, { shouldDirty: true });
        setPaymentFormValue("clienteId", createdClient?.id ?? null, { shouldDirty: true });
        toast.success("Cliente creado correctamente.");
        return true;
      },
    });
  };

  const handleRemoveCartItem = (key: number) => {
    if (isTableOrderCartLocked) {
      toast.error("El pedido de mesa no se puede eliminar desde cobro.");
      return;
    }
    removeItem(key);
  };

  return (
    <div className="space-y-6">
      <section className="space-y-4">
        <div className="flex justify-end">
          <button
            type="button"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-green-700 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            onClick={goToPayment}
            disabled={!items.length || loadingMesaOrder}
          >
            <ShoppingCart className="h-4 w-4" />
            {loadingMesaOrder ? "Cargando pedido…" : "Confirmar"}
          </button>
        </div>
        <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,32%)] 2xl:grid-cols-[minmax(0,1fr)_440px]">
          <div ref={productsPanelRef} onKeyDown={handleProductsKeyDown} className="min-w-0 space-y-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <SearchInput
                ref={productSearchRef}
                autoFocus
                aria-label="Buscar producto por código o nombre"
                placeholder="Buscar por código o nombre"
                className="w-full sm:w-auto sm:min-w-48 sm:flex-1"
                value={productSearch}
                onChange={(event) => {
                  const value = event.target.value;
                  setProductSearch(value);
                  setShowCatalog(Boolean(value.trim()));
                }}
                onKeyDown={handleProductSearchKeyDown}
                onClear={showCart}
              />
              <select
                aria-label="Mesa para cobrar"
                value={selectedMesaOrderId}
                onChange={(event) => handleMesaOrderSelect(event.target.value)}
                disabled={loadingMesasReadyToCharge || loadingMesaOrder}
                className="h-11 min-w-0 max-w-full flex-1 rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-800 disabled:bg-slate-100 sm:flex-none"
              >
                <option value="">
                  {loadingMesasReadyToCharge ? "Cargando mesas..." : "Para llevar"}
                </option>
                {mesaSelectOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>
            {showCatalog ? (
              <SaleProductCatalog
                products={catalogProducts}
                search={productSearch}
                loading={loadingProducts}
                disabled={isTableOrderCartLocked}
              />
            ) : (
              <section aria-label="Detalle de la venta" className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                <div className="max-h-[46vh] overflow-auto">
                  <table className="w-full min-w-[500px] border-collapse text-sm">
                    <thead className="sticky top-0 bg-white text-xs uppercase tracking-wide text-slate-400">
                      <tr>
                        <th className="border-b border-slate-100 px-4 py-2 text-left font-medium">Descripción</th>
                        <th className="border-b border-slate-100 px-4 py-2 text-right font-medium">Cantidad</th>
                        <th className="border-b border-slate-100 px-4 py-2 text-right font-medium">Precio</th>
                        <th className="border-b border-slate-100 px-4 py-2 text-right font-medium">Importe</th>
                        <th className="border-b border-slate-100 px-4 py-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {items.length === 0 ? (
                        <tr><td colSpan={5} className="px-5 py-14 text-center text-sm text-slate-400">Agrega productos para la venta.</td></tr>
                      ) : items.map((item) => {
                        const key = getCartItemKey(item);
                        return (
                          <tr key={key} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
                            <td className="px-4 py-2 text-slate-600">{item.nombre}</td>
                            <td className="px-4 py-2 text-right">
                              <PosQuantityInput label={`Cantidad de ${item.nombre}`} quantity={item.cantidad} group="pos-cart-quantity" disabled={isTableOrderCartLocked} onQuantityChange={(value) => updateQuantity(key, value)} />
                            </td>
                            <td className="px-4 py-2 text-right text-slate-600">{formatMoney(Number(item.precio ?? 0))}</td>
                            <td className="px-4 py-2 text-right font-semibold text-slate-800">{formatMoney(Number(item.precio ?? 0) * Number(item.cantidad ?? 0))}</td>
                            <td className="px-4 py-2 text-right">
                              <button type="button" onClick={() => handleRemoveCartItem(key)} disabled={isTableOrderCartLocked} aria-label={`Quitar ${item.nombre}`} className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-red-100 text-red-500 hover:bg-red-50 disabled:opacity-40">
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/60 px-4 py-2 text-sm">
                  <span className="font-semibold text-slate-600">Items: {items.length}</span>
                  <span className="font-semibold text-slate-900">Total S/ {formatMoney(totalAPagar)}</span>
                </div>
              </section>
            )}
          </div>

          <aside ref={paymentPanelRef} tabIndex={-1} aria-label="Pago" className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white lg:sticky lg:top-4">
              <div className="px-4 py-3">
                <HookForm
                  methods={paymentFormMethods}
                  onSubmit={() => undefined}
                  preventSubmitOnEnter
                  className="space-y-2 [&_.MuiOutlinedInput-root]:h-10"
                >
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Documento</p>
                  <div className="grid grid-cols-2 gap-2">
                    <HookFormSelect
                      name="docTypeCode"
                      label="Documento"
                      options={[
                        { value: "101", label: "Proforma V" },
                        { value: "03", label: "Boleta" },
                        { value: "01", label: "Factura" },
                      ]}
                    />
                    <HookFormInput name="correlativeDisplay" label="Correlativo" placeholder="Se asigna al confirmar" disabled />
                  </div>
                  <div className="h-px bg-slate-100" />
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Pago</p>
                  <div className="grid grid-cols-2 gap-2">
                    <HookFormSelect
                      name="paymentMethod"
                      label="Forma pago"
                      options={[
                        { value: "EFECTIVO", label: "Efectivo" },
                        { value: "TARJETA", label: "Tarjeta" },
                        { value: "TRANSFERENCIA", label: "Transferencia" },
                        { value: "YAPE", label: "Yape" },
                      ]}
                    />
                      <HookFormSelect
                        name="bankEntity"
                        label="Entidad"
                        disabled={paymentMethod === "EFECTIVO" || paymentMethod === "TARJETA"}
                        options={[
                          { value: "-", label: "-" },
                          { value: "BCP", label: "BCP" },
                          { value: "INTERBANK", label: "INTERBANK" },
                          { value: "CONTINENTAL", label: "CONTINENTAL" },
                        ]}
                      />
                      <HookFormInput
                        name="nroOperacion"
                        label="Nro Operación"
                        placeholder="Número"
                        disabled={paymentMethod === "EFECTIVO"}
                      />
                      <HookFormInput name="paymentDeposit" label="Depósito" disabled />
                      <div className="col-span-2">
                        <HookFormInput name="paymentCash" label="Efectivo" disabled />
                      </div>
                    </div>
                  <div className="h-px bg-slate-100" />
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Cliente</p>
                  <div className="grid grid-cols-2 items-end gap-2">
                  <HookFormAutocomplete
                    name="customerName"
                    className="!mt-1"
                    label="Cliente"
                    placeholder="Seleccionar cliente"
                    options={
                      docTypeCode === "01"
                        ? facturaClientOptions
                        : clientOptions
                    }
                    syncInputToValue
                    onInputBlur={ensureExistingCustomerByName}
                    onOptionSelected={(option) =>
                      handleCustomerOptionSelected(
                        option as CustomerOption | null,
                      )
                    }
                  />
                  <button
                    type="button"
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-md border border-slate-200 px-3 text-sm font-medium text-slate-600 hover:bg-slate-50"
                    onClick={handleOpenCreateClientModal}
                  >
                    <UserPlus className="h-4 w-4" />
                    Agregar
                  </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                  <div className={docTypeCode === "01" ? "order-2" : "order-1"}>
                  <HookFormAutocomplete
                    name="customerId"
                    className="!mt-1"
                    label={customerDocLabel}
                    placeholder={
                      docTypeCode === "01" ? "Número de RUC" : "Número de DNI"
                    }
                    options={
                      docTypeCode === "01" ? facturaRucOptions : dniOptions
                    }
                    allowCreate
                    createLabel={(value) =>
                      `Usar ${customerDocLabel}: ${value}`
                    }
                    filterOptions={filterDocumentOptions as never}
                    isOptionEqualToValue={(option, value) =>
                      String(option?.value) ===
                      String((value as CustomerOption)?.value ?? value)
                    }
                    onOptionSelected={(option) => {
                      if (!option) {
                        setPaymentFormValue("customerId", "", {
                          shouldDirty: true,
                        });
                        setPaymentFormValue("clienteId", null, {
                          shouldDirty: true,
                        });
                        return;
                      }

                      const selectedDoc = resolveDocumentValue(
                        option as CustomerOption,
                        docTypeCode === "01" ? "ruc" : "dni",
                      );
                      const selectedName = normalizeText(
                        (option as CustomerOption).nombreRazon,
                      );

                      setPaymentFormValue("customerId", selectedDoc, {
                        shouldDirty: true,
                      });
                      if (selectedName) {
                        setPaymentFormValue("customerName", selectedName, {
                          shouldDirty: true,
                        });
                        setPaymentFormValue(
                          "clienteId",
                          (option as CustomerOption).id ?? null,
                          { shouldDirty: true },
                        );
                      }
                    }}
                  />
                  </div>
                  <div className={docTypeCode === "01" ? "order-1" : "order-2"}>
                  <HookFormInput name="otherDocument" label={docTypeCode === "01" ? "DNI" : "RUC"} disabled />
                  </div>
                  </div>
                  <HookFormInput name="customerEmail" label="Correo" type="email" disabled />
                </HookForm>

              </div>
          </aside>
        </div>
      </section>
    </div>
  );
};

export default POSPage;
