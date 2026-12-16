import { apiRequest } from "@/shared/helpers/apiRequest";
import { buildApiUrl } from "@/shared/config/api";

export type TicketCompany = { companyName: string; companyRuc: string; companyAddress: string; companyDistrict: string; companyPhone: string };

export async function loadTicketCompany(): Promise<TicketCompany> {
  const response = await apiRequest<unknown>({ url: buildApiUrl("/Nota/empresa-comprobante"), method: "GET" });
  if (!response || typeof response !== "object" || "isAxiosError" in response) throw new Error("No se pudieron obtener los datos de la empresa para el comprobante.");
  const company = response as Record<string, unknown>;
  const text = (value: unknown) => String(value ?? "").trim();
  const result = { companyName: text(company.razonSocial), companyRuc: text(company.ruc), companyAddress: text(company.direccion), companyDistrict: text(company.ubigeo), companyPhone: text(company.telefono) };
  if (!/^\d{11}$/.test(result.companyRuc) || !result.companyName || !result.companyAddress)
    throw new Error("La empresa no tiene RUC, razón social o dirección válidos para el comprobante.");
  return result;
}
