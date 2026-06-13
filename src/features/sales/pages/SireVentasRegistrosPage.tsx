import { createColumnHelper, type ColumnDef } from "@tanstack/react-table";
import { Workbook } from "exceljs";
import {
  Download,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  Search,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import DataTable from "@/components/DataTable";
import { BackArrowButton } from "@/components/common/BackArrowButton";
import { API_BASE_URL } from "@/config";
import { apiRequest } from "@/shared/helpers/apiRequest";
import { toast } from "@/shared/ui/toast";

type SireRegistroKey = `col${string}`;

type SireVentaRegistro = Record<SireRegistroKey, string> & {
  id: string;
};

type SireArchivo = {
  nomArchivoReporte?: string | null;
  nomArchivoContenido?: string | null;
  delimiter?: string | null;
  totalRegistros?: number | null;
  columns?: string[] | null;
  registros?: Array<Record<string, unknown>> | null;
};

type SireVentasResponse = {
  periodo?: string | null;
  numTicket?: string | null;
  archivo?: SireArchivo | null;
};

const columnHelper = createColumnHelper<SireVentaRegistro>();

const SIRE_COLUMN_KEYS = Array.from(
  { length: 40 },
  (_, index) => `col${String(index + 1).padStart(3, "0")}` as SireRegistroKey,
);

const DEFAULT_HEADERS: Record<SireRegistroKey, string> = {
  col001: "RUC",
  col002: "Razon Social",
  col003: "Periodo",
  col004: "CAR SUNAT",
  col005: "Fecha emision",
  col006: "Fecha vcto/pago",
  col007: "Tipo CP",
  col008: "Serie",
  col009: "Numero",
  col010: "Numero final",
  col011: "Tipo Doc",
  col012: "Nro Doc",
  col013: "Cliente",
  col014: "Exportacion",
  col015: "BI Gravada",
  col016: "Dscto BI",
  col017: "IGV/IPM",
  col018: "Dscto IGV",
  col019: "Exonerado",
  col020: "Inafecto",
  col021: "ISC",
  col022: "BI IVAP",
  col023: "IVAP",
  col024: "ICBPER",
  col025: "Otros Tributos",
  col026: "Total CP",
  col027: "Moneda",
  col028: "Tipo Cambio",
  col029: "Fec Doc Modif.",
  col030: "Tipo CP Modif.",
  col031: "Serie CP Modif.",
  col032: "Nro CP Modif.",
  col033: "Proyecto",
  col034: "Tipo Nota",
  col035: "Est. Comp.",
  col036: "FOB Embarcado",
  col037: "Op. Gratuitas",
  col038: "Tipo Operacion",
  col039: "DAM/CP",
  col040: "CLU",
};

const DISPLAY_COLUMN_KEYS: SireRegistroKey[] = [
  "col005",
  "col007",
  "col008",
  "col009",
  "col012",
  "col013",
  "col015",
  "col017",
  "col026",
  "col027",
  "col035",
  "col038",
];

const MONEY_COLUMNS = new Set<SireRegistroKey>([
  "col014",
  "col015",
  "col016",
  "col017",
  "col018",
  "col019",
  "col020",
  "col021",
  "col022",
  "col023",
  "col024",
  "col025",
  "col026",
  "col036",
  "col037",
]);

const safeText = (value: unknown) => String(value ?? "").trim();

const pad2 = (value: number) => String(value).padStart(2, "0");

const toDateInputValue = (date: Date) =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;

const toPeriodInputValue = (date: Date) =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;

const toPeriodParam = (periodInput: string) => periodInput.replace("-", "");

const toSunatDate = (dateInput: string) => {
  const [year, month, day] = dateInput.split("-");
  if (!year || !month || !day) return "";
  return `${day}/${month}/${year}`;
};

const getMonthEnd = (periodInput: string) => {
  const [yearRaw, monthRaw] = periodInput.split("-");
  const year = Number(yearRaw);
  const month = Number(monthRaw);
  if (!Number.isFinite(year) || !Number.isFinite(month)) return "";

  const end = new Date(year, month, 0);
  return toDateInputValue(end);
};

const resolveSireVentasUrl = () => {
  const configuredUrl = safeText(import.meta.env.VITE_SIRE_VENTAS_URL);
  if (configuredUrl) return configuredUrl;

  try {
    const apiUrl = new URL(API_BASE_URL);
    return `${apiUrl.origin}/api/sire/ventas/registros`;
  } catch {
    return "http://localhost:5000/api/sire/ventas/registros";
  }
};

const parseAmount = (value: unknown) => {
  const raw = safeText(value);
  if (!raw) return 0;

  const normalized =
    raw.includes(",") && !raw.includes(".")
      ? raw.replace(",", ".")
      : raw.replace(/,/g, "");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
};

const formatMoney = (value: number) =>
  new Intl.NumberFormat("es-PE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);

const looksLikeHeaderRow = (row: Record<string, unknown>) => {
  const first = safeText(row.col001).toUpperCase();
  const dateHeader = safeText(row.col005).toUpperCase();
  return first === "RUC" && dateHeader.includes("FECHA");
};

const normalizeRow = (
  row: Record<string, unknown>,
  index: number,
): SireVentaRegistro => {
  const normalized = SIRE_COLUMN_KEYS.reduce(
    (acc, key) => {
      acc[key] = safeText(row[key]);
      return acc;
    },
    {} as Record<SireRegistroKey, string>,
  );

  return {
    ...normalized,
    id:
      safeText(row.col004) ||
      `${safeText(row.col008)}-${safeText(row.col009)}-${index}`,
  };
};

const normalizeHeaderMap = (
  registros: Array<Record<string, unknown>>,
): Record<SireRegistroKey, string> => {
  const headerRow = registros.find(looksLikeHeaderRow);
  if (!headerRow) return DEFAULT_HEADERS;

  return SIRE_COLUMN_KEYS.reduce(
    (acc, key) => {
      acc[key] = safeText(headerRow[key]) || DEFAULT_HEADERS[key];
      return acc;
    },
    {} as Record<SireRegistroKey, string>,
  );
};

const normalizeRegistros = (
  registros: Array<Record<string, unknown>>,
): SireVentaRegistro[] =>
  registros
    .filter((row) => !looksLikeHeaderRow(row))
    .map((row, index) => normalizeRow(row, index));

const isSireVentasResponse = (value: unknown): value is SireVentasResponse => {
  if (!value || typeof value !== "object") return false;
  const candidate = value as SireVentasResponse;
  return Boolean(candidate.archivo && typeof candidate.archivo === "object");
};

const getEstadoComprobanteLabel = (value: string) => {
  if (value === "1") return "Activo";
  if (value === "2") return "Anulado";
  return value || "-";
};

const toExcelSafeText = (value: unknown) => {
  const text = safeText(value);
  const excelMaxCellLength = 32767;
  if (text.length <= excelMaxCellLength) return text;
  return `${text.slice(0, excelMaxCellLength - 3)}...`;
};

const getExcelColumnWidth = (key: SireRegistroKey, header: string) => {
  if (key === "col004") return 30;
  if (key === "col013") return 38;
  if (key === "col002") return 34;
  if (key === "col012") return 16;
  if (key === "col029") return 18;
  if (MONEY_COLUMNS.has(key)) return 15;
  return Math.min(Math.max(header.length + 3, 12), 24);
};

export default function SireVentasRegistrosPage() {
  const now = useMemo(() => new Date(), []);
  const initialPeriod = useMemo(() => toPeriodInputValue(now), [now]);
  const initialDateFrom = useMemo(
    () => `${initialPeriod}-01`,
    [initialPeriod],
  );
  const initialDateTo = useMemo(() => getMonthEnd(initialPeriod), [initialPeriod]);
  const [period, setPeriod] = useState(initialPeriod);
  const [dateFrom, setDateFrom] = useState(initialDateFrom);
  const [dateTo, setDateTo] = useState(initialDateTo);
  const [response, setResponse] = useState<SireVentasResponse | null>(null);
  const [rows, setRows] = useState<SireVentaRegistro[]>([]);
  const [filteredRows, setFilteredRows] = useState<SireVentaRegistro[]>([]);
  const [headers, setHeaders] =
    useState<Record<SireRegistroKey, string>>(DEFAULT_HEADERS);
  const [loading, setLoading] = useState(false);

  const fetchRegistros = useCallback(async () => {
    if (!period || !dateFrom || !dateTo) {
      toast.error("Seleccione periodo, fecha inicio y fecha fin.");
      return;
    }

    if (dateFrom > dateTo) {
      toast.error("La fecha inicio no puede ser mayor que la fecha fin.");
      return;
    }

    setLoading(true);

    try {
      const params = new URLSearchParams({
        periodo: toPeriodParam(period),
        fecDocumentoDesde: toSunatDate(dateFrom),
        fecDocumentoHasta: toSunatDate(dateTo),
      });
      const data = await apiRequest<SireVentasResponse | null>({
        url: `${resolveSireVentasUrl()}?${params.toString()}`,
        method: "GET",
        fallback: null,
      });

      if (!isSireVentasResponse(data)) {
        throw new Error("Respuesta SIRE invalida");
      }

      const registros = Array.isArray(data.archivo?.registros)
        ? data.archivo.registros
        : [];
      const normalizedHeaders = normalizeHeaderMap(registros);
      const normalizedRows = normalizeRegistros(registros);

      setResponse(data);
      setHeaders(normalizedHeaders);
      setRows(normalizedRows);
      setFilteredRows(normalizedRows);

      if (!normalizedRows.length) {
        toast.info("No se encontraron registros SIRE para el rango seleccionado.");
      }
    } catch (error) {
      console.error("Error loading SIRE sales records", error);
      setResponse(null);
      setRows([]);
      setFilteredRows([]);
      toast.error("No se pudo cargar los registros de ventas SIRE.");
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, period]);

  useEffect(() => {
    void fetchRegistros();
  }, [fetchRegistros]);

  const totals = useMemo(
    () =>
      filteredRows.reduce(
        (acc, row) => {
          acc.count += 1;
          acc.base += parseAmount(row.col015);
          acc.igv += parseAmount(row.col017);
          acc.total += parseAmount(row.col026);
          return acc;
        },
        { count: 0, base: 0, igv: 0, total: 0 },
      ),
    [filteredRows],
  );

  const columns = useMemo(
    () =>
      DISPLAY_COLUMN_KEYS.map((key) =>
        columnHelper.accessor(key, {
          header: headers[key] ?? DEFAULT_HEADERS[key],
          cell: (info) => {
            const value = safeText(info.getValue());

            if (key === "col013") {
              return (
                <span className="inline-block max-w-[320px] truncate" title={value}>
                  {value || "-"}
                </span>
              );
            }

            if (key === "col035") {
              const label = getEstadoComprobanteLabel(value);
              const isActive = value === "1";
              const badgeClass = isActive
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-amber-200 bg-amber-50 text-amber-700";

              return (
                <span
                  className={`inline-flex rounded-full border px-2 py-1 text-xs font-semibold ${badgeClass}`}
                >
                  {label}
                </span>
              );
            }

            if (MONEY_COLUMNS.has(key)) {
              return formatMoney(parseAmount(value));
            }

            return value || "-";
          },
          meta: MONEY_COLUMNS.has(key)
            ? { align: "right", tdClassName: "text-right" }
            : undefined,
        }),
      ),
    [headers],
  );

  const handlePeriodChange = (value: string) => {
    setPeriod(value);
    if (!value) return;
    setDateFrom(`${value}-01`);
    setDateTo(getMonthEnd(value));
  };

  const exportExcel = async () => {
    const exportRows = filteredRows.length ? filteredRows : rows;
    if (!exportRows.length) {
      toast.info("No hay registros para exportar.");
      return;
    }

    try {
      const workbook = new Workbook();
      workbook.creator = "SGO";
      workbook.created = new Date();
      workbook.modified = new Date();

      const dataSheet = workbook.addWorksheet("Registros", {
        views: [{ state: "frozen", ySplit: 1 }],
      });

      dataSheet.columns = SIRE_COLUMN_KEYS.map((key) => ({
        header: headers[key] || DEFAULT_HEADERS[key],
        key,
        width: getExcelColumnWidth(key, headers[key] || DEFAULT_HEADERS[key]),
      }));

      exportRows.forEach((row) => {
        dataSheet.addRow(
          SIRE_COLUMN_KEYS.reduce(
            (acc, key) => {
              acc[key] = MONEY_COLUMNS.has(key)
                ? Number(parseAmount(row[key]).toFixed(2))
                : toExcelSafeText(row[key]);
              return acc;
            },
            {} as Record<SireRegistroKey, string | number>,
          ),
        );
      });

      const headerRow = dataSheet.getRow(1);
      headerRow.height = 28;
      headerRow.eachCell((cell) => {
        cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FF96312A" },
        };
        cell.alignment = {
          vertical: "middle",
          horizontal: "center",
          wrapText: true,
        };
      });

      for (let rowNumber = 2; rowNumber <= exportRows.length + 1; rowNumber += 1) {
        const excelRow = dataSheet.getRow(rowNumber);
        excelRow.height = 22;
        excelRow.eachCell((cell, colNumber) => {
          const key = SIRE_COLUMN_KEYS[colNumber - 1];
          cell.border = {
            top: { style: "thin", color: { argb: "FFE2E8F0" } },
            left: { style: "thin", color: { argb: "FFE2E8F0" } },
            bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
            right: { style: "thin", color: { argb: "FFE2E8F0" } },
          };
          cell.alignment = {
            vertical: "middle",
            horizontal: MONEY_COLUMNS.has(key) ? "right" : "left",
            wrapText: key === "col013" || key === "col004",
          };
          if (MONEY_COLUMNS.has(key)) {
            cell.numFmt = "#,##0.00";
          }
        });
      }

      dataSheet.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: 1, column: SIRE_COLUMN_KEYS.length },
      };
      dataSheet.pageSetup = {
        orientation: "landscape",
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      };

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `sire-ventas-${toPeriodParam(period)}_${dateFrom}_${dateTo}.xlsx`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1200);
      toast.success("Excel generado correctamente.");
    } catch (error) {
      console.error("Error exporting SIRE sales Excel", error);
      toast.error("No se pudo generar el Excel.");
    }
  };

  return (
    <div className="space-y-4">
      <section className="rounded-lg border border-slate-200 bg-white px-4 py-4 shadow-sm sm:px-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <BackArrowButton fallbackTo="/sales" />
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#96312a]/10 text-[#96312a]">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-xl font-semibold text-slate-950">
                SIRE ventas
              </h1>
              <p className="text-sm text-slate-600">
                Registros exportados de ventas por periodo tributario.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <SummaryTile label="Registros" value={String(totals.count)} />
            <SummaryTile label="BI S/" value={formatMoney(totals.base)} />
            <SummaryTile label="IGV S/" value={formatMoney(totals.igv)} />
            <SummaryTile label="Total S/" value={formatMoney(totals.total)} highlight />
          </div>
        </div>
      </section>

      <DataTable
        data={rows}
        columns={columns as ColumnDef<SireVentaRegistro, unknown>[]}
        isLoading={loading}
        emptyMessage="No hay registros SIRE en el rango seleccionado."
        searchPlaceholder="Buscar por RUC, cliente, serie, numero, CAR SUNAT..."
        filterKeys={SIRE_COLUMN_KEYS}
        onFilteredDataChange={setFilteredRows}
        initialPageSize={20}
        pageSizeOptions={[10, 20, 50, 100]}
        tableMaxHeight="62vh"
        renderFilters={
          <div className="w-full">
            <div className="flex w-full flex-col gap-2 md:flex-row md:flex-wrap md:items-end md:justify-end">
              <label className="flex min-w-[140px] flex-col gap-1 text-xs font-medium text-slate-600">
                Periodo
                <input
                  type="month"
                  value={period}
                  onChange={(event) => handlePeriodChange(event.target.value)}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 outline-none focus:border-[#96312a] focus:ring-2 focus:ring-[#96312a]/15"
                />
              </label>
              <label className="flex min-w-[150px] flex-col gap-1 text-xs font-medium text-slate-600">
                Fecha inicio
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(event) => setDateFrom(event.target.value)}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 outline-none focus:border-[#96312a] focus:ring-2 focus:ring-[#96312a]/15"
                />
              </label>
              <label className="flex min-w-[150px] flex-col gap-1 text-xs font-medium text-slate-600">
                Fecha fin
                <input
                  type="date"
                  value={dateTo}
                  onChange={(event) => setDateTo(event.target.value)}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 outline-none focus:border-[#96312a] focus:ring-2 focus:ring-[#96312a]/15"
                />
              </label>
              <button
                type="button"
                onClick={() => void fetchRegistros()}
                disabled={loading}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                Buscar
              </button>
              <button
                type="button"
                onClick={() => void fetchRegistros()}
                disabled={loading}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                Actualizar
              </button>
              <button
                type="button"
                onClick={() => void exportExcel()}
                disabled={loading || !rows.length}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 text-sm font-medium text-emerald-700 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Download className="h-4 w-4" />
                Excel
              </button>
            </div>
          </div>
        }
        footerContent={
          <div className="flex flex-col gap-3 text-sm text-slate-600 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <span>
                Periodo SUNAT:{" "}
                <strong>{response?.periodo ?? toPeriodParam(period)}</strong>
              </span>
              <span className="hidden text-slate-300 sm:inline">|</span>
              <span>
                Ticket: <strong>{response?.numTicket || "-"}</strong>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span>
                Archivo:{" "}
                <strong>{response?.archivo?.nomArchivoContenido || "-"}</strong>
              </span>
              <span className="hidden text-slate-300 sm:inline">|</span>
              <span>
                Total archivo:{" "}
                <strong>{response?.archivo?.totalRegistros ?? rows.length}</strong>
              </span>
            </div>
          </div>
        }
      />
    </div>
  );
}

function SummaryTile({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-lg border px-3 py-2 ${
        highlight
          ? "border-[#B23636]/25 bg-[#B23636]/10"
          : "border-slate-200 bg-slate-50"
      }`}
    >
      <p
        className={`text-xs ${highlight ? "text-[#B23636]/80" : "text-slate-500"}`}
      >
        {label}
      </p>
      <p
        className={`text-lg font-semibold ${
          highlight ? "text-[#B23636]" : "text-slate-800"
        }`}
      >
        {value}
      </p>
    </div>
  );
}
