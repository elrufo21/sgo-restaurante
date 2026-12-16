import { create } from "zustand";
import { API_BASE_URL } from "@/shared/config/api";
import { apiRequest } from "@/shared/helpers/apiRequest";
import { toast } from "@/shared/ui/toast";
import { getLocalDateISO } from "@/shared/helpers/localDate";
import type { OrderNote, OrderNoteApiItem } from "@/app/orderNotes/types/orderNote";
import type { SendNote, SendNoteItem } from "@/app/sendNote/types/sendNote";

interface FetchOrderNotesParams {
  page?: number;
  pageSize?: number;
  fechaInicio?: string;
  fechaFin?: string;
}

interface OrderNoteState {
  notes: OrderNote[];
  loading: boolean;
  page: number;
  pageSize: number;
  fetchNotes: (params?: FetchOrderNotesParams) => Promise<void>;
  fetchNoteDetail: (noteId: number | string) => Promise<SendNote | null>;
  updateNoteDetail: (
    noteId: number,
    formData: Omit<SendNote, "id">,
    current: SendNote
  ) => Promise<boolean>;
}

const toPositiveInt = (value: unknown, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0
    ? Math.floor(parsed)
    : Math.floor(fallback);
};

const normalizeText = (value: unknown, fallback = "-") => {
  const text = String(value ?? "").trim();
  return text || fallback;
};

const customerNameForList = (value: unknown) =>
  String(value ?? "").trim().replace(/^\d{8,11}\s*-\s*(?=\S)/, "").trim();

const dateLikePattern = /^(\d{1,2}\/\d{1,2}\/\d{4}|\d{4}-\d{2}-\d{2})$/;
const numberLikePattern = /^-?\d+(?:[.,]\d+)?$/;

const isDateLike = (value: unknown) =>
  dateLikePattern.test(String(value ?? "").trim());

const isNumberLike = (value: unknown) =>
  numberLikePattern.test(String(value ?? "").trim());

const normalizeLower = (value: unknown) =>
  String(value ?? "")
    .trim()
    .toLowerCase();

const toNumber = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const formatDateForList = (rawValue: unknown) => {
  const raw = String(rawValue ?? "").trim();
  if (!raw) return "-";
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}:\d{2}(?::\d{2})?))?/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}${iso[4] ? ` ${iso[4]}` : ""}`;
  const local = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}:\d{2}(?::\d{2})?))?/);
  if (local) return `${local[1].padStart(2, "0")}/${local[2].padStart(2, "0")}/${local[3]}${local[4] ? ` ${local[4]}` : ""}`;

  return raw;
};

const mapDocTypeToCode = (docValue: string) => {
  const normalized = normalizeLower(docValue);
  if (normalized.includes("boleta")) return "03";
  if (normalized.includes("factura")) return "01";
  return "101";
};

const mapConceptToOption = (conceptValue: string) => {
  const normalized = normalizeLower(conceptValue);
  if (normalized.includes("serv")) return "servicio";
  if (normalized.includes("merc")) return "mercaderia";
  return normalized || "mercaderia";
};

const mapFormaPagoToOption = (formaPagoValue: string) => {
  const normalized = normalizeLower(formaPagoValue);
  if (normalized.includes("efect")) return "efectivo";
  if (normalized.includes("contado")) return "efectivo";
  if (normalized.includes("depo")) return "deposito";
  if (normalized.includes("trans")) return "transferencia";
  return normalized || "efectivo";
};

const mapFormDocTypeToNotaDocu = (
  tipoDocumentoValue: string,
  current?: SendNote
) => {
  const normalized = normalizeLower(tipoDocumentoValue);
  if (normalized === "03" || normalized.includes("boleta")) return "BOLETA";
  if (normalized === "01" || normalized.includes("factura")) return "FACTURA";
  if (normalized === "101" || normalized.includes("proforma"))
    return "PROFORMA V";
  return current?.notaDocu ?? "BOLETA";
};

const mapFormFormaPagoToNotaFormaPago = (formaPagoValue: string) => {
  const normalized = normalizeLower(formaPagoValue);
  if (normalized.includes("efect")) return "CONTADO";
  if (normalized.includes("depo")) return "DEPOSITO";
  if (normalized.includes("trans")) return "TRANSFERENCIA";
  return String(formaPagoValue ?? "").trim().toUpperCase() || "CONTADO";
};

const resolveSessionUsername = () => {
  if (typeof window === "undefined") return "USUARIO";
  try {
    const rawSession = window.localStorage.getItem("sgo.auth.session");
    if (!rawSession) return "USUARIO";
    const parsed = JSON.parse(rawSession) as {
      user?: { displayName?: string; username?: string };
    } | null;
    return (
      String(parsed?.user?.displayName ?? "").trim() ||
      String(parsed?.user?.username ?? "").trim() ||
      "USUARIO"
    );
  } catch {
    return "USUARIO";
  }
};

const mapApiToOrderNote = (item: OrderNoteApiItem, index: number): OrderNote => {
  const notaId = normalizeText(
    item?.notaId ?? item?.NotaId ?? item?.numero ?? item?.Numero,
    "0",
  );
  const rawDocumento = normalizeText(item?.documento ?? item?.Documento, "");
  const notaDocu = normalizeText(item?.notaDocu ?? item?.NotaDocu, "");
  const notaSerie = normalizeText(
    item?.notaSerie ?? item?.NotaSerie ?? item?.serie ?? item?.Serie,
    "",
  );
  const notaNumero = normalizeText(
    item?.notaNumero ?? item?.NotaNumero ?? item?.nroDoc ?? item?.NroDoc,
    "",
  );
  const documentNumber =
    notaSerie || notaNumero
      ? `${notaSerie}${notaSerie && notaNumero ? "-" : ""}${notaNumero}`.trim()
      : "";
  const documentType = rawDocumento || notaDocu;
  const combined = documentType.match(/^(.*?)\s+([A-Z0-9]+-\d+)$/i);
  const documento = combined ? combined[1] : documentType;
  const numeroDocumento = documentNumber || combined?.[2] || "-";

  const rawFecha = normalizeText(
    item?.notaFecha ??
      item?.NotaFecha ??
      item?.fechaEmision ??
      item?.FechaEmision ??
      item?.fecha,
    "",
  );
  const rawCliente = normalizeText(
    item?.clienteRazon ?? item?.ClienteRazon ?? item?.Cliente ?? item?.cliente,
    "",
  );
  const rawFormaPago = normalizeText(
    item?.notaFormaPago ??
      item?.NotaFormaPago ??
      item?.FormaPago ??
      item?.formaPago,
    "",
  );
  const rawTotal = normalizeText(
    item?.notaTotal ??
      item?.NotaTotal ??
      item?.totalPagar ??
      item?.TotalPagar ??
      item?.total,
    "",
  );
  const rawAcuenta = normalizeText(
    item?.notaAcuenta ?? item?.NotaAcuenta ?? item?.Acuenta ?? item?.acuenta,
    "0.00",
  );
  const rawSaldo = normalizeText(
    item?.notaSaldo ??
      item?.NotaSaldo ??
      item?.saldoDoc ??
      item?.SaldoDoc ??
      item?.saldo,
    "0.00",
  );
  const rawUsuario = normalizeText(
    item?.notaUsuario ??
      item?.NotaUsuario ??
      item?.atendido_Por ??
      item?.Atendido_Por ??
      item?.usuario,
    "",
  );
  const rawEstado = normalizeText(
    item?.notaEstado ?? item?.NotaEstado ?? item?.Estado ?? item?.estado,
    "",
  );

  // Compatibilidad: algunos backends aún mapean con offsets antiguos y la fila llega corrida.
  const isShiftedResponse =
    isNumberLike(rawFecha) &&
    isDateLike(rawCliente) &&
    !isNumberLike(rawTotal) &&
    rawTotal.length > 0;

  const fecha = formatDateForList(isShiftedResponse ? rawCliente : rawFecha);
  const cliente = isShiftedResponse ? "-" : customerNameForList(rawCliente) || "-";
  const formaPago = isShiftedResponse ? rawTotal || "-" : rawFormaPago || "-";
  const total = isShiftedResponse
    ? normalizeText(
        item?.notaTotal ??
          item?.NotaTotal ??
          item?.totalPagar ??
          item?.TotalPagar,
        "0.00",
      )
    : rawTotal || "0.00";
  const usuario = isShiftedResponse ? rawFormaPago || "-" : rawUsuario || "-";
  const estado = isShiftedResponse
    ? rawUsuario || rawEstado || "PENDIENTE"
    : rawEstado || "PENDIENTE";

  const parsedId = Number(notaId);

  return {
    id: Number.isFinite(parsedId) && parsedId > 0 ? parsedId : index + 1,
    notaId,
    documento: documento || normalizeText(item?.documento ?? item?.Documento),
    numeroDocumento,
    codigoCliente: normalizeText(item?.codigoCliente ?? item?.CodigoCliente),
    notaCondicion: normalizeText(item?.notaCondicion ?? item?.NotaCondicion ?? item?.condicion ?? item?.Condicion),
    fecha,
    cliente,
    telefonoCliente: normalizeText(item?.clienteTelefono ?? item?.ClienteTelefono, "-") || "-",
    formaPago,
    efectivo: normalizeText(item?.efectivo ?? item?.Efectivo ?? item?.notaEfectivo ?? item?.NotaEfectivo),
    total,
    acuenta: rawAcuenta || "0.00",
    saldo: rawSaldo || "0.00",
    usuario,
    estado,
  };
};

const parseDelimitedOrderNotes = (rawValue: string): OrderNote[] => {
  const raw = String(rawValue ?? "").trim();
  if (!raw || raw === "~" || raw.toUpperCase() === "FORMATO_INVALIDO") {
    return [];
  }

  return raw
    .split("¬")
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk, index) => {
      const parts = chunk.split("|");
      const at = (idx: number) => String(parts[idx] ?? "").trim();

      const notaId = at(0) || String(index + 1);
      const notaDocu = at(1);
      const clienteRazon = at(3);
      const notaFecha = at(13);
      const notaUsuario = at(14);
      const notaFormaPago = at(15);
      const notaTotal = at(23);
      const notaAcuenta = at(24);
      const notaSaldo = at(25);
      const notaEstado = at(29);
      const notaSerie = at(35);
      const notaNumero = at(36);

      const parsedId = Number(notaId);
      const documentNumber =
        notaSerie || notaNumero
          ? `${notaSerie}${notaSerie && notaNumero ? "-" : ""}${notaNumero}`.trim()
          : "";
      const documento = notaDocu;
      const cliente =
        customerNameForList(clienteRazon) || "-";

      return {
        id: Number.isFinite(parsedId) && parsedId > 0 ? parsedId : index + 1,
        notaId,
        documento: documento || "-",
        numeroDocumento: documentNumber || "-",
        codigoCliente: at(45) || "-",
        notaCondicion: at(16) || "-",
        fecha: formatDateForList(notaFecha),
        cliente,
        telefonoCliente: "-",
        formaPago: notaFormaPago || "-",
        total: notaTotal || "0.00",
        acuenta: notaAcuenta || "0.00",
        saldo: notaSaldo || "0.00",
        usuario: notaUsuario || "-",
        estado: notaEstado || "PENDIENTE",
      } satisfies OrderNote;
    });
};

const parseOrderNotesResponse = (payload: unknown): OrderNote[] => {
  if (Array.isArray(payload)) {
    return payload.map((item, index) =>
      mapApiToOrderNote(item as OrderNoteApiItem, index)
    );
  }

  if (typeof payload === "string") {
    return parseDelimitedOrderNotes(payload);
  }

  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    const stringCandidate =
      (typeof record.resultado === "string" && record.resultado) ||
      (typeof record.Resultado === "string" && record.Resultado) ||
      Object.values(record).find((value) => typeof value === "string");

    if (typeof stringCandidate === "string") {
      const parsedFromString = parseDelimitedOrderNotes(stringCandidate);
      if (parsedFromString.length > 0) return parsedFromString;
    }

    const arrayCandidate = Object.values(record).find(Array.isArray);
    if (Array.isArray(arrayCandidate)) {
      return arrayCandidate.map((item, index) =>
        mapApiToOrderNote(item as OrderNoteApiItem, index)
      );
    }
  }

  return [];
};

const shouldHydrateFromDetail = (row: OrderNote) => {
  const rawFecha = String(row.fecha ?? "").trim();
  const rawCliente = String(row.cliente ?? "").trim();
  const rawTotal = String(row.total ?? "").trim();
  const rawFormaPago = String(row.formaPago ?? "").trim();
  const rawUsuario = String(row.usuario ?? "").trim();

  const clienteLooksLikeName = /[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(rawCliente);
  const fechaLooksLikeClientId = /^\d{1,8}$/.test(rawFecha);
  const totalDigits = rawTotal.replace(/[^\d]/g, "");
  const totalLooksLikeDoc = /^\d{8,11}$/.test(totalDigits);
  const formaPagoMissing = !rawFormaPago || rawFormaPago === "-";
  const usuarioLooksLikeAddress =
    /\b(calle|av\.?|avenida|jr\.?|jiron|mz|lote|urb)\b/i.test(rawUsuario);

  return (
    (fechaLooksLikeClientId && clienteLooksLikeName) ||
    (totalLooksLikeDoc && formaPagoMissing) ||
    usuarioLooksLikeAddress
  );
};

const parseOrderNoteFromDetailResult = (
  resultString: string,
  fallback: OrderNote
): OrderNote | null => {
  const raw = String(resultString ?? "").trim();
  if (!raw || raw === "~" || raw === "FORMATO_INVALIDO") return null;

  const separatorIndex = raw.indexOf("[");
  const headerRaw = separatorIndex >= 0 ? raw.slice(0, separatorIndex) : raw;
  const headerParts = headerRaw.split("|");
  const at = (idx: number) => String(headerParts[idx] ?? "").trim();

  const notaId = at(0) || fallback.notaId;
  const notaDocu = at(1);
  const notaFecha = at(3);
  const notaUsuario = at(4);
  const notaFormaPago = at(5);
  const notaTotal = at(13);
  const notaAcuenta = at(14);
  const notaSaldo = at(15);
  const notaEstado = at(19);
  const notaSerie = at(25);
  const notaNumero = at(26);
  const clienteRazon = at(33);

  const parsedId = Number(notaId);
  const documentNumber =
    notaSerie || notaNumero
      ? `${notaSerie}${notaSerie && notaNumero ? "-" : ""}${notaNumero}`.trim()
      : "";
  const documento = notaDocu;

  return {
    id: Number.isFinite(parsedId) && parsedId > 0 ? parsedId : fallback.id,
    notaId,
    documento: documento || fallback.documento,
    numeroDocumento: documentNumber || fallback.numeroDocumento,
    codigoCliente: fallback.codigoCliente,
    notaCondicion: at(6) || fallback.notaCondicion,
    fecha: formatDateForList(notaFecha) || fallback.fecha,
    cliente: customerNameForList(clienteRazon) || fallback.cliente,
    telefonoCliente: fallback.telefonoCliente,
    formaPago: notaFormaPago || fallback.formaPago,
    total: notaTotal || fallback.total,
    acuenta: notaAcuenta || fallback.acuenta,
    saldo: notaSaldo || fallback.saldo,
    usuario: notaUsuario || fallback.usuario,
    estado: notaEstado || fallback.estado,
  };
};

const parseResultStringToSendNote = (resultString: string): SendNote | null => {
  const raw = String(resultString ?? "").trim();
  if (!raw || raw === "~" || raw === "FORMATO_INVALIDO") {
    return null;
  }

  const separatorIndex = raw.indexOf("[");
  const headerRaw = separatorIndex >= 0 ? raw.slice(0, separatorIndex) : raw;
  const detailsRaw = separatorIndex >= 0 ? raw.slice(separatorIndex + 1) : "";
  const headerParts = headerRaw.split("|");
  const at = (idx: number) => String(headerParts[idx] ?? "").trim();

  const noteId = toNumber(at(0), 0);
  const documentValue = at(1);
  const clienteId = toNumber(at(2), 0);
  const userValue = at(4);
  const condicionValue = at(6);
  const estadoValue = at(19);

  const parsedItems: SendNoteItem[] = detailsRaw
    .split(";")
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk): SendNoteItem | null => {
      const parts = chunk.split("|");
      if (parts[0] !== "DET") return null;

      const productId = toNumber(parts[3], 0);
      return {
        productId: productId > 0 ? productId : null,
        codigo: String(parts[3] ?? "").trim(),
        nombre: String(parts[6] ?? "").trim(),
        descripcion: String(parts[6] ?? "").trim(),
        unidadMedida: String(parts[5] ?? "").trim(),
        cantidad: toNumber(parts[4], 0),
        preCosto: toNumber(parts[7], 0),
        descuento: 0,
        importe: toNumber(parts[9], 0),
      };
    })
    .filter((item): item is SendNoteItem => Boolean(item));

  return {
    id: noteId,
    clienteId: clienteId > 0 ? clienteId : undefined,
    formaPago: mapFormaPagoToOption(at(5)),
    entidad: at(30),
    opr: at(31),
    cliente: at(33),
    ruc: at(34),
    dni: at(35),
    direccionFiscal: at(36) || at(8),
    direccionDespacho: at(40) || at(8) || at(36),
    telefono: at(37) || at(9),
    concepto: mapConceptToOption(at(24)),
    tipoDocumento: mapDocTypeToCode(documentValue),
    buscarCodigo: "",
    radioOpcion: "opcion1",
    items: parsedItems,
    usuarioResponsable: userValue,
    atendidoPor: userValue || at(22),
    estado: estadoValue,
    fechaEmitido: at(3),
    fechaPago: at(7) || at(3),
    notaCondicion: condicionValue || "NORMAL",
    notaDocu: documentValue || "BOLETA",
  };
};

let latestNotesRequest = 0;

export const useOrderNoteStore = create<OrderNoteState>((set) => ({
  notes: [],
  loading: false,
  page: 1,
  pageSize: 50,
  fetchNotes: async (params) => {
    const requestId = ++latestNotesRequest;
    const nextPage = 1;
    const nextPageSize = 100;
    const fechaInicio = String(params?.fechaInicio ?? getLocalDateISO()).trim();
    const fechaFin = String(params?.fechaFin ?? getLocalDateISO()).trim();

    const query = new URLSearchParams();
    if (fechaInicio) query.set("fechaInicio", fechaInicio);
    if (fechaFin) query.set("fechaFin", fechaFin);
    query.set("page", String(nextPage));
    query.set("pageSize", String(nextPageSize));

    set({ loading: true, notes: [] });
    try {
      const rows: OrderNote[] = [];
      const seenIds = new Set<string>();
      let currentPage = nextPage;
      while (true) {
        query.set("page", String(currentPage));
        const response = await apiRequest<unknown>({
          url: `${API_BASE_URL}/nota/list-fecha?${query.toString()}`,
          method: "GET",
        });
        if (requestId !== latestNotesRequest) return;
        if (response && typeof response === "object" && "isAxiosError" in response) {
          throw new Error("No se pudo cargar la lista de ventas.");
        }
        const pageRows = parseOrderNotesResponse(response);
        for (const row of pageRows) {
          if (seenIds.has(row.notaId)) throw new Error("La API devolvió ventas repetidas al cambiar de página.");
          seenIds.add(row.notaId);
          rows.push(row);
        }
        if (pageRows.length < nextPageSize) break;
        currentPage += 1;
      }
      const needsHydration = rows.some(shouldHydrateFromDetail);
      const hydratedRows = needsHydration
        ? await Promise.all(
            rows.map(async (row) => {
              if (!shouldHydrateFromDetail(row)) return row;
              const parsedId = Number(row.notaId);
              if (!Number.isFinite(parsedId) || parsedId <= 0) return row;

              try {
                const detailResponse = await apiRequest<unknown>({
                  url: `${API_BASE_URL}/Nota/sp/${parsedId}`,
                  method: "GET",
                  fallback: null,
                });
                const resultString =
                  typeof detailResponse === "string"
                    ? detailResponse
                    : (detailResponse as { resultado?: unknown } | null)
                        ?.resultado;

                if (typeof resultString !== "string") return row;
                return parseOrderNoteFromDetailResult(resultString, row) ?? row;
              } catch {
                return row;
              }
            }),
          )
        : rows;

      if (requestId !== latestNotesRequest) return;
      set({
        notes: hydratedRows,
        loading: false,
        page: nextPage,
        pageSize: nextPageSize,
      });
    } catch (error) {
      if (requestId !== latestNotesRequest) return;
      console.error("Error al listar notas de pedido", error);
      toast.error("No se pudo cargar la lista de ventas. Intenta nuevamente.");
      set({ notes: [], loading: false });
    }
  },
  fetchNoteDetail: async (noteId) => {
    const parsedId = toPositiveInt(noteId, 0);
    if (!parsedId) return null;

    try {
      const response = await apiRequest<unknown>({
        url: `${API_BASE_URL}/Nota/sp/${parsedId}`,
        method: "GET",
        fallback: null,
      });

      const resultString =
        typeof response === "string"
          ? response
          : (response as { resultado?: unknown } | null)?.resultado;

      if (typeof resultString !== "string") return null;
      return parseResultStringToSendNote(resultString);
    } catch (error) {
      console.error("Error al cargar detalle de nota de pedido", error);
      return null;
    }
  },
  updateNoteDetail: async (noteId, formData, current) => {
    const safeNoteId = toPositiveInt(noteId, 0);
    if (!safeNoteId) return false;

    const nowDate = getLocalDateISO();
    const clienteId = toPositiveInt(
      formData.clienteId ?? current.clienteId ?? 0,
      0
    );
    const notaFecha =
      String(current.fechaEmitido ?? "").trim() ||
      String(formData.fechaPago ?? "").trim() ||
      nowDate;

    const notaPayload = {
      notaId: safeNoteId,
      notaDocu: mapFormDocTypeToNotaDocu(formData.tipoDocumento, current),
      clienteId,
      notaFecha,
      notaUsuario:
        String(current.usuarioResponsable ?? "").trim() ||
        String(current.atendidoPor ?? "").trim() ||
        resolveSessionUsername(),
      notaFormaPago: mapFormFormaPagoToNotaFormaPago(formData.formaPago),
      notaCondicion:
        String(current.notaCondicion ?? "").trim().toUpperCase() || "NORMAL",
    };

    const detallesPayload = (formData.items ?? [])
      .filter((item) => toPositiveInt(item.productId, 0) > 0)
      .map((item) => {
        const detalleCantidad = toNumber(item.cantidad, 0);
        const detalleCosto = toNumber(item.preCosto, 0);
        const detalleImporte = toNumber(item.importe, 0);
        const detallePrecio =
          detalleCantidad > 0
            ? Number((detalleImporte / detalleCantidad).toFixed(2))
            : detalleCosto;

        return {
          idProducto: toPositiveInt(item.productId, 0),
          detalleCantidad,
          detalleUm: String(item.unidadMedida ?? "").trim() || "UND",
          detalleDescripcion:
            String(item.nombre ?? "").trim() ||
            String(item.descripcion ?? "").trim(),
          detalleCosto,
          detallePrecio,
          detalleImporte,
          detalleEstado: "ACTIVO",
        };
      })
      .filter((item) => item.idProducto > 0);

    if (!clienteId) return false;
    if (!detallesPayload.length) return false;

    const response = await apiRequest<unknown>({
      url: `${API_BASE_URL}/Nota/editarOrden`,
      method: "PUT",
      data: {
        nota: notaPayload,
        detalles: detallesPayload,
      },
      config: {
        headers: {
          Accept: "*/*",
          "Content-Type": "application/json",
        },
      },
      fallback: null,
    });

    if (!response) return false;

    if (typeof response === "object" && response !== null) {
      const maybeError = response as {
        isAxiosError?: boolean;
        response?: { status?: number };
      };
      if (maybeError.isAxiosError) return false;
      if ((maybeError.response?.status ?? 200) >= 400) return false;
    }

    return true;
  },
}));
