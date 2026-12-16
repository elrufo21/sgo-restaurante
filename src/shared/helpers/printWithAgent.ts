import { apiRequest } from "@/shared/helpers/apiRequest";
import { buildApiUrl } from "@/shared/config/api";

export async function printWithAgent(blob: Blob, type: "comprobante" | "despacho" | "reporte") {
  const data = new FormData();
  data.append("file", blob, "documento.pdf");
  data.append("tipo", type);
  const result = await apiRequest<unknown, FormData>({ url: buildApiUrl("/print-agent/imprimir"), method: "POST", data, config: { timeout: 100000 } });
  if (result && typeof result === "object" && "ok" in result && result.ok === true) return;
  const error = result as { response?: { data?: { mensaje?: string } } } | null;
  throw new Error(error?.response?.data?.mensaje || "No se confirmó la impresión. Revisa la impresora antes de reintentar.");
}
