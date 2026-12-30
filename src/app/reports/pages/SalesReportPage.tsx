import { useState } from "react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { useQuery } from "@tanstack/react-query";
import { BarChart } from "@mui/x-charts/BarChart";
import { LineChart, MarkElement, type MarkElementProps } from "@mui/x-charts/LineChart";
import Alert from "@mui/material/Alert";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import { Search } from "lucide-react";
import { HookFormInput } from "@/components/forms/HookFormInput";
import { useAuthStore } from "@/app/auth/store/auth.store";
import { buildApiUrl } from "@/shared/config/api";
import { apiRequest } from "@/shared/helpers/apiRequest";

type MonthSale = { month: number; monthName: string; total: number };
type SalesReport = { year: number; total: number; months: MonthSale[] };
type Filter = { year: string };
type ChartType = "bar" | "line";
const currentYear = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Lima", year: "numeric" }).format(new Date()));
const currency = new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" });
const axisCurrency = new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN", maximumFractionDigits: 0 });
const formatCurrency = (value: number) => currency.format(value);

async function fetchReport(year: number): Promise<SalesReport> {
  const response = await apiRequest<unknown>({ url: buildApiUrl(`/reporte-ventas/mensual?year=${year}`) });
  if (!response || typeof response !== "object" || !("year" in response) || !("months" in response) || !("total" in response)) throw new Error("No se pudo cargar el reporte de ventas.");
  const report = response as SalesReport;
  if (report.year !== year || !Array.isArray(report.months) || report.months.length !== 12 || report.months.some((month) => !Number.isFinite(Number(month.total)))) throw new Error("El reporte de ventas no tiene el formato esperado.");
  return report;
}

export default function SalesReportPage() {
  const form = useForm<Filter>({ defaultValues: { year: String(currentYear) } });
  const year = useWatch({ control: form.control, name: "year" });
  const companyId = useAuthStore((state) => state.user?.companyId);
  const [chartType, setChartType] = useState<ChartType>("bar");
  const validYear = /^\d{4}$/.test(year) && Number(year) >= 1753 && Number(year) <= currentYear;
  const report = useQuery({ queryKey: ["sales-report", companyId, Number(year)], queryFn: () => fetchReport(Number(year)), enabled: validYear && Boolean(companyId) });
  const visible = validYear && report.data?.year === Number(year) ? report.data : undefined;
  const chartMax = Math.max(...(visible?.months.map((month) => Number(month.total)) ?? [0])) * 1.15 || 1;
  const ValueLabelMark = (props: MarkElementProps) => <g>
    <MarkElement {...props} />
    <text x={props.x} y={props.y} dy={-10} textAnchor="middle" fontSize={10} fontWeight={600} fill="#334155" pointerEvents="none">{formatCurrency(Number(visible?.months[props.dataIndex]?.total ?? 0))}</text>
  </g>;

  return <div className="space-y-3 p-2 sm:p-4">
    <Paper variant="outlined" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <FormProvider {...form}>
          <form onSubmit={form.handleSubmit(() => { if (validYear) void report.refetch(); })} className="flex flex-wrap items-center gap-3">
            <div className="w-28"><HookFormInput<Filter> name="year" label="Año" type="number" min="1753" max={currentYear} step="1" aria-label="Año del reporte" /></div>
            <IconButton type="submit" aria-label="Consultar reporte de ventas" title="Consultar reporte de ventas" disabled={!validYear || report.isFetching} color="primary" className="h-10 w-10"><Search size={20} /></IconButton>
          </form>
        </FormProvider>
        <ToggleButtonGroup aria-label="Tipo de gráfica" exclusive size="small" value={chartType} onChange={(_, value: ChartType | null) => { if (value) setChartType(value); }}>
          <ToggleButton value="bar" aria-label="Columnas">Columnas</ToggleButton>
          <ToggleButton value="line" aria-label="Líneas">Líneas</ToggleButton>
        </ToggleButtonGroup>
      </div>
      {visible && <div className="flex items-baseline gap-3 border-l border-slate-200 pl-4"><span className="text-sm text-slate-600">Total {visible.year}</span><span className="text-xl font-semibold tabular-nums text-slate-900">{formatCurrency(visible.total)}</span></div>}
    </Paper>
    {!validYear ? <Alert severity="info">Ingresa un año entre 1753 y {currentYear}.</Alert> : report.isLoading ? <div className="flex justify-center py-16" role="status" aria-label="Cargando reporte"><CircularProgress /></div> : report.isError ? <Alert severity="error">{report.error instanceof Error ? report.error.message : "Error al consultar las ventas."}</Alert> : visible ? <Paper variant="outlined" className="overflow-x-auto p-3 sm:p-5">
      {visible.months.every((month) => Number(month.total) === 0) && <Alert severity="info" className="mb-3">No hay ventas canceladas para el año seleccionado.</Alert>}
      <div className="min-w-[680px]">
        {chartType === "bar" ? <BarChart dataset={visible.months} xAxis={[{ scaleType: "band", dataKey: "monthName", label: "Mes" }]} yAxis={[{ width: 120, max: chartMax, valueFormatter: (value: number) => axisCurrency.format(value) }]} series={[{ dataKey: "total", label: "Ventas", barLabel: (item) => formatCurrency(Number(item.value ?? 0)), barLabelPlacement: "outside", valueFormatter: (value) => formatCurrency(value ?? 0) }]} height={440} margin={{ left: 140, right: 24, top: 24, bottom: 48 }} />
        : <LineChart dataset={visible.months} xAxis={[{ scaleType: "point", dataKey: "monthName", label: "Mes" }]} yAxis={[{ width: 120, max: chartMax, valueFormatter: (value: number) => axisCurrency.format(value) }]} series={[{ dataKey: "total", label: "Ventas", showMark: true, valueFormatter: (value) => formatCurrency(value ?? 0) }]} slots={{ mark: ValueLabelMark }} height={440} margin={{ left: 140, right: 85, top: 24, bottom: 48 }} />}
      </div>
    </Paper> : null}
  </div>;
}
