import DataTable from "@/components/DataTable";
import { getLocalDateISO } from "@/shared/helpers/localDate";
import { toast } from "@/shared/ui/toast";
import { useOrderNoteStore } from "@/app/orderNotes/store/orderNote.store";
import type { OrderNote } from "@/app/orderNotes/types/orderNote";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { esES } from "@mui/x-date-pickers/locales";
import { createColumnHelper } from "@tanstack/react-table";
import dayjs, { type Dayjs } from "dayjs";
import "dayjs/locale/es";
import { FileSpreadsheet, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";

const columnHelper = createColumnHelper<OrderNote>();

const parseAmount = (value: unknown): number => {
  const raw = String(value ?? "").trim();
  if (!raw) return 0;

  const normalized = raw.replace(/[^\d,.-]/g, "");
  if (!normalized) return 0;

  const hasComma = normalized.includes(",");
  const hasDot = normalized.includes(".");

  let sanitized = normalized;
  if (hasComma && hasDot) {
    const lastComma = normalized.lastIndexOf(",");
    const lastDot = normalized.lastIndexOf(".");
    sanitized =
      lastComma > lastDot
        ? normalized.replace(/\./g, "").replace(",", ".")
        : normalized.replace(/,/g, "");
  } else if (hasComma) {
    sanitized = normalized.replace(",", ".");
  }

  const parsed = Number(sanitized);
  return Number.isFinite(parsed) ? parsed : 0;
};

const formatAmount = (value: number) =>
  value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const OrderNotesList = () => {
  const navigate = useNavigate();
  const { notes, fetchNotes, loading } = useOrderNoteStore();
  const [filteredNotes, setFilteredNotes] = useState<OrderNote[]>([]);
  const initialDate = useMemo(() => getLocalDateISO(), []);
  const [fechaInicio, setFechaInicio] = useState(initialDate);
  const [fechaFin, setFechaFin] = useState(initialDate);
  const fechaInicioRef = useRef(fechaInicio);
  const fechaFinRef = useRef(fechaFin);
  const endDateAcceptedRef = useRef(false);
  const lastFetchedRangeRef = useRef<{ from: string; to: string } | null>({
    from: initialDate,
    to: initialDate,
  });

  useEffect(() => {
    fechaInicioRef.current = fechaInicio;
  }, [fechaInicio]);

  useEffect(() => {
    fechaFinRef.current = fechaFin;
  }, [fechaFin]);

  const requestNotesByRange = useCallback(
    (fromValue: string, toValue: string) => {
      const from = String(fromValue ?? "").trim();
      const to = String(toValue ?? "").trim();

      if (!from || !to) {
        toast.error("Debes seleccionar fecha inicio y fecha fin.");
        return false;
      }

      if (from > to) {
        toast.error("La fecha inicio no puede ser mayor que la fecha fin.");
        return false;
      }

      void fetchNotes({ fechaInicio: from, fechaFin: to });
      lastFetchedRangeRef.current = { from, to };
      return true;
    },
    [fetchNotes],
  );

  useEffect(() => {
    requestNotesByRange(initialDate, initialDate);
  }, [initialDate, requestNotesByRange]);

  const handleSearch = useCallback(() => {
    requestNotesByRange(fechaInicio, fechaFin);
  }, [fechaFin, fechaInicio, requestNotesByRange]);

  const parsePickerDate = useCallback((value: Dayjs | null) => {
    const formatted = value?.format("YYYY-MM-DD") ?? "";
    return formatted.trim();
  }, []);

  const handleExportExcel = useCallback(async () => {
    if (!filteredNotes.length) {
      toast.info("No hay datos para exportar.");
      return;
    }
    try {
      const { Workbook } = await import("exceljs");
      const workbook = new Workbook();
      const sheet = workbook.addWorksheet("Ventas");
      sheet.columns = [
        { header: "ID Nota", key: "notaId", width: 14 },
        { header: "Documento", key: "documento", width: 24 },
        { header: "Número", key: "numeroDocumento", width: 20 },
        { header: "Fecha", key: "fecha", width: 18 },
        { header: "Cliente", key: "cliente", width: 35 },
        { header: "Teléfono", key: "telefonoCliente", width: 18 },
        { header: "Forma Pago", key: "formaPago", width: 18 },
        { header: "Total", key: "total", width: 16 },
        { header: "Saldo", key: "saldo", width: 16 },
        { header: "Usuario", key: "usuario", width: 20 },
        { header: "Estado", key: "estado", width: 18 },
      ];
      filteredNotes.forEach((note) => {
        sheet.addRow({
          ...note,
          total: parseAmount(note.total),
          saldo: parseAmount(note.saldo),
        });
      });
      sheet.getRow(1).font = { bold: true };
      sheet.getColumn("total").numFmt = "#,##0.00";
      sheet.getColumn("saldo").numFmt = "#,##0.00";
      const bytes = await workbook.xlsx.writeBuffer();
      const url = URL.createObjectURL(new Blob([bytes], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `ventas_${fechaInicio}_${fechaFin}.xlsx`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1200);
    } catch {
      toast.error("No se pudo exportar el archivo.");
    }
  }, [fechaFin, fechaInicio, filteredNotes]);

  const solesTotals = useMemo(() => {
    const totals = filteredNotes.reduce(
      (acc, note) => {
        const status = String(note.estado ?? "").toUpperCase();
        if (status.includes("ANULAD") || status.includes("BAJA")) return acc;
        const amount = parseAmount(note.total);
        const formaPago = String(note.formaPago ?? "").toUpperCase();
        const isCash =
          formaPago.includes("EFECT") || formaPago.includes("CONTADO");
        const isNonCash = /TARJETA|YAPE|DEPOSITO|DEPÓSITO|TRANSFERENCIA/.test(formaPago);

        if (isCash && isNonCash && note.efectivo && parseAmount(note.efectivo) > 0 && parseAmount(note.efectivo) < amount) {
          const cash = parseAmount(note.efectivo);
          acc.efectivo += cash;
          acc.depTarYape += amount - cash;
        } else if (isCash) {
          acc.efectivo += amount;
        } else if (isNonCash) {
          acc.depTarYape += amount;
        }
        acc.total += amount;
        return acc;
      },
      { efectivo: 0, depTarYape: 0, total: 0 },
    );

    return {
      efectivo: totals.efectivo,
      depTarYape: totals.depTarYape,
      total: totals.total,
    };
  }, [filteredNotes]);

  const columns = useMemo(
    () => [
      columnHelper.display({
        id: "ver",
        header: "Ver",
        cell: ({ row }) => {
          const noteId = row.original.notaId;
          return (
            <button
              type="button"
              className="text-sm font-medium text-blue-600 hover:underline"
              onClick={() => navigate(`/sales/order_notes/${noteId}/view`)}
            >
              Ver
            </button>
          );
        },
      }),
      columnHelper.accessor("notaId", {
        header: "ID Nota",
        cell: (info) => info.getValue(),
      }),
      columnHelper.accessor("documento", {
        header: "Documento",
        cell: (info) => info.getValue(),
      }),
      columnHelper.accessor("numeroDocumento", {
        header: "Número",
        cell: (info) => info.getValue(),
      }),
      columnHelper.accessor("fecha", {
        header: "Fecha",
        cell: (info) => info.getValue(),
      }),
      columnHelper.accessor("cliente", {
        header: "Cliente",
        cell: (info) => info.getValue(),
      }),
      columnHelper.accessor("telefonoCliente", {
        header: "Teléfono",
        cell: (info) => info.getValue(),
      }),
      columnHelper.accessor("formaPago", {
        header: "Forma Pago",
        cell: (info) => info.getValue(),
      }),
      columnHelper.accessor("total", {
        header: "Total",
        cell: (info) => info.getValue(),
        meta: { tdClassName: "text-right" },
      }),
      // Columna Saldo desactivada temporalmente.
      // columnHelper.accessor("saldo", {
      //   header: "Saldo",
      //   cell: (info) => info.getValue(),
      //   meta: { tdClassName: "text-right" },
      // }),
      columnHelper.accessor("usuario", {
        header: "Usuario",
        cell: (info) => info.getValue(),
      }),
      columnHelper.accessor("estado", {
        header: "Estado",
        cell: (info) => {
          const value = info.getValue();
          const normalized = String(value).toUpperCase();
          const stateClass =
            normalized.includes("ANULAD") || normalized.includes("BAJA")
              ? "bg-red-100 text-red-700 border-red-200"
              : normalized === "PENDIENTE"
              ? "bg-amber-100 text-amber-700 border-amber-200"
              : "bg-emerald-100 text-emerald-700 border-emerald-200";
          return (
            <span
              className={`inline-flex rounded-full border px-2 py-1 text-xs font-semibold ${stateClass}`}
            >
              {value}
            </span>
          );
        },
      }),
    ],
    [navigate],
  );

  return (
    <div className="p-3 sm:p-4">
      <DataTable
        columns={columns}
        data={notes}
        onFilteredDataChange={setFilteredNotes}
        initialPageSize={50}
        isLoading={loading}
        filterKeys={["notaId", "cliente", "telefonoCliente", "numeroDocumento", "estado", "fecha", "documento"]}
        renderFilters={
          <LocalizationProvider
            dateAdapter={AdapterDayjs}
            adapterLocale="es"
            localeText={
              esES.components.MuiLocalizationProvider.defaultProps.localeText
            }
          >
            <div className="flex w-full flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2 xl:w-auto">
              <label className="flex min-w-[160px] flex-col gap-1 text-xs text-slate-600">
                Fecha Inicio
                <DatePicker
                  format="DD/MM/YY"
                  value={fechaInicio ? dayjs(fechaInicio) : null}
                  onChange={(value) => {
                    setFechaInicio(parsePickerDate(value));
                  }}
                  slotProps={{
                    textField: {
                      size: "small",
                      sx: {
                        width: "100%",
                        "& .MuiOutlinedInput-root": {
                          height: 44,
                          borderRadius: "0.5rem",
                          backgroundColor: "#ffffff",
                        },
                      },
                    },
                  }}
                />
              </label>

              <label className="flex min-w-[160px] flex-col gap-1 text-xs text-slate-600">
                Fecha Fin
                <DatePicker
                  format="DD/MM/YY"
                  value={fechaFin ? dayjs(fechaFin) : null}
                  onOpen={() => {
                    endDateAcceptedRef.current = false;
                  }}
                  onChange={(value) => {
                    setFechaFin(parsePickerDate(value));
                  }}
                  onAccept={(value) => {
                    const nextValue = parsePickerDate(value);
                    endDateAcceptedRef.current = true;
                    setFechaFin(nextValue);
                    requestNotesByRange(fechaInicioRef.current, nextValue);
                  }}
                  onClose={() => {
                    if (endDateAcceptedRef.current) {
                      endDateAcceptedRef.current = false;
                      return;
                    }

                    const currentStart = fechaInicioRef.current;
                    const currentEnd = fechaFinRef.current;
                    const lastRange = lastFetchedRangeRef.current;
                    const mustFetch =
                      !lastRange ||
                      lastRange.from !== currentStart ||
                      lastRange.to !== currentEnd;

                    if (mustFetch) {
                      requestNotesByRange(currentStart, currentEnd);
                    }
                  }}
                  slotProps={{
                    textField: {
                      size: "small",
                      sx: {
                        width: "100%",
                        "& .MuiOutlinedInput-root": {
                          height: 44,
                          borderRadius: "0.5rem",
                          backgroundColor: "#ffffff",
                        },
                      },
                    },
                  }}
                />
              </label>

              <div className="relative group">
                <button
                  type="button"
                  onClick={handleSearch}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-slate-800 text-white transition-colors hover:bg-slate-700"
                  aria-label="Buscar"
                >
                  <Search className="h-4 w-4" />
                </button>
                <span className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 rounded-md bg-slate-900 px-2 py-1 text-xs font-medium text-white opacity-0 shadow transition-opacity group-hover:opacity-100">
                  Buscar
                </span>
              </div>

              <div className="relative group">
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600 text-white transition-colors hover:bg-emerald-700"
                  aria-label="Exportar a Excel"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                </button>
                <span className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 rounded-md bg-slate-900 px-2 py-1 text-xs font-medium text-white opacity-0 shadow transition-opacity group-hover:opacity-100">
                  Excel
                </span>
              </div>
            </div>
          </LocalizationProvider>
        }
        footerContent={
          <div className="flex justify-end">
            <div className="grid w-full max-w-3xl grid-cols-1 overflow-hidden rounded-xl border border-slate-200 bg-white sm:grid-cols-3">
              <div className="border-b border-slate-200 px-4 py-3 text-right sm:border-b-0 sm:border-r">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  EFECTIVO
                </p>
                <p className="text-xl font-semibold text-slate-800">
                  {formatAmount(solesTotals.efectivo)}
                </p>
              </div>

              <div className="border-b border-slate-200 px-4 py-3 text-right sm:border-b-0 sm:border-r">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  DEP/TAR/YAPE
                </p>
                <p className="text-xl font-semibold text-slate-800">
                  {formatAmount(solesTotals.depTarYape)}
                </p>
              </div>

              <div className="px-4 py-3 text-right">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  TOTAL
                </p>
                <p className="text-xl font-semibold text-slate-900">
                  {formatAmount(solesTotals.total)}
                </p>
              </div>
            </div>
          </div>
        }
      />
    </div>
  );
};

export default OrderNotesList;
