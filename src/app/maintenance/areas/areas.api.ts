import type { Area } from "@/app/maintenance/types/maintenance";
import { apiRequest } from "@/shared/helpers/apiRequest";
import { buildApiUrl } from "@/shared/config/api";

export const areasQueryKey = ["areas"] as const;

type AreaApiResponse = {
  areaId: number;
  areaNombre: string;
};

export const fetchAreasApi = async (): Promise<Area[]> => {
  const items: Area[] = [];
  for (let page = 1; ; page += 1) {
    const response = await apiRequest<AreaApiResponse[]>({
      url: buildApiUrl(`/Area/list?page=${page}&pageSize=100`),
      method: "GET",
    });
    if (!Array.isArray(response)) throw new Error("No se pudieron cargar las áreas.");
    items.push(...response.map((item: any) => ({
      id: item.id ?? item.areaId,
      area: item.nombre ?? item.areaNombre ?? "",
    })));
    if (response.length < 100) return items;
  }
};
