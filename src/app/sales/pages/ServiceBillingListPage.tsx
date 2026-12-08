import { createColumnHelper, type ColumnDef } from "@tanstack/react-table";
import {
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import DataTable from "@/components/DataTable";
import { BackArrowButton } from "@/components/common/BackArrowButton";
import { buildApiUrl } from "@/shared/config/api";
import { apiRequest } from "@/shared/helpers/apiRequest";
import { getLocalDateISO } from "@/shared/helpers/localDate";
import { toast } from "@/shared/ui/toast";

type ServiceInvoice = {
  docuId: number;
  notaId: number;
  compania: string;
  cliente: string;
  ruc: string;
  fechaEmision: string;
  documento: string;
  numero: string;
  estadoSunat: string;
  codigoSunat: string;
  mensajeSunat: string;
  hash: string;
  subTotal?: number;
  subtotal?: number;
  igv: number;
  total: number;
  primerDetalle: string;
  esServicio: boolean;
};

type ServiceInvoiceListResponse = {
  page: number;
  pageSize: number;
  total: number;
  items: ServiceInvoice[];
};

const columnHelper = createColumnHelper<ServiceInvoice>();

const formatMoney = (value: number) =>
  new Intl.NumberFormat("es-PE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);

const safeText = (value: unknown) => String(value ?? "").trim();

const toAmount = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const toDateOnly = (value: unknown) => {
  const raw = safeText(value);
  if (!raw) return "-";
  return raw.slice(0, 10);
};

const getSubtotal = (row: ServiceInvoice) =>
  toAmount(row.subTotal ?? row.subtotal);

const getSunatBadgeClass = (estado: string, codigo: string) => {
  const normalizedState = estado.toUpperCase();
  const normalizedCode = codigo.trim();

  if (normalizedCode === "0" || normalizedState.includes("ACEPT")) {
    return "border-emerald-200 bg-emerald-50 text-emerald-700";
  }

  if (normalizedState.includes("RECH") || normalizedState.includes("ERROR")) {
    return "border-red-200 bg-red-50 text-red-700";
  }

  if (normalizedState.includes("PEND")) {
    return "border-amber-200 bg-amber-50 text-amber-700";
  }

  return "border-blue-200 bg-blue-50 text-blue-700";
};

export default function ServiceBillingListPage() {
  const navigate = useNavigate();
  const today = useMemo(() => getLocalDateISO(), []);
  const firstDayOfMonth = useMemo(() => `${today.slice(0, 8)}01`, [today]);
  const [dateFrom, setDateFrom] = useState(firstDayOfMonth);
  const [dateTo, setDateTo] = useState(today);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [data, setData] = useState<ServiceInvoiceListResponse>({
    page: 1,
    pageSize: 50,
    total: 0,
    items: [],
  });
  const [filteredRows, setFilteredRows] = useState<ServiceInvoice[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchInvoices = useCallback(async () => {
    if (!dateFrom || !dateTo) {
      toast.error("Seleccione fecha inicio y fecha fin");
      return;
    }

    if (dateFrom > dateTo) {
      toast.error("La fecha inicio no puede ser mayor que la fecha fin");
      return;
    }

    setLoading(true);

    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        fechaInicio: dateFrom,
        fechaFin: dateTo,
      });

      const response = await apiRequest<ServiceInvoiceListResponse>({
        url: buildApiUrl(`/Nota/factura/servicio/list?${params.toString()}`),
        method: "GET",
        fallback: {
          page,
          pageSize,
          total: 0,
          items: [],
        },
      });

      const safeResponse =
        response && Array.isArray(response.items)
          ? response
          : {
              page,
              pageSize,
              total: 0,
              items: [],
            };

      setData(safeResponse);
      setFilteredRows(safeResponse.items);
    } catch (error) {
      console.error("Error loading service invoices", error);
      toast.error("No se pudo cargar facturas de servicio");
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, page, pageSize]);

  useEffect(() => {
    void fetchInvoices();
  }, [fetchInvoices]);

  const totals = useMemo(
    () =>
      filteredRows.reduce(
        (acc, row) => {
          acc.count += 1;
          acc.subtotal += getSubtotal(row);
          acc.igv += toAmount(row.igv);
          acc.total += toAmount(row.total);
          return acc;
        },
        { count: 0, subtotal: 0, igv: 0, total: 0 },
      ),
    [filteredRows],
  );

  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));

  const columns = useMemo(
    () => [
      columnHelper.accessor("fechaEmision", {
        header: "Fecha",
        cell: (info) => toDateOnly(info.getValue()),
      }),
      columnHelper.accessor("numero", {
        header: "Numero",
        cell: (info) => (
          <span className="font-semibold text-slate-900">{info.getValue()}</span>
        ),
      }),
      columnHelper.accessor("cliente", {
        header: "Cliente",
        cell: (info) => (
          <span className="inline-block max-w-[260px] truncate" title={info.getValue()}>
            {info.getValue()}
          </span>
        ),
      }),
      columnHelper.accessor("ruc", {
        header: "RUC",
        cell: (info) => info.getValue() || "-",
      }),
      columnHelper.accessor("primerDetalle", {
        header: "Servicio",
        cell: (info) => {
          const value = safeText(info.getValue());
          return (
            <span className="inline-block max-w-[360px] truncate" title={value}>
              {value || "-"}
            </span>
          );
        },
      }),
      columnHelper.display({
        id: "subTotal",
        header: "Sub Total",
        cell: ({ row }) => formatMoney(getSubtotal(row.original)),
        meta: { tdClassName: "text-right", align: "right" },
      }),
      columnHelper.accessor("igv", {
        header: "IGV",
        cell: (info) => formatMoney(toAmount(info.getValue())),
        meta: { tdClassName: "text-right", align: "right" },
      }),
      columnHelper.accessor("total", {
        header: "Total",
        cell: (info) => (
          <span className="font-bold text-slate-900">
            {formatMoney(toAmount(info.getValue()))}
          </span>
        ),
        meta: { tdClassName: "text-right", align: "right" },
      }),
      columnHelper.display({
        id: "sunat",
        header: "SUNAT",
        cell: ({ row }) => {
          const estado = safeText(row.original.estadoSunat) || "SIN ESTADO";
          const codigo = safeText(row.original.codigoSunat);
          const title = safeText(row.original.mensajeSunat);

          return (
            <span
              className={`inline-flex max-w-[180px] rounded-full border px-2 py-1 text-xs font-semibold ${getSunatBadgeClass(
                estado,
                codigo,
              )}`}
              title={title || estado}
            >
              <span className="truncate">{estado}</span>
            </span>
          );
        },
      }),
      columnHelper.accessor("hash", {
        header: "Hash",
        cell: (info) => {
          const value = safeText(info.getValue());
          return value ? (
            <span className="inline-block max-w-[150px] truncate" title={value}>
              {value}
            </span>
          ) : (
            "-"
          );
        },
      }),
    ],
    [],
  );

  return (
    <div className="space-y-4">
      <section className="rounded-lg border border-slate-200 bg-white px-4 py-4 shadow-sm sm:px-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <BackArrowButton fallbackTo="/sales" />
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#96312a]/10 text-[#96312a]">
              <FileText className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-xl font-semibold text-slate-950">
                Facturas de servicio
              </h1>
              <p className="text-sm text-slate-600">
                Documentos locales desde DocumentoVenta y detalle de servicio.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate("/sales/service-billing")}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-[#96312a] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#7f2823]"
          >
            <Plus className="h-4 w-4" />
            Nueva factura
          </button>
        </div>
      </section>

      <DataTable
        data={data.items}
        columns={columns as ColumnDef<ServiceInvoice, unknown>[]}
        isLoading={loading}
        emptyMessage="No hay facturas de servicio en el rango seleccionado."
        searchPlaceholder="Buscar por numero, cliente, RUC o servicio..."
        filterKeys={["numero", "cliente", "ruc", "primerDetalle", "estadoSunat"]}
        onFilteredDataChange={setFilteredRows}
        initialPageSize={50}
        pageSizeOptions={[10, 20, 50, 100]}
        renderFilters={
          <div className="w-full">
            <div className="flex w-full flex-col gap-2 md:flex-row md:flex-wrap md:items-end md:justify-end">
              <label className="flex min-w-[150px] flex-col gap-1 text-xs font-medium text-slate-600">
                Fecha inicio
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(event) => {
                    setPage(1);
                    setDateFrom(event.target.value);
                  }}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 outline-none focus:border-[#96312a] focus:ring-2 focus:ring-[#96312a]/15"
                />
              </label>
              <label className="flex min-w-[150px] flex-col gap-1 text-xs font-medium text-slate-600">
                Fecha fin
                <input
                  type="date"
                  value={dateTo}
                  onChange={(event) => {
                    setPage(1);
                    setDateTo(event.target.value);
                  }}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 outline-none focus:border-[#96312a] focus:ring-2 focus:ring-[#96312a]/15"
                />
              </label>
              <label className="flex min-w-[130px] flex-col gap-1 text-xs font-medium text-slate-600">
                Registros
                <select
                  value={pageSize}
                  onChange={(event) => {
                    setPage(1);
                    setPageSize(Number(event.target.value));
                  }}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 outline-none focus:border-[#96312a] focus:ring-2 focus:ring-[#96312a]/15"
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </label>
              <button
                type="button"
                onClick={() => void fetchInvoices()}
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
                onClick={() => void fetchInvoices()}
                disabled={loading}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                Actualizar
              </button>
            </div>
          </div>
        }
        footerContent={
          <div className="flex w-full flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
              <span>
                Pagina <strong>{data.page}</strong> de{" "}
                <strong>{totalPages}</strong>
              </span>
              <span className="hidden text-slate-300 sm:inline">|</span>
              <span>
                Total backend: <strong>{data.total}</strong>
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  disabled={loading || page <= 1}
                  className="inline-flex h-8 items-center rounded-md border border-slate-300 px-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPage((current) => Math.min(totalPages, current + 1))
                  }
                  disabled={loading || page >= totalPages}
                  className="inline-flex h-8 items-center rounded-md border border-slate-300 px-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Siguiente
                </button>
              </div>
            </div>

            <div className="grid w-full grid-cols-2 gap-2 text-sm sm:grid-cols-4 lg:w-auto">
              <SummaryTile label="Cant." value={String(totals.count)} />
              <SummaryTile label="SubTotal S/" value={formatMoney(totals.subtotal)} />
              <SummaryTile label="IGV S/" value={formatMoney(totals.igv)} />
              <SummaryTile
                label="Total S/"
                value={formatMoney(totals.total)}
                highlight
              />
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
      className={`rounded-lg border px-3 py-2 sm:min-w-[130px] ${
        highlight
          ? "border-[#B23636]/25 bg-[#B23636]/10"
          : "border-slate-200 bg-slate-50"
      }`}
    >
      <p
        className={`text-xs ${
          highlight ? "text-[#B23636]/80" : "text-slate-500"
        }`}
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
