import type { ReactNode } from "react";
import {
  CalendarDays,
  FileText,
  ReceiptText,
  RotateCcw,
  Save,
  Search,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { BackArrowButton } from "@/components/common/BackArrowButton";
import { getLocalDateISO } from "@/shared/helpers/localDate";
import { toast } from "@/shared/ui/toast";

type BillingForm = {
  series: string;
  number: string;
  issueDate: string;
  paymentMethod: "EFECTIVO" | "DEPOSITO" | "TRANSFERENCIA";
  clientName: string;
  ruc: string;
  dni: string;
  address: string;
  serviceDescription: string;
  totalAmount: number;
};

const IGV_RATE = 0.18;

const createInitialForm = (): BillingForm => ({
  series: "F001",
  number: "00000001",
  issueDate: getLocalDateISO(),
  paymentMethod: "TRANSFERENCIA",
  clientName: "",
  ruc: "",
  dni: "",
  address: "",
  serviceDescription: "PAGO DE COMISION POR SERVICIO",
  totalAmount: 0,
});

const formatMoney = (value: number) =>
  new Intl.NumberFormat("es-PE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

const toAmount = (value: string) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
};

export default function ServiceBillingPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState<BillingForm>(() => createInitialForm());

  const totals = useMemo(() => {
    const total = form.totalAmount;
    const subtotal = total / (1 + IGV_RATE);
    const igv = total - subtotal;

    return {
      subtotal,
      igv,
      total,
    };
  }, [form.totalAmount]);

  const updateForm = <K extends keyof BillingForm>(
    field: K,
    value: BillingForm[K],
  ) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const resetForm = () => {
    setForm(createInitialForm());
  };

  const emitInvoice = () => {
    const hasClientDocument = form.ruc.trim() || form.dni.trim();

    if (!form.clientName.trim()) {
      toast.error("Ingrese el cliente o razon social");
      return;
    }

    if (!hasClientDocument) {
      toast.error("Ingrese RUC o DNI del cliente");
      return;
    }

    if (!form.serviceDescription.trim()) {
      toast.error("Ingrese la descripcion del servicio");
      return;
    }

    if (form.totalAmount <= 0) {
      toast.error("Ingrese el importe del servicio");
      return;
    }

    toast.success("Factura de servicio registrada (demo)", {
      description: `FACTURA ${form.series}-${form.number} por S/ ${formatMoney(
        totals.total,
      )}`,
    });
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-1 py-1">
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <BackArrowButton />
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#96312a]/10 text-[#96312a]">
              <FileText className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-xl font-semibold text-slate-950">
                Facturar servicio
              </h1>
              <p className="text-sm text-slate-600">
                Una factura, un servicio, un importe.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => navigate("/sales/service-billing/list")}
              className="inline-flex h-10 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
              title="Ver facturas"
            >
              <ReceiptText className="h-4 w-4" />
              Ver facturas
            </button>
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex h-10 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
              title="Nuevo documento"
            >
              <RotateCcw className="h-4 w-4" />
              Nuevo
            </button>
            <button
              type="button"
              onClick={emitInvoice}
              className="inline-flex h-10 items-center gap-2 rounded-md bg-[#96312a] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#7f2823]"
              title="Emitir factura"
            >
              <Save className="h-4 w-4" />
              Emitir factura
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 p-4 sm:p-5 xl:grid-cols-[1fr_23rem]">
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_12rem]">
              <InfoCard
                icon={<FileText className="h-4 w-4" />}
                label="Comprobante"
                value={`FACTURA ${form.series}-${form.number}`}
              />
              <Field label="Emision">
                <div className="relative">
                  <CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="date"
                    value={form.issueDate}
                    onChange={(event) =>
                      updateForm("issueDate", event.target.value)
                    }
                    className="field-control pl-9"
                  />
                </div>
              </Field>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-700">
                  Cliente
                </h2>
                <button
                  type="button"
                  className="inline-flex h-8 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                  title="Buscar cliente"
                >
                  <Search className="h-3.5 w-3.5" />
                  Buscar
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                <Field label="Razon social" className="md:col-span-2">
                  <input
                    value={form.clientName}
                    onChange={(event) =>
                      updateForm("clientName", event.target.value.toUpperCase())
                    }
                    className="field-control"
                    placeholder="CLIENTE O EMPRESA"
                  />
                </Field>

                <Field label="RUC">
                  <input
                    value={form.ruc}
                    onChange={(event) => updateForm("ruc", event.target.value)}
                    className="field-control font-semibold"
                    inputMode="numeric"
                    placeholder="20123456789"
                  />
                </Field>

                <Field label="DNI">
                  <input
                    value={form.dni}
                    onChange={(event) => updateForm("dni", event.target.value)}
                    className="field-control font-semibold"
                    inputMode="numeric"
                    placeholder="Opcional"
                  />
                </Field>

                <Field label="Direccion fiscal" className="md:col-span-4">
                  <input
                    value={form.address}
                    onChange={(event) =>
                      updateForm("address", event.target.value.toUpperCase())
                    }
                    className="field-control"
                    placeholder="DIRECCION DEL CLIENTE"
                  />
                </Field>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-700">
                Servicio
              </h2>

              <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_13rem_13rem]">
                <Field label="Descripcion">
                  <input
                    value={form.serviceDescription}
                    onChange={(event) =>
                      updateForm(
                        "serviceDescription",
                        event.target.value.toUpperCase(),
                      )
                    }
                    className="field-control"
                    placeholder="DETALLE DEL SERVICIO"
                  />
                </Field>

                <Field label="Forma de pago">
                  <select
                    value={form.paymentMethod}
                    onChange={(event) =>
                      updateForm(
                        "paymentMethod",
                        event.target.value as BillingForm["paymentMethod"],
                      )
                    }
                    className="field-control"
                  >
                    <option value="TRANSFERENCIA">TRANSFERENCIA</option>
                    <option value="DEPOSITO">DEPOSITO</option>
                    <option value="EFECTIVO">EFECTIVO</option>
                  </select>
                </Field>

                <Field label="Importe total">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.totalAmount}
                    onChange={(event) =>
                      updateForm("totalAmount", toAmount(event.target.value))
                    }
                    className="field-control text-right text-base font-bold"
                    placeholder="0.00"
                  />
                </Field>
              </div>
            </div>
          </div>

          <aside className="rounded-lg border border-slate-200 bg-slate-950 p-4 text-white shadow-sm">
            <div className="mb-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Total a facturar
              </p>
              <p className="mt-1 text-4xl font-bold">
                S/ {formatMoney(totals.total)}
              </p>
            </div>

            <div className="space-y-2">
              <TotalRow label="Sub total" value={totals.subtotal} />
              <TotalRow label="IGV 18%" value={totals.igv} />
              <TotalRow label="Descuento" value={0} />
            </div>

            <div className="mt-5 rounded-md bg-white/10 p-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium text-slate-200">
                  Comprobante
                </span>
                <span className="text-sm font-bold">
                  {form.series}-{form.number}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className="text-sm font-medium text-slate-200">Pago</span>
                <span className="text-sm font-bold">{form.paymentMethod}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={emitInvoice}
              className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-white text-sm font-bold text-slate-950 transition-colors hover:bg-slate-100"
            >
              <Save className="h-4 w-4" />
              Emitir factura
            </button>
          </aside>
        </div>
      </section>

      <style>{`
        .field-control {
          width: 100%;
          height: 2.625rem;
          border-radius: 0.375rem;
          border: 1px solid #cbd5e1;
          background: #fff;
          padding: 0 0.75rem;
          font-size: 0.875rem;
          color: #0f172a;
          outline: none;
          transition:
            border-color 140ms ease,
            box-shadow 140ms ease;
        }

        .field-control:focus {
          border-color: #96312a;
          box-shadow: 0 0 0 3px rgba(150, 49, 42, 0.12);
        }
      `}</style>
    </div>
  );
}

function Field({
  label,
  className = "",
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={`min-w-0 space-y-1 ${className}`}>
      <span className="block truncate text-xs font-semibold uppercase tracking-wide text-slate-600">
        {label}
      </span>
      {children}
    </label>
  );
}

function InfoCard({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex min-h-[4.25rem] items-center gap-3 rounded-lg border border-slate-200 bg-white px-4">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#96312a]/10 text-[#96312a]">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {label}
        </p>
        <p className="truncate text-base font-bold text-slate-950">{value}</p>
      </div>
    </div>
  );
}

function TotalRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-md bg-white/5 px-3 py-2">
      <span className="text-sm text-slate-300">{label}</span>
      <span className="text-sm font-bold text-white">
        S/ {formatMoney(value)}
      </span>
    </div>
  );
}
