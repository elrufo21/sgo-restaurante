import { apiRequest } from "@/shared/helpers/apiRequest";

/** Carga todas las páginas de un endpoint que devuelve arreglos. */
export async function fetchAllPages<T>(url: string): Promise<T[]> {
  const result: T[] = [];
  const separator = url.includes("?") ? "&" : "?";
  for (let page = 1; ; page += 1) {
    const response = await apiRequest<T[]>({
      url: `${url}${separator}page=${page}&pageSize=100`,
      method: "GET",
    });
    if (!Array.isArray(response)) throw new Error("No se pudieron cargar todos los registros.");
    result.push(...response);
    if (response.length < 100) return result;
  }
}
