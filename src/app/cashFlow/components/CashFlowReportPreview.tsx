import { PDFViewer } from "@react-pdf/renderer";
import { CashFlowReportPdf, type CashFlowReportPdfProps } from "@/app/cashFlow/components/CashFlowReportPdf";
export default function CashFlowReportPreview({ report }: { report: CashFlowReportPdfProps }) {
  return <div className="h-[min(72vh,760px)] min-h-[420px] overflow-hidden rounded border border-slate-200 bg-white"><PDFViewer showToolbar={false} style={{ width: "100%", height: "100%" }}><CashFlowReportPdf {...report} /></PDFViewer></div>;
}
