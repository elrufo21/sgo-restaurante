import { useEffect, useRef, useState } from "react";
import { Download, Printer } from "lucide-react";
import type { TicketDocumentProps } from "@/components/Ticket";
import { generateSaleNotePdf } from "@/app/pos/pages/generateSaleNotePdf";
import { toast } from "@/shared/ui/toast";
import { printWithAgent } from "@/shared/helpers/printWithAgent";

export default function SaleNotePdfPanel({ ticket }: { ticket: TicketDocumentProps }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [frameReady, setFrameReady] = useState(false);
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl = "";
    setLoading(true);
    setFrameReady(false);
    setError("");
    setUrl("");
    void generateSaleNotePdf(ticket).then((blob) => {
      if (!active) return;
      createdUrl = URL.createObjectURL(blob);
      setUrl(createdUrl);
    }).catch(() => {
      if (active) setError("No se pudo generar el PDF. Intenta nuevamente.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [ticket]);

  const printPdf = async () => {
    try {
      setPrinting(true);
      await printWithAgent(await generateSaleNotePdf(ticket), "comprobante");
      toast.success("Comprobante enviado a la impresora por el agente.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo imprimir."); }
    finally { setPrinting(false); }
  };

  const fileName = `${String(ticket.documentNumber || `nota-${ticket.noteId}`).replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`;
  return (
    <section aria-label="PDF de la nota" className="space-y-3 rounded-lg border border-slate-200 bg-white p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">Copia de consulta de la venta</p>
        <div className="flex gap-2">
          <a href={url || undefined} download={fileName} aria-disabled={!url} onClick={(event) => { if (!url) event.preventDefault(); }} className={`inline-flex h-10 items-center gap-2 rounded-md border border-slate-300 px-3 text-sm font-medium text-slate-700 ${url ? "hover:bg-slate-50" : "pointer-events-none opacity-50"}`}><Download size={16} /> Descargar</a>
          <button type="button" disabled={!url || !frameReady || printing} onClick={() => void printPdf()} className="inline-flex h-10 items-center gap-2 rounded-md bg-slate-800 px-3 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"><Printer size={16} /> {printing ? "Enviando..." : "Imprimir"}</button>
        </div>
      </div>
      {loading && <p role="status" className="p-4 text-sm text-slate-600">Generando PDF...</p>}
      {error && <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {url && <iframe ref={frame} onLoad={() => setFrameReady(true)} title="Vista previa del PDF de la nota" src={`${url}#toolbar=0`} className="h-[70dvh] min-h-[25rem] w-full rounded border border-slate-200" />}
    </section>
  );
}
