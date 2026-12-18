import type { Category } from "@/app/maintenance/types/maintenance";
import { apiRequest } from "@/shared/helpers/apiRequest";
import { buildApiUrl } from "@/shared/config/api";

export const categoriesQueryKey = ["categories"] as const;

export const fetchCategoriesApi = async (): Promise<Category[]> => {
  const items: Category[] = [];
  for (let page = 1; ; page += 1) {
    const response = await apiRequest<Category[]>({
      url: buildApiUrl(`/Linea/list?page=${page}&pageSize=100`),
      method: "GET",
    });
    if (!Array.isArray(response)) throw new Error("No se pudieron cargar las categorías.");
    items.push(...response);
    if (response.length < 100) return items;
  }
};
