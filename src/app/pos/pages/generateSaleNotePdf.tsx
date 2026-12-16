import { pdf } from "@react-pdf/renderer";
import TicketDocument, { type TicketDocumentProps } from "@/components/Ticket";
import { generateTicketQrBase64 } from "@/components/ticketQr";
import { loadTicketCompany } from "@/app/pos/pages/ticketCompany";

export const generateSaleNotePdf = async (ticket: TicketDocumentProps) => {
  const company = await loadTicketCompany();
  const [series, number] = String(ticket.documentNumber ?? "").split("-");
  const date = ticket.emissionDate ? new Date(ticket.emissionDate) : null;
  const docType = ticket.docType === "factura" ? "01" : ticket.docType === "boleta" ? "03" : "";
  const clientId = String(ticket.clientId ?? "").trim();
  const clientType = /^\d{11}$/.test(clientId) ? "6" : /^\d{8}$/.test(clientId) ? "1" : "0";
  let qr = "";
  if (!ticket.consultationCopy && docType && series && number && date && !Number.isNaN(date.getTime()) && ticket.summary) {
    const issued = date.toLocaleDateString("es-PE", { day: "2-digit", month: "2-digit", year: "numeric" });
    qr = await generateTicketQrBase64([company.companyRuc, docType, series, number, Number(ticket.summary.igv ?? 0).toFixed(2), Number(ticket.summary.total ?? 0).toFixed(2), issued, clientType, clientId].join("|"));
  }
  return pdf(<TicketDocument {...ticket} {...company} preGeneratedQrBase64={qr} />).toBlob();
};

