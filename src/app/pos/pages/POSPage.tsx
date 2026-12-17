import { useCompanyIgv } from "@/app/pos/hooks/useCompanyIgv";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import { useForm } from "react-hook-form";
import {
  ShoppingCart,
  PackageSearch,
  RotateCcw,
  Trash2,
  UserPlus,
  Plus,
  Printer,
  FileDown,
} from "lucide-react";
import { SaleProductCatalog } from "@/app/sales/components/SaleProductCatalog";
import NavigableNumberInput from "@/components/inputs/NavigableNumberInput";
import SearchInput from "@/components/inputs/SearchInput";
import { BackArrowButton } from "@/components/common/BackArrowButton";
import type { TicketDocumentProps } from "@/components/Ticket";
import { HookForm } from "@/components/forms/HookForm";
import { HookFormAutocomplete } from "@/components/forms/HookFormAutocomplete";
import { HookFormInput } from "@/components/forms/HookFormInput";
import { HookFormSelect } from "@/components/forms/HookFormSelect";
import { usePosStore, selectTotals } from "@/app/pos/store/pos.store";
import { useClientsStore } from "@/app/customers/store/customers.store";
import { useAuthStore } from "@/app/auth/store/auth.store";
import type { AuthUser } from "@/app/auth/store/auth.store";
import { useMesasRealtime } from "@/app/tables/realtime/useMesasRealtime";
import type { MesasEvent } from "@/app/tables/realtime/mesasEvents";
import CustomerDialogContent from "@/app/customers/components/CustomerDialogContent";
import {
  indexSaleClients,
  searchSaleClients,
} from "@/app/sales/helpers/saleClientSearch";
import { useDialogStore } from "@/app/store/dialog.store";
import { usePosCartDraftPersistence } from "@/app/pos/hooks/usePosCartDraftPersistence";
import type { Product } from "@/app/products/types/product";
import type { PosCartItem } from "@/app/pos/types/pos";
import type { Client } from "@/app/customers/types/customer";
import { calculateSalePaymentTotals } from "@/shared/helpers/salePaymentTotals";
import { getSavedSaleTotals } from "@/shared/helpers/savedSaleTotals";
import { toast } from "@/shared/ui/toast";
import { apiRequest } from "@/shared/helpers/apiRequest";
import { buildApiUrl } from "@/shared/config/api";
import { printWithAgent } from "@/shared/helpers/printWithAgent";
import { downloadCpeFile } from "@/shared/helpers/downloadCpeFile";
import { getLocalDateISO } from "@/shared/helpers/localDate";
import { dateForInput } from "@/shared/helpers/formatDate";
import {
  buildSaleMonetarySummary,
  normalizeSunatUnitCode,
  roundCurrency,
  validateSaleMonetarySummary,
} from "@/shared/helpers/saleMonetary";

const SaleNotePdfPanel = lazy(() => import("@/app/pos/pages/SaleNotePdfPanel"));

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
  tieneOrdenActiva?: unknown;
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
  paymentMethod: string;
  clienteId: number | null;
  customerName: string;
  customerId: string;
  bankEntity: string;
  nroOperacion: string;
};

type PosPaymentFormValues = PosPaymentDraft & {
  issueDate: string;
  correlativeDisplay: string;
  paymentDeposit: string;
  paymentCash: string;
  otherDocument: string;
  customerPhone: string;
  deliveryAddress: string;
  movementCost: string;
};

const newPaymentFormValues = (): PosPaymentFormValues => ({
  docTypeCode: "03",
  paymentMethod: "EFECTIVO",
  clienteId: null,
  customerName: "",
  customerId: "",
  bankEntity: "-",
  nroOperacion: "",
  issueDate: getLocalDateISO(),
  correlativeDisplay: "",
  paymentDeposit: "",
  paymentCash: "",
  otherDocument: "",
  customerPhone: "",
  deliveryAddress: "",
  movementCost: "",
});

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
const POS_TABLE_ORDER_STATES = "REGISTRADO,EN_PREPARACION,TERMINADO";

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

const isGeneralClient = (client: Client) =>
  normalizeText(client.nombreRazon)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase() === "PUBLICO GENERAL";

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

const loadSavedSaleDetails = async (id: number): Promise<NotaDetalleApi[]> => {
  const all: NotaDetalleApi[] = [];
  for (let page = 1; ; page++) {
    const result = await apiRequest<unknown>({
      url: buildApiUrl(`/Nota/${id}/detalles?page=${page}&pageSize=100`),
      method: "GET",
    });
    if (!Array.isArray(result))
      throw new Error("No se pudieron cargar los productos de la venta.");
    all.push(...(result as NotaDetalleApi[]));
    if (result.length < 100) return all;
  }
};

const mapSavedSaleItems = (
  header: Record<string, unknown>,
  detail: NotaDetalleApi[],
): PosCartItem[] => {
  const mapped = detail.map((line) => {
    const item = mapNotaDetalleToPosItem(line);
    const savedPrice = Number(
      line.detallePrecio ??
        line.precioUnitario ??
        line.precio ??
        line.detalleCosto ??
        0,
    );
    return { ...item, precio: Number.isFinite(savedPrice) ? savedPrice : 0 };
  });
  const detailTotal = mapped.reduce(
    (sum, item) => sum + item.precio * item.cantidad,
    0,
  );
  const documentTotal = Number(header.notaTotal ?? 0);
  const storedSubtotal = Number(header.notaSubtotal ?? 0);
  const historicalFactor =
    storedSubtotal > 0 && documentTotal >= storedSubtotal
      ? documentTotal / storedSubtotal
      : 1;
  const isProforma = normalizeText(header.notaDocu)
    .toUpperCase()
    .includes("PROFORMA");
  if (
    !isProforma &&
    documentTotal > 0 &&
    Math.abs(roundCurrency(detailTotal * historicalFactor) - documentTotal) <=
      0.05 &&
    Math.abs(roundCurrency(detailTotal) - documentTotal) > 0.05
  )
    mapped.forEach((item) => {
      item.precio = roundCurrency(item.precio * historicalFactor);
    });
  return mapped;
};

const buildSavedSaleTicket = (
  header: Record<string, unknown>,
  saleItems: PosCartItem[],
  saleId: number,
  user: AuthUser | null,
  tasaIgv: number | null,
): TicketDocumentProps | null => {
  if (
    !user ||
    !saleItems.length ||
    toPositiveInt(header.companiaId) !== toPositiveInt(user.companyId)
  )
    return null;
  const date = normalizeText(header.notaFecha);
  const emissionDate = /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? `${date}T00:00:00`
    : date;
  if (!emissionDate || Number.isNaN(new Date(emissionDate).getTime()))
    return null;
  const document = normalizeText(header.notaDocu).toUpperCase();
  const docType = document.includes("FACTURA")
    ? "factura"
    : document.includes("BOLETA")
      ? "boleta"
      : document.includes("PROFORMA")
        ? "proforma"
        : null;
  if (!docType) return null;
  const total = Number(header.notaTotal ?? header.notaPagar ?? 0) || 0;
  const subtotal = Number(header.notaSubtotal ?? 0) || 0;
  const icbper = Number(header.icbper ?? 0) || 0;
  const igv = roundCurrency(Math.max(0, total - subtotal - icbper));
  const rate =
    subtotal > 0 &&
    tasaIgv != null &&
    Math.abs(roundCurrency((subtotal * tasaIgv) / 100) - igv) <= 0.02
      ? tasaIgv
      : undefined;
  return {
    consultationCopy:
      docType === "factura" &&
      normalizeText(header.estadoSunat).toUpperCase() !== "ENVIADO",
    emissionDate,
    status: normalizeText(header.notaEstado),
    clientName: normalizeText(header.clienteNombre),
    clientId: normalizeText(
      docType === "factura" ? header.clienteRuc : header.clienteDni,
    ),
    clientAddress: normalizeText(header.notaDireccion),
    docType,
    paymentMethod: normalizeText(header.notaFormaPago),
    paymentCondition: normalizeText(header.notaCondicion),
    seller: normalizeText(header.notaUsuario),
    items: saleItems,
    totals: {
      subTotal: total,
      total,
      itemCount: saleItems.reduce((sum, item) => sum + item.cantidad, 0),
    },
    summary: {
      operacionGravada: subtotal,
      descuento: Number(header.notaDescuento ?? 0) || 0,
      subtotal,
      igv,
      igvRate: rate,
      icbper,
      total,
    },
    documentNumber: [header.notaSerie, header.notaNumero]
      .map((value) => normalizeText(value))
      .filter(Boolean)
      .join("-"),
    noteId: saleId,
    companyName: user.companyName || user.companyCommercialName,
    companyRuc: user.companyRuc,
    companyAddress: user.companySunatAddress,
    companyDistrict: user.companyUbigeoName,
    companyPhone: user.companyPhone,
  };
};

const printSavedSale = async (
  saleId: number,
  user: AuthUser | null,
  tasaIgv: number | null,
) => {
  const [header, detail] = await Promise.all([
    apiRequest<unknown>({ url: buildApiUrl(`/Nota/${saleId}`), method: "GET" }),
    loadSavedSaleDetails(saleId),
  ]);
  if (!isRecord(header) || "isAxiosError" in header)
    throw new Error(
      "No se pudieron cargar los datos guardados del comprobante.",
    );
  const ticket = buildSavedSaleTicket(
    header,
    mapSavedSaleItems(header, detail),
    saleId,
    user,
    tasaIgv,
  );
  if (
    !ticket ||
    !normalizeText(header.notaSerie) ||
    !normalizeText(header.notaNumero)
  )
    throw new Error(
      "No se pudo preparar el comprobante con su serie y correlativo guardados.",
    );
  if (ticket.consultationCopy)
    throw new Error(
      "La factura aún no figura como enviada a SUNAT; revisa su estado.",
    );
  const { generateSaleNotePdf } =
    await import("@/app/pos/pages/generateSaleNotePdf");
  await printWithAgent(await generateSaleNotePdf(ticket), "comprobante");
};

const mapMesaReadyToCharge = (
  item: MesaReadyToChargeApi,
): MesaReadyToCharge | null => {
  const idMesa = toPositiveInt(item.idMesa, 0);
  const idOrden = toPositiveInt(item.idOrden, 0);

  if (!idMesa || !idOrden) return null;

  return {
    idMesa,
    nroMesa: normalizeText(
      item.nroMesa,
      normalizeText(item.nroMesas, `MESA ${idMesa}`),
    ),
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

function PosQuantityInput({
  label,
  quantity,
  group,
  disabled,
  onQuantityChange,
}: {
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
        if (Number.isSafeInteger(Math.round(parsed * 100)))
          onQuantityChange(parsed);
      }}
      onBlur={() => setDraft(null)}
      className="ml-auto h-8 w-24 rounded-md border border-slate-300 bg-white px-2 text-right text-sm text-slate-800 outline-none focus:border-red-400 focus:ring-1 focus:ring-red-100 disabled:bg-slate-50"
    />
  );
}

function PosPriceInput({
  item,
  disabled,
  onPriceChange,
}: {
  item: PosCartItem;
  disabled: boolean;
  onPriceChange: (price: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const minPrice = Math.max(0, Number(item.precioMinimo) || 0);

  return (
    <NavigableNumberInput
      type="text"
      inputMode="decimal"
      navGroup="pos-cart-price"
      aria-label={`Precio unitario de ${item.nombre}`}
      disabled={disabled}
      title={
        disabled && item.precioMinimo === undefined
          ? "Costo del producto no disponible"
          : undefined
      }
      value={draft ?? formatMoney(item.precio)}
      onChange={(value) => {
        if (!/^\d*(?:[.,]\d{0,2})?$/.test(value)) return;
        setDraft(value);
        const price = Number(value.replace(",", "."));
        if (Number.isFinite(price) && price > 0 && price >= minPrice)
          onPriceChange(price);
      }}
      onBlur={() => {
        if (draft !== null) {
          const price = Number(draft.replace(",", "."));
          if (!draft.trim() || !Number.isFinite(price) || price <= 0) {
            toast.error("El precio debe ser mayor que cero.");
          } else if (price < minPrice) {
            toast.error(
              `El precio no puede ser menor al costo de S/ ${formatMoney(minPrice)}.`,
            );
          }
        }
        setDraft(null);
      }}
      className="ml-auto h-8 w-24 rounded-md border border-slate-300 bg-white px-2 text-right text-sm text-slate-800 outline-none focus:border-red-400 focus:ring-1 focus:ring-red-100 disabled:bg-slate-50"
    />
  );
}

const POSPage = () => {
  const { notaId: viewNoteId } = useParams<{ notaId?: string }>();
  const navigate = useNavigate();
  const tasaIgv = useCompanyIgv();
  const isReadOnly = Boolean(viewNoteId);
  const [viewItems, setViewItems] = useState<PosCartItem[]>([]);
  const [viewTotal, setViewTotal] = useState(0);
  const [loadingView, setLoadingView] = useState(false);
  const [viewError, setViewError] = useState("");
  const [viewTab, setViewTab] = useState<"detail" | "pdf">("detail");
  const [viewReceipt, setViewReceipt] = useState<Record<
    string,
    unknown
  > | null>(null);
  const [generatingViewedPdf, setGeneratingViewedPdf] = useState(false);
  const [sendingInvoice, setSendingInvoice] = useState(false);
  const [invoiceOutcomeUnknown, setInvoiceOutcomeUnknown] = useState(false);
  const [selectedMesaOrderId, setSelectedMesaOrderId] = useState("");
  const [showCatalog, setShowCatalog] = useState(!isReadOnly);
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
  const [mesaNeedsRefresh, setMesaNeedsRefresh] = useState(false);
  const mesaRequestsRef = useRef(0);
  const mesaChangeVersionRef = useRef(0);
  const openingMesaIdRef = useRef<number | null>(null);
  const selectedMesaRef = useRef<MesaReadyToCharge | null>(null);
  const selectedMesaOrderIdRef = useRef("");
  const mesaRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const [savingSale, setSavingSale] = useState(false);
  const [saleOutcomeUnknown, setSaleOutcomeUnknown] = useState(false);
  const savingSaleRef = useRef(false);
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
    defaultValues: newPaymentFormValues(),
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
  const paymentDeposit = watch("paymentDeposit");
  const paymentCash = watch("paymentCash");
  const movementCost = watch("movementCost");
  const location = useLocation();
  selectedMesaOrderIdRef.current = selectedMesaOrderId;
  selectedMesaRef.current =
    mesasReadyToCharge.find(
      (mesa) => String(mesa.idOrden) === selectedMesaOrderId,
    ) ?? selectedMesaRef.current;
  const cartItems = usePosStore((state) => state.items);
  const cartTotals = usePosStore(selectTotals);
  const items = isReadOnly ? viewItems : cartItems;
  const totals = isReadOnly
    ? {
        ...cartTotals,
        total: viewTotal,
        subTotal: viewTotal,
        itemCount: viewItems.reduce((sum, item) => sum + item.cantidad, 0),
      }
    : cartTotals;
  const updateQuantity = usePosStore((state) => state.updateQuantity);
  const updatePrice = usePosStore((state) => state.updatePrice);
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
  useEffect(() => {
    if (!selectedMesaOrderId || isReadOnly || !catalogProducts.length) return;
    let changed = false;
    const updated = cartItems.map((item) => {
      const product = catalogProducts.find(
        (candidate) =>
          candidate.id === item.productId &&
          normalizeText(candidate.unidadMedida).toLowerCase() ===
            normalizeText(item.unidadMedida).toLowerCase(),
      );
      if (!product) return item;
      const cost = Math.max(0, toDecimal(product.preCosto));
      if (item.precioMinimo === cost) return item;
      changed = true;
      return { ...item, precioMinimo: cost };
    });
    if (changed) setStoreItems(updated);
  }, [
    cartItems,
    catalogProducts,
    isReadOnly,
    selectedMesaOrderId,
    setStoreItems,
  ]);
  const { clients, fetchClients, addClient, updateClient, deleteClient } =
    useClientsStore();
  const selectedClient = clients.find(
    (client) => client.id === Number(clienteId),
  );
  const closeDialog = useDialogStore((state) => state.closeDialog);
  const openDialog = useDialogStore((state) => state.openDialog);
  const user = useAuthStore((state) => state.user);
  const { resetDraftForNewSale, markDraftAsConfirmed } =
    usePosCartDraftPersistence({
      enabled: !isReadOnly,
      autosave: true,
      hydrateFromStorage: true,
    });
  const requiresBankSelection =
    Boolean(paymentMethod) &&
    !["EFECTIVO", "(SELECCIONE)", "-"].includes(paymentMethod);
  const isMixedCashPayment =
    paymentMethod.includes("/") && paymentMethod.includes("EFECTIVO");
  const automaticBank = ["YAPE", "YAPE/EFECTIVO"].includes(
    paymentMethod,
  )
    ? "BCP"
    : null;
  const isTableOrderCartLocked =
    isReadOnly || loadingMesaOrder || toPositiveInt(selectedMesaOrderId, 0) > 0;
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
      };
    }

    const summary = buildSaleMonetarySummary({
      lines: items.map((item) => ({
        quantity: Number(item.cantidad ?? 0),
        unitPrice: Number(item.precio ?? 0),
        unitMeasure: item.unidadMedida ?? "UND",
      })),
      porcentajeIgv: tasaIgv ?? 18,
      pricesIncludeIgv: true,
      targetTotalWithIgv: totalAmount,
    });
    const documentTotal = roundCurrency(summary.totalWithIgv);

    return {
      gravada: roundCurrency(summary.subtotalWithoutIgv),
      igv: roundCurrency(summary.igv),
      documentTotal,
    };
  }, [isProforma, items, totals.total, tasaIgv]);
  const mobility = roundCurrency(Math.max(0, Number(movementCost) || 0));
  const paymentTotals = calculateSalePaymentTotals({
    productsTotal: fiscalSummary.documentTotal,
    mobility,
    isCard: paymentMethod === "TARJETA",
    isProforma,
    taxRate: tasaIgv ?? 18,
  });
  const adicionalTarjeta = paymentTotals.cardAdditional;
  const totalDocumento = paymentTotals.total;
  const subtotalConMovilidad = paymentTotals.subtotal;
  const totalAPagar = isReadOnly
    ? viewTotal
    : totalDocumento;
  const savedTotals = isReadOnly && viewReceipt
    ? getSavedSaleTotals(viewReceipt, isProforma)
    : null;
  const displaySummaryAmount = (value: number | null | undefined) =>
    value == null ? "—" : `S/ ${formatMoney(value)}`;

  useEffect(() => {
    const selectedClient = clients.find(
      (client) => client.id === Number(clienteId),
    );
    if (selectedClient || !isReadOnly) {
      setPaymentFormValue(
        "otherDocument",
        docTypeCode === "01"
          ? (selectedClient?.dni ?? "")
          : (selectedClient?.ruc ?? ""),
      );
    }
  }, [clients, clienteId, docTypeCode, isReadOnly, setPaymentFormValue]);

  useEffect(() => {
    if (isReadOnly) return;
    const selectedClient = clients.find(
      (client) => client.id === Number(clienteId),
    );
    setPaymentFormValue("customerPhone", selectedClient?.telefonoMovil ?? "");
  }, [clients, clienteId, isReadOnly, setPaymentFormValue]);

  useEffect(() => {
    if (isReadOnly) return;
    const deposit = isMixedCashPayment
      ? Math.min(Math.max(0, Number(paymentDeposit) || 0), totalAPagar)
      : paymentMethod === "EFECTIVO" || paymentMethod === "(SELECCIONE)"
        ? 0
        : totalAPagar;
    const cash =
      paymentMethod === "EFECTIVO"
        ? totalAPagar
        : isMixedCashPayment
          ? Math.max(totalAPagar - deposit, 0)
          : 0;
    if (!isMixedCashPayment)
      setPaymentFormValue(
        "paymentDeposit",
        deposit ? formatMoney(deposit) : "",
      );
    setPaymentFormValue("paymentCash", cash ? formatMoney(cash) : "");
  }, [
    isReadOnly,
    isMixedCashPayment,
    paymentMethod,
    paymentDeposit,
    setPaymentFormValue,
    totalAPagar,
  ]);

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
    if (isReadOnly) return;
    const currentBank = normalizeText(getPaymentFormValues("bankEntity"));
    if (!requiresBankSelection) {
      if (currentBank !== "-") {
        setPaymentFormValue("bankEntity", "-", { shouldDirty: false });
      }
      setPaymentFormValue("nroOperacion", "", { shouldDirty: false });
      return;
    }
    if (automaticBank) {
      if (currentBank !== automaticBank)
        setPaymentFormValue("bankEntity", automaticBank, {
          shouldDirty: false,
        });
      return;
    }
    if (!currentBank || currentBank === "-") {
      setPaymentFormValue("bankEntity", "(SELECCIONE)", { shouldDirty: false });
    }
  }, [
    automaticBank,
    getPaymentFormValues,
    isReadOnly,
    requiresBankSelection,
    setPaymentFormValue,
  ]);

  useEffect(() => {
    if (!clients.length) {
      fetchClients();
    }
  }, [clients.length, fetchClients]);

  useEffect(() => {
    if (
      isReadOnly ||
      docTypeCode === "01" ||
      clienteId ||
      paymentFormMethods.getFieldState("clienteId").isDirty ||
      normalizeText(getPaymentFormValues("customerName"))
    )
      return;
    const general = clients.find(
      (client) =>
        isGeneralClient(client) && /^0{8}$/.test(normalizeText(client.dni)),
    );
    if (!general) return;
    setPaymentFormValue("clienteId", general.id, { shouldDirty: false });
    setPaymentFormValue("customerName", general.nombreRazon, {
      shouldDirty: false,
    });
    setPaymentFormValue("customerId", general.dni, { shouldDirty: false });
    setPaymentFormValue("deliveryAddress", general.direccionDespacho ?? "", {
      shouldDirty: false,
    });
  }, [
    clients,
    clienteId,
    docTypeCode,
    isReadOnly,
    paymentFormMethods,
    getPaymentFormValues,
    setPaymentFormValue,
  ]);

  useEffect(() => {
    if (isReadOnly || docTypeCode !== "01") return;
    const selected = clients.find((client) => client.id === Number(clienteId));
    if (!selected || /^\d{11}$/.test(normalizeText(selected.ruc))) return;
    setPaymentFormValue("clienteId", null, { shouldDirty: true });
    setPaymentFormValue("customerName", "", { shouldDirty: true });
    setPaymentFormValue("customerId", "", { shouldDirty: true });
    setPaymentFormValue("deliveryAddress", "", { shouldDirty: true });
  }, [clients, clienteId, docTypeCode, isReadOnly, setPaymentFormValue]);

  useEffect(() => {
    if (!isReadOnly) return;
    const client = clients.find((item) => item.id === Number(clienteId));
    if (!client) return;
    setPaymentFormValue("customerName", client.nombreRazon ?? "");
    setPaymentFormValue(
      "customerId",
      docTypeCode === "01" ? (client.ruc ?? "") : (client.dni ?? ""),
    );
  }, [clients, clienteId, docTypeCode, isReadOnly, setPaymentFormValue]);

  useEffect(() => {
    if (!isReadOnly) return;
    let active = true;
    const id = toPositiveInt(viewNoteId, 0);
    setViewItems([]);
    setViewTotal(0);
    setViewError("");
    setViewReceipt(null);
    setViewTab("detail");
    setShowCatalog(false);
    paymentFormMethods.reset();
    if (!id) {
      setViewError("La venta solicitada no es válida.");
      return;
    }
    setLoadingView(true);
    void (async () => {
      try {
        const [header, detail] = await Promise.all([
          apiRequest<unknown>({
            url: buildApiUrl(`/Nota/${id}`),
            method: "GET",
          }),
          loadSavedSaleDetails(id),
        ]);
        if (!active) return;
        if (
          !isRecord(header) ||
          "isAxiosError" in header ||
          !Array.isArray(detail)
        ) {
          throw new Error("No se pudieron cargar los datos de la venta.");
        }
        const doc = normalizeText(header.notaDocu).toUpperCase();
        const type = doc.includes("FACTURA")
          ? "01"
          : doc.includes("PROFORMA")
            ? "101"
            : "03";
        const mapped = mapSavedSaleItems(header, detail);
        setViewItems(mapped);
        setViewReceipt(header);
        setViewTotal(Number(header.notaPagar ?? header.notaTotal ?? 0) || 0);
        paymentFormMethods.reset({
          docTypeCode: type,
          paymentMethod: normalizeText(
            header.notaFormaPago,
            "EFECTIVO",
          ) as PosPaymentFormValues["paymentMethod"],
          clienteId: toPositiveInt(header.clienteId, 0) || null,
          customerName: normalizeText(header.clienteNombre),
          customerId: normalizeText(
            type === "01" ? header.clienteRuc : header.clienteDni,
          ),
          bankEntity: normalizeText(header.entidadBancaria, "-"),
          nroOperacion: normalizeText(header.nroOperacion),
          issueDate: dateForInput(normalizeText(header.notaFecha)),
          correlativeDisplay: [header.notaSerie, header.notaNumero]
            .map((value) => normalizeText(value))
            .filter(Boolean)
            .join("-"),
          paymentDeposit: normalizeText(header.deposito, ""),
          paymentCash: normalizeText(header.efectivo, ""),
          otherDocument: normalizeText(
            type === "01" ? header.clienteDni : header.clienteRuc,
          ),
          customerPhone: normalizeText(header.notaTelefono),
          deliveryAddress: normalizeText(header.notaDireccion),
          movementCost: normalizeText(header.notaMovilidad),
        }, { keepDefaultValues: true });
      } catch (error) {
        if (active)
          setViewError("No se pudo cargar la venta. Intenta nuevamente.");
        console.error("Error al consultar venta", error);
      } finally {
        if (active) setLoadingView(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [isReadOnly, viewNoteId, paymentFormMethods.reset]);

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

  const clientSearchIndex = useMemo(
    () => indexSaleClients(uniqueClients),
    [uniqueClients],
  );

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

  const handleCustomerOptionSelected = (option: CustomerOption | null) => {
    if (!option) {
      setPaymentFormValue("customerName", "", { shouldDirty: true });
      setPaymentFormValue("customerId", "", { shouldDirty: true });
      setPaymentFormValue("deliveryAddress", "", { shouldDirty: true });
      setPaymentFormValue("clienteId", null, { shouldDirty: true });
      return;
    }

    const foundClient = clients.find((client) => client.id === option.id);
    if (foundClient) {
      const hasRuc = /^\d{11}$/.test(normalizeText(foundClient.ruc));
      if (hasRuc)
        setPaymentFormValue("docTypeCode", "01", { shouldDirty: true });
      setPaymentFormValue("customerName", foundClient.nombreRazon, {
        shouldDirty: true,
      });
      setPaymentFormValue(
        "customerId",
        hasRuc || docTypeCode === "01" ? foundClient.ruc : foundClient.dni,
        { shouldDirty: true },
      );
      setPaymentFormValue(
        "deliveryAddress",
        foundClient.direccionDespacho ?? "",
        { shouldDirty: true },
      );
      setPaymentFormValue("clienteId", foundClient.id, { shouldDirty: true });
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
      setPaymentFormValue("deliveryAddress", "", { shouldDirty: true });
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

  const fetchMesasReadyToCharge = useCallback(async (silent = false) => {
    const requestId = ++mesaRequestsRef.current;
    if (!silent) setLoadingMesasReadyToCharge(true);
    try {
      const rowsByOrderId = new Map<number, MesaReadyToCharge>();
      let page = 1;
      while (true) {
        const response = await apiRequest<unknown>({
          url: buildApiUrl(
            `/Mesa/pedidos?estados=${encodeURIComponent(POS_TABLE_ORDER_STATES)}&page=${page}&pageSize=100`,
          ),
          method: "GET",
          fallback: null,
        });
        if (requestId !== mesaRequestsRef.current) return;
        if (!Array.isArray(response))
          throw new Error("Consulta de mesas fallida");
        const rawRows = parseMesasReadyPayload(response);
        const rows = rawRows
          .map(mapMesaReadyToCharge)
          .filter((row): row is MesaReadyToCharge => Boolean(row));
        for (const row of rows) {
          rowsByOrderId.set(row.idOrden, row);
        }
        if (rawRows.length < 100) break;
        page += 1;
      }

      const rows = Array.from(rowsByOrderId.values()).sort((a, b) => {
        const mesaComparison = a.nroMesa.localeCompare(b.nroMesa, "es", {
          numeric: true,
          sensitivity: "base",
        });
        if (mesaComparison !== 0) return mesaComparison;
        return a.idOrden - b.idOrden;
      });

      if (requestId === mesaRequestsRef.current) {
        const selectedId = selectedMesaOrderIdRef.current;
        const previous = selectedMesaRef.current;
        const current = rows.find((row) => String(row.idOrden) === selectedId);
        if (
          selectedId &&
          (!current ||
            (previous &&
              String(previous.idOrden) === selectedId &&
              (previous.idMesa !== current.idMesa ||
                previous.estadoOrden !== current.estadoOrden ||
                previous.total !== current.total)))
        ) {
          setMesaNeedsRefresh(true);
        }
        setMesasReadyToCharge(rows);
      }
    } catch (error) {
      if (requestId !== mesaRequestsRef.current) return;
      console.error("Error al listar mesas listas para cobrar", error);
      if (!silent) {
        toast.error("No se pudo cargar la lista de mesas para cobrar.");
      }
    } finally {
      if (requestId === mesaRequestsRef.current)
        setLoadingMesasReadyToCharge(false);
    }
  }, []);

  useEffect(() => {
    if (isReadOnly) return;
    void fetchProductCatalog();
    void fetchMesasReadyToCharge(false);
    return () => {
      mesaRequestsRef.current += 1;
    };
  }, [fetchMesasReadyToCharge, fetchProductCatalog, isReadOnly]);

  const invalidateMesaSelection = (change: MesasEvent) => {
    const ids = Array.isArray(change.mesas)
      ? change.mesas.filter((id) => Number.isInteger(id) && id > 0)
      : [];
    const selected = selectedMesaRef.current;
    const selectedId = selectedMesaOrderIdRef.current;
    const affectsSelected =
      Boolean(selectedId) &&
      (!ids.length ||
        !selected ||
        String(selected.idOrden) !== selectedId ||
        ids.includes(selected.idMesa));
    const affectsOpening =
      openingMesaIdRef.current !== null &&
      (!ids.length || ids.includes(openingMesaIdRef.current));
    if (affectsSelected || affectsOpening) mesaChangeVersionRef.current += 1;
    if (affectsSelected) setMesaNeedsRefresh(true);
    if (mesaRefreshTimerRef.current) clearTimeout(mesaRefreshTimerRef.current);
    mesaRefreshTimerRef.current = setTimeout(
      () => void fetchMesasReadyToCharge(true),
      250,
    );
  };
  const realtimeConnected = useMesasRealtime({
    enabled: !isReadOnly,
    onChange: invalidateMesaSelection,
    onSync: () => invalidateMesaSelection({}),
    onDisconnect: () => {
      mesaChangeVersionRef.current += 1;
      if (selectedMesaOrderIdRef.current) setMesaNeedsRefresh(true);
    },
  });
  useEffect(
    () => () => {
      if (mesaRefreshTimerRef.current)
        clearTimeout(mesaRefreshTimerRef.current);
    },
    [],
  );
  useEffect(() => {
    if (isReadOnly || realtimeConnected) return;
    const intervalId = window.setInterval(
      () => void fetchMesasReadyToCharge(true),
      30000,
    );
    return () => window.clearInterval(intervalId);
  }, [fetchMesasReadyToCharge, isReadOnly, realtimeConnected]);

  useEffect(() => {
    if (isReadOnly) return;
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
      paymentFormMethods.reset(newPaymentFormValues());
      void resetDraftForNewSale();
      return;
    }
    if (preserveCart) return;

    clearEditingNota();
    setSelectedMesaOrderId("");
  }, [
    clearCart,
    clearEditingNota,
    isReadOnly,
    location.state,
    paymentFormMethods.reset,
    resetDraftForNewSale,
  ]);

  useEffect(() => {
    if (isReadOnly) return;
    const currentEditingOrderId = toPositiveInt(editingNotaId, 0);
    if (currentEditingOrderId <= 0) return;
    const nextValue = String(currentEditingOrderId);
    setSelectedMesaOrderId((current) =>
      current === nextValue ? current : nextValue,
    );
  }, [editingNotaId, isReadOnly]);

  const openMesaForPayment = async (mesa: MesaReadyToCharge) => {
    if (openingMesaIdRef.current !== null) return;
    openingMesaIdRef.current = mesa.idMesa;
    const changeVersion = mesaChangeVersionRef.current;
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
      if (
        !selection ||
        String(selection.tieneOrdenActiva).toLowerCase() !== "true"
      ) {
        toast.error(
          "La mesa ya no tiene un pedido activo. Actualiza el listado.",
        );
        void fetchMesasReadyToCharge(true);
        return;
      }
      const cabecera = isRecord(selection?.cabecera)
        ? (selection?.cabecera as MesaSelectionCabeceraApi)
        : null;
      const resolvedOrderId = toPositiveInt(
        cabecera?.idOrden ?? selection?.codigoPedidoOrden ?? mesa.idOrden,
        mesa.idOrden,
      );
      if (resolvedOrderId !== mesa.idOrden) {
        toast.error("El pedido de la mesa cambió. Selecciónala nuevamente.");
        void fetchMesasReadyToCharge(true);
        return;
      }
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
        .map((item) => {
          const product = catalogProducts.find(
            (candidate) =>
              candidate.id === item.productId &&
              normalizeText(candidate.unidadMedida).toLowerCase() ===
                normalizeText(item.unidadMedida).toLowerCase(),
          );
          return {
            ...item,
            precioMinimo: product
              ? Math.max(0, toDecimal(product.preCosto))
              : undefined,
          };
        })
        .filter((item) => Number(item.cantidad ?? 0) > 0);

      if (!mappedItems.length) {
        toast.error("La mesa no tiene pedidos para cobrar.");
        return;
      }

      if (changeVersion !== mesaChangeVersionRef.current) {
        toast.error(
          "La mesa cambió mientras se cargaba. Selecciónala nuevamente.",
        );
        return;
      }

      clearCart();
      clearEditingNota();
      setStoreItems(mappedItems);
      setServerItemsInStore(mappedItems);
      setEditingNotaInStore(resolvedOrderId);
      setEditingModeInStore(true);
      setSelectedMesaOrderId(String(resolvedOrderId));
      selectedMesaRef.current = mesa;
      selectedMesaOrderIdRef.current = String(resolvedOrderId);
      setMesaNeedsRefresh(false);
      setProductSearch("");
      setShowCatalog(false);
    } catch (error) {
      console.error("Error al obtener detalle de mesa para cobro", error);
      toast.error("No se pudo cargar el pedido de la mesa.");
    } finally {
      openingMesaIdRef.current = null;
      setLoadingMesaOrder(false);
    }
  };

  const handleMesaOrderSelect = (orderIdValue: string) => {
    if (loadingMesaOrder) return;
    const resolvedOrderId = toPositiveInt(orderIdValue, 0);
    if (!resolvedOrderId) {
      setSelectedMesaOrderId("");
      selectedMesaRef.current = null;
      selectedMesaOrderIdRef.current = "";
      setMesaNeedsRefresh(false);
      setProductSearch("");
      setShowCatalog(true);
      clearCart();
      clearEditingNota();
      setEditingNotaInStore(null);
      setEditingModeInStore(false);
      setServerItemsInStore([]);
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

    if (
      ![
        "EFECTIVO",
        "DEPOSITO",
        "TARJETA",
        "YAPE",
        "TRANSFERENCIA",
        "YAPE/DEPOSITO",
        "EFECTIVO/DEPOSITO",
        "TARJETA/EFECTIVO",
        "YAPE/EFECTIVO",
        "TARJETA/DEPOSITO",
      ].includes(normalizeText(paymentDraft.paymentMethod).toUpperCase())
    ) {
      toast.error("Selecciona una forma de pago.");
      return false;
    }
    if (
      isMixedCashPayment &&
      (!(Number(paymentDeposit) > 0) || Number(paymentDeposit) >= totalAPagar)
    ) {
      toast.error("Efectivo y depósito deben ser mayores que cero.");
      return false;
    }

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
      if (["-", "(SELECCIONE)"].includes(bankEntity)) {
        toast.error("Selecciona entidad bancaria.");
        return false;
      }
    }

    return true;
  };

  const showCart = () => {
    setProductSearch("");
    setShowCatalog(false);
    productSearchRef.current?.focus({ preventScroll: true });
  };

  const handleProductsKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (isReadOnly) return;
    if (
      event.key !== "Escape" ||
      event.defaultPrevented ||
      event.nativeEvent.isComposing
    )
      return;
    if ((event.target as HTMLElement).closest("select")) return;
    event.preventDefault();
    event.stopPropagation();
    showCart();
  };

  const handleProductSearchKeyDown = (
    event: KeyboardEvent<HTMLInputElement>,
  ) => {
    if (event.key !== "Enter" && event.key !== "ArrowDown") return;
    const group = showCatalog ? "pos-catalog-quantity" : "pos-cart-quantity";
    const firstInput = Array.from(
      productsPanelRef.current?.querySelectorAll<HTMLInputElement>(
        `[data-nav-group="${group}"]`,
      ) ?? [],
    ).find((input) => !input.disabled && input.getClientRects().length > 0);
    if (!firstInput) return;
    event.preventDefault();
    firstInput.focus();
  };

  const confirmSale = async () => {
    if (docTypeCode !== "101" && tasaIgv === null) {
      toast.error("No se pudo cargar la tasa IGV de la compañía.");
      return;
    }
    if (savingSaleRef.current || loadingMesaOrder || saleOutcomeUnknown) return;
    if (selectedMesaOrderId && mesaNeedsRefresh) {
      toast.error("La mesa cambió. Actualiza el pedido antes de cobrar.");
      return;
    }
    const issueDate = getPaymentFormValues("issueDate");
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(issueDate) ||
      Number.isNaN(Date.parse(`${issueDate}T00:00:00`))
    ) {
      toast.error("Selecciona una fecha de emisión válida.");
      return;
    }
    if (!items.length) {
      toast.error("Agrega productos al carrito.");
      return;
    }
    if (
      items.some(
        (item) =>
          !Number.isFinite(Number(item.cantidad)) || Number(item.cantidad) <= 0,
      )
    ) {
      toast.error("Hay productos con cantidad inválida.");
      return;
    }
    if (
      items.some(
        (item) =>
          !Number.isFinite(Number(item.precio)) ||
          Number(item.precio) <= 0 ||
          Number(item.precio) < Number(item.precioMinimo ?? 0),
      )
    ) {
      toast.error("Revisa el precio de los productos.");
      return;
    }
    if (!validatePaymentDraft()) {
      paymentPanelRef.current?.focus();
      paymentPanelRef.current?.scrollIntoView({ block: "nearest" });
      return;
    }
    if (movementCost.trim() && (!Number.isFinite(Number(movementCost)) || Number(movementCost) < 0)) {
      toast.error("Ingresa un monto de movilidad válido.");
      return;
    }
    const usuarioId = toPositiveInt(user?.id, 0);
    if (!usuarioId) {
      toast.error(
        "No se encontró el usuario de caja. Inicia sesión nuevamente.",
      );
      return;
    }

    const documentConfig = {
      "03": { docu: "BOLETA", serie: "BA01" },
      "01": { docu: "FACTURA", serie: "FA01" },
      "101": { docu: "PROFORMA V", serie: "0001" },
    }[paymentDraft.docTypeCode];
    const monetary =
      paymentDraft.docTypeCode === "101"
        ? {
            subtotalWithoutIgv: fiscalSummary.gravada,
            totalWithIgv: fiscalSummary.documentTotal,
            igv: 0,
            lines: items.map((item) => ({
              quantity: Number(item.cantidad),
              unitCode: normalizeSunatUnitCode(item.unidadMedida ?? "UND"),
              unitPriceWithoutIgv: roundCurrency(Number(item.precio)),
              importeWithoutIgv: roundCurrency(
                Number(item.cantidad) * roundCurrency(Number(item.precio)),
              ),
            })),
          }
        : buildSaleMonetarySummary({
            lines: items.map((item) => ({
              quantity: Number(item.cantidad),
              unitPrice: Number(item.precio),
              unitMeasure: item.unidadMedida ?? "UND",
            })),
            porcentajeIgv: tasaIgv ?? 18,
            pricesIncludeIgv: true,
            targetTotalWithIgv: roundCurrency(totals.total),
          });
    const detalles = items.map((item, index) => {
      const line = monetary.lines[index];
      return {
        detalleId: Number(item.detalleId ?? 0),
        idProducto: item.productId,
        detalleCantidad: Number(line.quantity.toFixed(4)),
        detalleUm: line.unitCode,
        detalleDescripcion: item.nombre,
        detalleCosto: Number(line.unitPriceWithoutIgv.toFixed(6)),
        detallePrecio: Number(line.unitPriceWithoutIgv.toFixed(6)),
        detalleImporte: Number(line.importeWithoutIgv.toFixed(2)),
        detalleEstado: "PENDIENTE",
        cantidadSaldo: 0,
        valorUM: Number(item.valorUM) > 0 ? Number(item.valorUM) : 1,
      };
    });
    if (paymentDraft.docTypeCode !== "101") {
      const validation = validateSaleMonetarySummary({
        subtotalWithoutIgv: monetary.subtotalWithoutIgv,
        totalWithIgv: monetary.totalWithIgv,
        igv: monetary.igv,
        lines: detalles.map((line) => ({
          quantity: line.detalleCantidad,
          unitPriceWithoutIgv: line.detallePrecio,
          importeWithoutIgv: line.detalleImporte,
        })),
      });
      if (!validation.ok) {
        toast.error(`Documento inconsistente: ${validation.errors[0]}`);
        return;
      }
    }

    const now = new Date();
    const orderId = toPositiveInt(selectedMesaOrderId, 0);
    const nota = {
      notaId: 0,
      notaDocu: documentConfig.docu,
      clienteId: Number(paymentDraft.clienteId) || 1,
      notaFecha: `${issueDate}T00:00:00`,
      notaUsuario: user?.displayName || user?.username || "USUARIO",
      notaFormaPago: paymentDraft.paymentMethod,
      notaCondicion: "ALCONTADO",
      notaDireccion: normalizeText(getPaymentFormValues("deliveryAddress")),
      notaTelefono: normalizeText(getPaymentFormValues("customerPhone")),
      notaDias: 1,
      notaFechaPago: now.toISOString(),
      notaSubtotal: subtotalConMovilidad,
      notaMovilidad: mobility,
      notaDescuento: 0,
      notaTotal: totalDocumento,
      notaAcuenta: 0,
      notaSaldo: totalDocumento,
      notaAdicional: adicionalTarjeta,
      notaTarjeta: paymentDraft.paymentMethod === "TARJETA" ? totalAPagar : 0,
      notaPagar: totalAPagar,
      notaEstado: "CANCELADO",
      companiaId: toPositiveInt(user?.companyId, 1),
      notaEntrega: "INMEDIATA",
      notaConcepto: "MERCADERIA",
      notaSerie: documentConfig.serie,
      notaNumero: "00000001",
      notaGanancia: 0,
      icbper: 0,
      entidadBancaria: paymentDraft.bankEntity || "-",
      nroOperacion: requiresBankSelection ? paymentDraft.nroOperacion : "",
      efectivo: Number(paymentCash) || 0,
      deposito: Number(paymentDeposit) || 0,
    };

    savingSaleRef.current = true;
    setSavingSale(true);
    try {
      const selectedClient = clients.find(
        (client) => client.id === nota.clienteId,
      );
      if (!selectedClient && nota.notaTelefono) {
        toast.error("No se encontró el cliente para guardar su teléfono.");
        return;
      }
      if (
        selectedClient &&
        !isGeneralClient(selectedClient) &&
        nota.notaTelefono !== (selectedClient.telefonoMovil ?? "")
      ) {
        const result = await updateClient(selectedClient.id, {
          ...selectedClient,
          telefonoMovil: nota.notaTelefono,
        });
        if (!result.ok) {
          toast.error(
            result.error || "No se pudo guardar el teléfono del cliente.",
          );
          return;
        }
      }
      const response = await apiRequest<unknown>({
        url: buildApiUrl(orderId ? "/Nota/guardar" : "/Nota/crearOrden"),
        method: "POST",
        data: {
          usuarioId,
          idOrden: orderId,
          nota,
          detalles,
          porcentajeIgv: tasaIgv,
        },
      });
      if (
        response &&
        typeof response === "object" &&
        "isAxiosError" in response
      ) {
        const error = response as {
          response?: {
            status?: number;
            data?:
              | { mensaje?: string; detalle?: string; message?: string }
              | string;
          };
        };
        const data = error.response?.data;
        const message =
          typeof data === "string"
            ? data
            : data?.detalle || data?.mensaje || data?.message;
        if (!error.response?.status || error.response.status >= 500) {
          setSaleOutcomeUnknown(true);
          toast.error(
            "No se pudo confirmar el resultado. Revisa Nota Pedido antes de recargar y reintentar.",
          );
          return;
        }
        toast.error(
          message ||
            "No se pudo confirmar la venta. Verifica su estado antes de reintentar.",
        );
        return;
      }
      const record =
        response && typeof response === "object"
          ? (response as Record<string, unknown>)
          : null;
      const result = record?.resultado ?? record?.Resultado ?? response;
      const resultText = String(result ?? "").trim();
      if (result === false || /^(false|error|0)$/i.test(resultText)) {
        toast.error(
          "No se pudo registrar la venta. Verifica que tengas una caja activa.",
        );
        return;
      }
      const match = resultText.match(/^(\d+)(?:¬|$)/);
      const saleId = Number(
        record?.notaId ?? record?.idNota ?? match?.[1] ?? 0,
      );
      if (!Number.isSafeInteger(saleId) || saleId <= 0) {
        setSaleOutcomeUnknown(true);
        toast.error(
          "La respuesta no confirma el registro. Revisa Nota Pedido antes de reintentar.",
        );
        return;
      }

      try {
        await markDraftAsConfirmed({
          noteId: saleId,
          paymentMethod: paymentDraft.paymentMethod,
          customerName: paymentDraft.customerName,
          total: totalAPagar,
        });
        await resetDraftForNewSale();
      } catch (error) {
        console.error("No se pudo limpiar el borrador de la venta", error);
      }
      clearCart();
      clearEditingNota();
      setEditingNotaInStore(null);
      setEditingModeInStore(false);
      setServerItemsInStore([]);
      setSelectedMesaOrderId("");
      setProductSearch("");
      paymentFormMethods.reset(newPaymentFormValues());
      setShowCatalog(true);
      void fetchMesasReadyToCharge(true);
      const emission =
        record?.emision && typeof record.emision === "object"
          ? (record.emision as Record<string, unknown>)
          : null;
      const accepted = ["true", "1", "si", "verdadero", "yes", "ok"].includes(
        String(emission?.aceptado ?? "")
          .trim()
          .toLowerCase(),
      );
      const registration =
        emission?.registro_bd && typeof emission.registro_bd === "object"
          ? (emission.registro_bd as Record<string, unknown>)
          : null;
      const files =
        emission?.archivos && typeof emission.archivos === "object"
          ? (emission.archivos as Record<string, unknown>)
          : null;
      if (paymentDraft.docTypeCode === "03") {
        toast.success(
          "Venta registrada. La boleta quedó pendiente para el resumen.",
        );
      } else if (paymentDraft.docTypeCode === "01" && !accepted) {
        const message =
          typeof emission?.mensaje === "string"
            ? emission.mensaje
            : "No se confirmó el envío automático. Revisa su estado antes de reintentar.";
        toast.warning(`Venta registrada. ${message}`);
        navigate(`/sales/order_notes/${saleId}/view`);
      } else if (paymentDraft.docTypeCode === "01") {
        if (registration?.ok !== true) {
          toast.warning(
            "SUNAT aceptó la factura, pero falta confirmar su registro. No la vuelvas a enviar.",
          );
          navigate(`/sales/order_notes/${saleId}/view`);
        } else {
          toast.success("Venta registrada y factura aceptada por SUNAT.");
          if (files?.ok === false)
            toast.warning(
              "Factura aceptada, pero sus archivos están pendientes de guardar.",
            );
        }
      } else {
        toast.success("Venta registrada correctamente.");
      }
      if (
        paymentDraft.docTypeCode !== "01" ||
        (accepted && registration?.ok === true)
      ) {
        void printSavedSale(saleId, user, tasaIgv)
          .then(() =>
            toast.success("Comprobante enviado a la impresora por el agente."),
          )
          .catch((error: unknown) => {
            const message =
              error instanceof Error
                ? error.message
                : "No se pudo enviar el comprobante a imprimir.";
            toast.warning(
              `Venta ${saleId} guardada. ${message} Revisa la impresora antes de reintentar desde Nota pedidos.`,
            );
          });
      }
    } catch (error) {
      console.error("Error al confirmar venta", error);
      setSaleOutcomeUnknown(true);
      toast.error(
        "No se pudo confirmar el resultado. Revisa Nota Pedido antes de reintentar.",
      );
    } finally {
      savingSaleRef.current = false;
      setSavingSale(false);
    }
  };

  const handleSendInvoice = async () => {
    if (!viewNoteId || sendingInvoice || invoiceOutcomeUnknown) return;
    setSendingInvoice(true);
    try {
      const response = await apiRequest<unknown>({
        url: buildApiUrl(`/Nota/${viewNoteId}/factura/enviar`),
        method: "POST",
      });
      if (!isRecord(response) || "isAxiosError" in response) {
        const error =
          isRecord(response) && isRecord(response.response)
            ? response.response
            : null;
        const data = error && isRecord(error.data) ? error.data : null;
        const status = Number(error?.status || 0);
        if (!status || status >= 500) {
          setInvoiceOutcomeUnknown(true);
          toast.warning(
            "No se pudo confirmar el resultado. Consulta el estado antes de volver a enviar.",
          );
        } else
          toast.error(
            normalizeText(data?.mensaje, "No se pudo enviar la factura."),
          );
        return;
      }
      if (response.aceptado === true) {
        setViewReceipt((old) =>
          old ? { ...old, estadoSunat: "ENVIADO" } : old,
        );
        if (isRecord(response.registro_bd) && response.registro_bd.ok === false)
          toast.warning(
            "SUNAT aceptó la factura, pero falta confirmar su registro. No la vuelvas a enviar.",
          );
        else toast.success("Factura aceptada por SUNAT.");
        if (isRecord(response.archivos) && response.archivos.ok === false)
          toast.warning(
            normalizeText(
              response.archivos.mensaje,
              "No se pudieron guardar todos los archivos; no vuelvas a enviar la factura.",
            ),
          );
      } else {
        if (!normalizeText(response.cod_sunat)) setInvoiceOutcomeUnknown(true);
        toast.warning(
          normalizeText(
            response.msj_sunat || response.mensaje,
            "No se confirmó la aceptación. Revisa el estado antes de reintentar.",
          ),
        );
      }
    } catch {
      setInvoiceOutcomeUnknown(true);
      toast.warning(
        "No se pudo confirmar el resultado. Consulta el estado antes de volver a enviar.",
      );
    } finally {
      setSendingInvoice(false);
    }
  };

  const selectClient = (client: Client) => {
    const hasRuc = /^\d{11}$/.test(normalizeText(client.ruc));
    const selectedType = hasRuc ? "01" : docTypeCode;
    if (hasRuc) setPaymentFormValue("docTypeCode", "01", { shouldDirty: true });
    setPaymentFormValue("customerName", client.nombreRazon ?? "", {
      shouldDirty: true,
    });
    setPaymentFormValue(
      "customerId",
      selectedType === "01" ? (client.ruc ?? "") : (client.dni ?? ""),
      { shouldDirty: true },
    );
    setPaymentFormValue(
      "otherDocument",
      selectedType === "01" ? (client.dni ?? "") : (client.ruc ?? ""),
      { shouldDirty: true },
    );
    setPaymentFormValue("customerPhone", client.telefonoMovil ?? "", {
      shouldDirty: true,
    });
    setPaymentFormValue("deliveryAddress", client.direccionDespacho ?? "", {
      shouldDirty: true,
    });
    setPaymentFormValue("clienteId", client.id, { shouldDirty: true });
  };

  const handleOpenCreateClientModal = () => {
    openDialog({
      title: "",
      maxWidth: "lg",
      fullWidth: true,
      hideCancelButton: true,
      content: (
        <CustomerDialogContent
          onSelectClient={(client) => {
            selectClient(client);
            closeDialog();
          }}
          onCreateClient={async (data) => {
            const result = await addClient(data);
            if (!result.ok || !result.client) {
              toast.error(result.error ?? "No se pudo crear el cliente.");
              return false;
            }
            selectClient(result.client);
            closeDialog();
            toast.success("Cliente creado correctamente.");
            return true;
          }}
          onUpdateClient={async (client, data) => {
            const result = await updateClient(client.id, data);
            if (!result.ok) {
              toast.error(result.error ?? "No se pudo actualizar el cliente.");
              return false;
            }
            const updated = useClientsStore
              .getState()
              .clients.find((item) => item.id === client.id);
            if (updated) selectClient(updated);
            closeDialog();
            toast.success("Cliente actualizado correctamente.");
            return true;
          }}
          onDeleteClient={async (client) => {
            const deleted = await deleteClient(client.id);
            if (!deleted) {
              toast.error(
                "No se pudo eliminar el cliente. Es posible que tenga ventas relacionadas.",
              );
              return false;
            }
            if (getPaymentFormValues("clienteId") === client.id) {
              setPaymentFormValue("clienteId", null);
              setPaymentFormValue("customerName", "");
              setPaymentFormValue("customerId", "");
              setPaymentFormValue("deliveryAddress", "");
            }
            toast.success("Cliente eliminado correctamente.");
            return true;
          }}
        />
      ),
    });
  };

  const ticketForViewedSale = useMemo<TicketDocumentProps | null>(() => {
    if (!isReadOnly || !viewReceipt || !viewNoteId) return null;
    return buildSavedSaleTicket(
      viewReceipt,
      viewItems,
      toPositiveInt(viewNoteId),
      user,
      tasaIgv,
    );
  }, [isReadOnly, user, viewItems, viewNoteId, viewReceipt, tasaIgv]);

  const handleViewedPdfAction = async (action: "print" | "download") => {
    if (!ticketForViewedSale || generatingViewedPdf) return;
    setGeneratingViewedPdf(true);
    try {
      const { generateSaleNotePdf } =
        await import("@/app/pos/pages/generateSaleNotePdf");
      const blob = await generateSaleNotePdf(ticketForViewedSale);
      if (action === "download") {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `${String(ticketForViewedSale.documentNumber || `nota-${viewNoteId}`).replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      } else {
        await printWithAgent(blob, "comprobante");
        toast.success("Comprobante enviado a la impresora por el agente.");
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo procesar el PDF de la venta.",
      );
    } finally {
      setGeneratingViewedPdf(false);
    }
  };

  const handleRemoveCartItem = (key: number) => {
    if (isTableOrderCartLocked) {
      toast.error("El pedido de mesa no se puede eliminar desde cobro.");
      return;
    }
    removeItem(key);
  };

  const handleNewSale = async () => {
    if (savingSaleRef.current || loadingMesaOrder || saleOutcomeUnknown) return;
    clearCart();
    clearEditingNota();
    setSelectedMesaOrderId("");
    setProductSearch("");
    paymentFormMethods.reset(newPaymentFormValues());
    setShowCatalog(true);
    productSearchRef.current?.focus();
    try {
      await resetDraftForNewSale();
    } catch (error) {
      console.error("No se pudo limpiar el borrador de la venta", error);
      toast.error("No se pudo limpiar el borrador guardado.");
    }
  };

  return (
    <div className="min-w-0 space-y-3">
      {isReadOnly && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BackArrowButton
              fallbackTo="/sales/order_notes"
              title="Volver a notas"
              ariaLabel="Volver a notas"
              className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            />
            <div
              role="tablist"
              aria-label="Vista de la nota"
              className="inline-flex rounded-lg border border-slate-200 bg-white p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewTab === "detail"}
                onClick={() => setViewTab("detail")}
                className={`rounded-md px-4 py-2 text-sm font-semibold ${viewTab === "detail" ? "bg-slate-800 text-white" : "text-slate-600 hover:bg-slate-50"}`}
              >
                Detalle
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewTab === "pdf"}
                onClick={() => setViewTab("pdf")}
                className={`rounded-md px-4 py-2 text-sm font-semibold ${viewTab === "pdf" ? "bg-slate-800 text-white" : "text-slate-600 hover:bg-slate-50"}`}
              >
                PDF
              </button>
            </div>
          </div>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            {normalizeText(viewReceipt?.notaDocu).toUpperCase() === "FACTURA" &&
              ["XML", "CDR"].map((tipo) => (
                <button
                  key={tipo}
                  type="button"
                  onClick={() =>
                    void downloadCpeFile(
                      `/Nota/${viewNoteId}/archivos/${tipo}`,
                      `${tipo}-${viewNoteId}.xml`,
                    ).catch(() =>
                      toast.error(`El ${tipo} todavía no está disponible.`),
                    )
                  }
                  className="inline-flex h-10 items-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 hover:bg-slate-50"
                >
                  {tipo}
                </button>
              ))}
            {normalizeText(viewReceipt?.notaDocu).toUpperCase() ===
              "FACTURA" && (
              <button
                type="button"
                className="inline-flex h-10 items-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800"
                onClick={() =>
                  void (async () => {
                    const result = await apiRequest<unknown>({
                      url: buildApiUrl(
                        `/Nota/${viewNoteId}/archivos/reintentar`,
                      ),
                      method: "POST",
                    });
                    if (isRecord(result) && result.ok === true)
                      toast.success(
                        Number(result.archivos)
                          ? "Archivos enviados a Cloudinary."
                          : "No hay archivos pendientes de subir.",
                      );
                    else
                      toast.error(
                        "No se pudieron subir los archivos pendientes.",
                      );
                  })()
                }
              >
                Reintentar archivos
              </button>
            )}
            {normalizeText(viewReceipt?.notaDocu).toUpperCase() ===
              "FACTURA" && (
              <button
                type="button"
                onClick={() => void handleSendInvoice()}
                disabled={
                  sendingInvoice ||
                  invoiceOutcomeUnknown ||
                  ["ENVIADO", "POR VERIFICAR"].includes(
                    normalizeText(viewReceipt?.estadoSunat).toUpperCase(),
                  )
                }
                title={
                  normalizeText(viewReceipt?.estadoSunat).toUpperCase() ===
                  "POR VERIFICAR"
                    ? "El resultado anterior no está confirmado; verifica antes de reenviar"
                    : undefined
                }
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-green-700 px-4 text-sm font-semibold text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {sendingInvoice
                  ? "Enviando…"
                  : normalizeText(viewReceipt?.estadoSunat).toUpperCase() ===
                      "POR VERIFICAR"
                    ? "Envío por verificar"
                    : "Enviar factura a SUNAT"}
              </button>
            )}
            <button
              type="button"
              disabled
              title="La anulación de esta vista aún no está disponible"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-3 text-sm font-medium text-red-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" />
              Anular
            </button>
            <button
              type="button"
              onClick={() => navigate("/sales/pos", { state: { resetCart: true } })}
              className="inline-flex h-10 items-center gap-2 rounded-md border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
            >
              <Plus className="h-4 w-4" />
              Nuevo
            </button>
            <button
              type="button"
              onClick={() => void handleViewedPdfAction("print")}
              disabled={
                !ticketForViewedSale ||
                generatingViewedPdf ||
                (normalizeText(viewReceipt?.notaDocu).toUpperCase() ===
                  "FACTURA" &&
                  normalizeText(viewReceipt?.estadoSunat).toUpperCase() !==
                    "ENVIADO")
              }
              title={
                normalizeText(viewReceipt?.notaDocu).toUpperCase() ===
                  "FACTURA" &&
                normalizeText(viewReceipt?.estadoSunat).toUpperCase() !==
                  "ENVIADO"
                  ? "Envía la factura a SUNAT antes de imprimir"
                  : undefined
              }
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Printer className="h-4 w-4" />
              Imprimir
            </button>
            <button
              type="button"
              onClick={() => void handleViewedPdfAction("download")}
              disabled={!ticketForViewedSale || generatingViewedPdf}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-blue-300 bg-blue-50 px-3 text-sm font-medium text-blue-800 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FileDown className="h-4 w-4" />
              Descargar
            </button>
          </div>
        </div>
      )}
      {loadingView && (
        <p role="status" className="text-sm text-slate-600">
          Cargando venta…
        </p>
      )}
      {viewError && (
        <p
          role="alert"
          className="rounded-md bg-red-50 p-3 text-sm text-red-700"
        >
          {viewError}
        </p>
      )}
      {isReadOnly &&
        viewTab === "pdf" &&
        !loadingView &&
        !viewError &&
        (ticketForViewedSale ? (
          <Suspense
            fallback={
              <p role="status" className="text-sm text-slate-600">
                Cargando visor PDF...
              </p>
            }
          >
            <SaleNotePdfPanel ticket={ticketForViewedSale} />
          </Suspense>
        ) : (
          <p
            role="alert"
            className="rounded-md bg-amber-50 p-3 text-sm text-amber-800"
          >
            No se puede generar la copia: verifica que la venta tenga productos,
            fecha y tipo de documento válidos, y pertenezca a la empresa de la
            sesión.
          </p>
        ))}
      {(!isReadOnly || viewTab === "detail") && (
        <fieldset
          disabled={savingSale || isReadOnly || loadingView}
          className="min-w-0 space-y-6"
        >
          <section className="space-y-4">
            {!isReadOnly && (
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                  onClick={() => void handleNewSale()}
                  disabled={
                    loadingMesaOrder || savingSale || saleOutcomeUnknown
                  }
                >
                  <RotateCcw className="h-4 w-4" />
                  Nuevo
                </button>
                <button
                  type="button"
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-green-700 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  onClick={() => void confirmSale()}
                  disabled={
                    !items.length ||
                    loadingMesaOrder ||
                    savingSale ||
                    saleOutcomeUnknown ||
                    (Boolean(selectedMesaOrderId) && mesaNeedsRefresh)
                  }
                >
                  <ShoppingCart className="h-4 w-4" />
                  {savingSale
                    ? "Guardando…"
                    : loadingMesaOrder
                      ? "Cargando pedido…"
                      : "Confirmar"}
                </button>
              </div>
            )}
            <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,32%)] 2xl:grid-cols-[minmax(0,1fr)_440px]">
              <div
                ref={productsPanelRef}
                onKeyDown={handleProductsKeyDown}
                className="min-w-0 space-y-3 rounded-lg border border-slate-200 bg-white px-4 py-3"
              >
                {!isReadOnly && (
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
                      onChange={(event) =>
                        handleMesaOrderSelect(event.target.value)
                      }
                      disabled={loadingMesasReadyToCharge || loadingMesaOrder}
                      className="h-11 min-w-0 max-w-full flex-1 rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-800 disabled:bg-slate-100 sm:flex-none"
                    >
                      <option value="">
                        {loadingMesasReadyToCharge
                          ? "Cargando mesas..."
                          : "Para llevar"}
                      </option>
                      {selectedMesaOrderId &&
                        !mesaSelectOptions.some(
                          (option) => option.value === selectedMesaOrderId,
                        ) && (
                          <option value={selectedMesaOrderId}>
                            Pedido seleccionado — actualizar
                          </option>
                        )}
                      {mesaSelectOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        if (showCatalog) {
                          showCart();
                        } else {
                          setShowCatalog(true);
                          productSearchRef.current?.focus({
                            preventScroll: true,
                          });
                        }
                      }}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {showCatalog ? (
                        <ShoppingCart className="h-4 w-4" />
                      ) : (
                        <PackageSearch className="h-4 w-4" />
                      )}
                      {showCatalog ? "Carrito" : "Productos"}
                    </button>
                  </div>
                )}
                {showCatalog ? (
                  <SaleProductCatalog
                    products={catalogProducts}
                    search={productSearch}
                    loading={loadingProducts}
                    disabled={isTableOrderCartLocked}
                  />
                ) : (
                  <section
                    aria-label="Detalle de la venta"
                    className="overflow-hidden rounded-lg border border-slate-200 bg-white"
                  >
                    <div className="max-h-[46vh] overflow-auto lg:h-[max(16rem,calc(100dvh-var(--app-shell-header-h)-14.5rem))] lg:max-h-none">
                      <table className="w-full min-w-[500px] border-collapse text-sm">
                        <thead className="sticky top-0 bg-white text-xs uppercase tracking-wide text-slate-400">
                          <tr>
                            <th className="border-b border-slate-100 px-4 py-2 text-left font-medium">
                              Descripción
                            </th>
                            <th className="border-b border-slate-100 px-4 py-2 text-right font-medium">
                              Cantidad
                            </th>
                            <th className="border-b border-slate-100 px-4 py-2 text-right font-medium">
                              Precio
                            </th>
                            <th className="border-b border-slate-100 px-4 py-2 text-right font-medium">
                              Importe
                            </th>
                            <th className="border-b border-slate-100 px-4 py-2" />
                          </tr>
                        </thead>
                        <tbody>
                          {items.length === 0 ? (
                            <tr>
                              <td
                                colSpan={5}
                                className="px-5 py-14 text-center text-sm text-slate-400"
                              >
                                Agrega productos para la venta.
                              </td>
                            </tr>
                          ) : (
                            items.map((item) => {
                              const key = getCartItemKey(item);
                              return (
                                <tr
                                  key={key}
                                  className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60"
                                >
                                  <td className="px-4 py-2 text-slate-600">
                                    {item.nombre}
                                  </td>
                                  <td className="px-4 py-2 text-right">
                                    <PosQuantityInput
                                      label={`Cantidad de ${item.nombre}`}
                                      quantity={item.cantidad}
                                      group="pos-cart-quantity"
                                      disabled={isTableOrderCartLocked}
                                      onQuantityChange={(value) =>
                                        updateQuantity(key, value)
                                      }
                                    />
                                  </td>
                                  <td className="px-4 py-2 text-right">
                                    <PosPriceInput
                                      item={item}
                                      disabled={
                                        isReadOnly ||
                                        loadingMesaOrder ||
                                        (Boolean(selectedMesaOrderId) &&
                                          item.precioMinimo === undefined)
                                      }
                                      onPriceChange={(price) =>
                                        updatePrice(key, price)
                                      }
                                    />
                                  </td>
                                  <td className="px-4 py-2 text-right font-semibold text-slate-800">
                                    {formatMoney(
                                      Number(item.precio ?? 0) *
                                        Number(item.cantidad ?? 0),
                                    )}
                                  </td>
                                  <td className="px-4 py-2 text-right">
                                    {!isReadOnly && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleRemoveCartItem(key)
                                        }
                                        disabled={isTableOrderCartLocked}
                                        aria-label={`Quitar ${item.nombre}`}
                                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-red-100 text-red-500 hover:bg-red-50 disabled:opacity-40"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                    <div className="flex justify-end border-t border-slate-100 bg-slate-50/60 px-4 py-2">
                      <div
                        aria-label="Resumen del pago"
                        className="grid w-full grid-cols-3 overflow-hidden rounded-lg border border-slate-200 bg-white sm:w-auto sm:min-w-[27rem]"
                      >
                        <div className="min-w-0 border-r border-slate-100 px-3 py-2 text-right sm:px-4">
                          <div className="text-xs font-semibold uppercase text-slate-500">
                            Efectivo
                          </div>
                          <div className="break-words text-lg font-semibold tabular-nums text-slate-700 sm:text-xl">
                            {formatMoney(Number(paymentCash) || 0)}
                          </div>
                        </div>
                        <div className="min-w-0 border-r border-slate-100 px-3 py-2 text-right sm:px-4">
                          <div className="text-xs font-semibold uppercase text-slate-500">
                            Depósito
                          </div>
                          <div className="break-words text-lg font-semibold tabular-nums text-slate-700 sm:text-xl">
                            {formatMoney(Number(paymentDeposit) || 0)}
                          </div>
                        </div>
                        <div className="min-w-0 px-3 py-2 text-right sm:px-4">
                          <div className="text-xs font-semibold uppercase text-slate-500">
                            Total
                          </div>
                          <div className="break-words text-lg font-semibold tabular-nums text-slate-900 sm:text-xl">
                            {formatMoney(totalAPagar)}
                          </div>
                        </div>
                      </div>
                    </div>
                  </section>
                )}
              </div>

              <aside
                ref={paymentPanelRef}
                tabIndex={-1}
                aria-label="Pago"
                className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white lg:sticky lg:top-4"
              >
                <div className="px-4 py-3">
                  <HookForm
                    methods={paymentFormMethods}
                    onSubmit={() => undefined}
                    preventSubmitOnEnter
                    className="space-y-2 [&_.MuiOutlinedInput-root]:h-10"
                  >
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Documento
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <HookFormSelect
                        name="docTypeCode"
                        label="Documento"
                        disabled={isReadOnly}
                        options={[
                          { value: "101", label: "PROFORMA V" },
                          { value: "03", label: "BOLETA" },
                          { value: "01", label: "FACTURA" },
                        ]}
                      />
                      <HookFormInput
                        name="correlativeDisplay"
                        label="Correlativo"
                        placeholder="Se asigna al confirmar"
                        disabled
                      />
                    </div>
                    <div className="h-px bg-slate-100" />
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Pago
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <HookFormSelect
                        name="paymentMethod"
                        label="Forma pago"
                        disabled={isReadOnly}
                        onChange={(event) => {
                          setPaymentFormValue("paymentDeposit", "");
                          if (event.target.value === "TARJETA" && paymentMethod !== "TARJETA") {
                            setPaymentFormValue("bankEntity", "(SELECCIONE)", { shouldDirty: true });
                          }
                        }}
                        options={[
                          { value: "(SELECCIONE)", label: "(SELECCIONE)" },
                          { value: "EFECTIVO", label: "EFECTIVO" },
                          { value: "DEPOSITO", label: "DEPOSITO" },
                          { value: "TARJETA", label: "TARJETA" },
                          { value: "YAPE", label: "YAPE" },
                          {
                            value: "EFECTIVO/DEPOSITO",
                            label: "EFECTIVO/DEPOSITO",
                          },
                          {
                            value: "TARJETA/EFECTIVO",
                            label: "TARJETA/EFECTIVO",
                          },
                          { value: "YAPE/EFECTIVO", label: "YAPE/EFECTIVO" },
                          { value: "YAPE/DEPOSITO", label: "YAPE/DEPOSITO" },
                          {
                            value: "TARJETA/DEPOSITO",
                            label: "TARJETA/DEPOSITO",
                          },
                          ...(![
                            "(SELECCIONE)",
                            "EFECTIVO",
                            "DEPOSITO",
                            "TARJETA",
                            "YAPE",
                            "EFECTIVO/DEPOSITO",
                            "TARJETA/EFECTIVO",
                            "YAPE/EFECTIVO",
                            "YAPE/DEPOSITO",
                            "TARJETA/DEPOSITO",
                          ].includes(paymentMethod)
                            ? [{ value: paymentMethod, label: paymentMethod }]
                            : []),
                        ]}
                      />
                      <HookFormInput
                        name="issueDate"
                        label="Fecha de emisión"
                        type="date"
                        disabled
                      />
                      <HookFormSelect
                        name="bankEntity"
                        label="Entidad"
                        disabled={
                          isReadOnly ||
                          !requiresBankSelection ||
                          Boolean(automaticBank)
                        }
                        options={[
                          { value: "-", label: "-" },
                          { value: "(SELECCIONE)", label: "(SELECCIONE)" },
                          { value: "BCP", label: "BCP" },
                          { value: "INTERBANK", label: "INTERBANK" },
                          { value: "SCOTIABANK", label: "SCOTIABANK" },
                          { value: "BBVA", label: "BBVA" },
                          ...(isReadOnly && bankEntity === "CONTINENTAL"
                            ? [{ value: "CONTINENTAL", label: "CONTINENTAL" }]
                            : []),
                        ]}
                      />
                      <HookFormInput
                        name="nroOperacion"
                        label="Nro Operación (opcional)"
                        placeholder="Número"
                        maxLength={120}
                        disabled={isReadOnly || !requiresBankSelection}
                      />
                      <HookFormInput
                        name="paymentDeposit"
                        label="Depósito"
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step="0.01"
                        disabled={isReadOnly || !isMixedCashPayment}
                      />
                      <HookFormInput
                        name="paymentCash"
                        label="Efectivo"
                        disabled
                      />
                    </div>
                    <div className="h-px bg-slate-100" />
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Cliente
                    </p>
                    <div className="grid grid-cols-2 items-end gap-2">
                      {docTypeCode !== "01" ? (
                        <HookFormInput name="customerId" label="DNI" disabled />
                      ) : (
                        <HookFormAutocomplete
                          name="customerId"
                          disabled={isReadOnly}
                          className="!mt-1"
                          label="RUC"
                          placeholder="RUC"
                          options={facturaRucOptions}
                          syncInputToValue
                          onOptionSelected={(option) =>
                            handleCustomerOptionSelected(
                              option as CustomerOption | null,
                            )
                          }
                          onInputBlur={({ inputValue }) => {
                            const ruc = normalizeText(inputValue);
                            if (!ruc) return;
                            const matches = clients.filter(
                              (client) => normalizeText(client.ruc) === ruc,
                            );
                            if (matches.length === 1)
                              handleCustomerOptionSelected({
                                value: ruc,
                                label: ruc,
                                id: matches[0].id,
                              });
                            else if (matches.length === 0) {
                              toast.error(
                                "El RUC no está registrado. Agrega o selecciona un cliente.",
                              );
                              setPaymentFormValue("customerId", "", {
                                shouldDirty: true,
                              });
                              setPaymentFormValue("clienteId", null, {
                                shouldDirty: true,
                              });
                              setPaymentFormValue("customerName", "", {
                                shouldDirty: true,
                              });
                              setPaymentFormValue("deliveryAddress", "", {
                                shouldDirty: true,
                              });
                            } else
                              toast.error(
                                "Hay más de un cliente con ese RUC. Selecciona el cliente por nombre.",
                              );
                          }}
                        />
                      )}
                      {!isReadOnly && (
                        <button
                          type="button"
                          className="flex h-10 w-full items-center justify-center gap-2 rounded-md border border-slate-200 px-3 text-sm font-medium text-slate-600 hover:bg-slate-50"
                          onClick={handleOpenCreateClientModal}
                        >
                          <UserPlus className="h-4 w-4" />
                          Agregar
                        </button>
                      )}
                    </div>
                    <HookFormAutocomplete
                      name="customerName"
                      disabled={isReadOnly}
                      className="!mt-1"
                      label="Cliente"
                      placeholder="Seleccionar cliente"
                      options={
                        docTypeCode === "01"
                          ? facturaClientOptions
                          : clientOptions
                      }
                      syncInputToValue
                      filterOptions={(_, state) =>
                        searchSaleClients(
                          clientSearchIndex,
                          docTypeCode === "01" ? "invoiceName" : "name",
                          state.inputValue,
                        ).map(({ client }) => ({
                          value: client.nombreRazon,
                          label: client.nombreRazon,
                          dni: client.dni,
                          ruc: client.ruc,
                          id: client.id,
                        }))
                      }
                      onInputBlur={ensureExistingCustomerByName}
                      onOptionSelected={(option) =>
                        handleCustomerOptionSelected(
                          option as CustomerOption | null,
                        )
                      }
                    />
                    <HookFormInput
                      name="customerPhone"
                      label="Teléfono"
                      type="tel"
                      disabled={
                        isReadOnly ||
                        !selectedClient ||
                        isGeneralClient(selectedClient)
                      }
                    />
                    <HookFormInput
                      name="deliveryAddress"
                      label="Dirección de despacho"
                      placeholder="Dirección para delivery"
                      disabled={isReadOnly}
                    />
                    {(!isReadOnly || savedTotals) && (
                      <div className="space-y-2 border-t border-slate-100 pt-3">
                        <HookFormInput
                          name="movementCost"
                          label="Movilidad (S/)"
                          type="number"
                          min={0}
                          step="0.01"
                          disabled={isReadOnly}
                        />
                        <div aria-label="Totales de la venta" className="space-y-1 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                          <div className="flex justify-between gap-3">
                            <span>Subtotal (sin IGV)</span>
                            <span>{displaySummaryAmount(isReadOnly ? savedTotals?.subtotal : subtotalConMovilidad)}</span>
                          </div>
                          {!isProforma && (
                            <div className="flex justify-between gap-3">
                              <span>{isReadOnly ? "IGV" : `IGV (${tasaIgv ?? "—"} %)`}</span>
                              <span>{displaySummaryAmount(isReadOnly ? savedTotals?.igv : paymentTotals.igv)}</span>
                            </div>
                          )}
                          <div className="flex justify-between gap-3">
                            <span>{isReadOnly ? "Movilidad" : "Movilidad incluida"}</span>
                            <span>{displaySummaryAmount(isReadOnly ? savedTotals?.mobility : mobility)}</span>
                          </div>
                          {(paymentMethod === "TARJETA" || (isReadOnly && (savedTotals?.additional ?? 0) > 0)) && (
                            <div className="flex justify-between gap-3">
                              <span>{isReadOnly ? "Adicional" : "Adicional tarjeta incluido (5 %)"}</span>
                              <span>{displaySummaryAmount(isReadOnly ? savedTotals?.additional : adicionalTarjeta)}</span>
                            </div>
                          )}
                          {isReadOnly && (savedTotals?.discount ?? 0) > 0 && <div className="flex justify-between gap-3"><span>Descuento</span><span>{displaySummaryAmount(savedTotals?.discount)}</span></div>}
                          {isReadOnly && (savedTotals?.icbper ?? 0) > 0 && <div className="flex justify-between gap-3"><span>ICBPER</span><span>{displaySummaryAmount(savedTotals?.icbper)}</span></div>}
                          <div className="flex justify-between gap-3 border-t border-slate-200 pt-2 font-bold text-slate-900">
                            <span>Total a pagar</span>
                            <span>{displaySummaryAmount(isReadOnly ? savedTotals?.total : totalAPagar)}</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </HookForm>
                </div>
              </aside>
            </div>
          </section>
        </fieldset>
      )}
    </div>
  );
};

export default POSPage;
