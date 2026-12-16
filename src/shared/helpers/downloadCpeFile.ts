import { apiRequest } from "@/shared/helpers/apiRequest";
import { buildApiUrl } from "@/shared/config/api";

export async function downloadCpeFile(path: string, filename: string): Promise<void> {
  const result = await apiRequest<unknown>({ url: buildApiUrl(path), config: { responseType: "blob" } });
  if (!(result instanceof Blob) || result.size === 0) throw new Error("El archivo todavía no está disponible.");
  const objectUrl = URL.createObjectURL(result);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
