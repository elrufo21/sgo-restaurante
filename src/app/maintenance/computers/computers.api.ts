import type { Computer } from "@/app/maintenance/types/maintenance";
import { fetchAllPages } from "@/shared/helpers/fetchAllPages";
import { buildApiUrl } from "@/shared/config/api";

export const computersQueryKey = ["computers"] as const;

type ComputerApiResponse = {
  idMaquina?: number;
  nombreMaquina?: string;
  registro?: string;
  serieFactura?: string;
  serieNC?: string;
  serieBoleta?: string;
  tiketera?: string;
};

export const fetchComputersApi = async (): Promise<Computer[]> => {
  const response = await fetchAllPages<ComputerApiResponse>(buildApiUrl("/Maquina/list"));

  return (
    response.map((item) => ({
      id: item.idMaquina ?? 0,
      maquina: item.nombreMaquina ?? "",
      registro: item.registro ?? "",
      serieFactura: item.serieFactura ?? "",
      serieNc: (item as any).serieNc ?? item.serieNC ?? "",
      serieBoleta: item.serieBoleta ?? "",
      ticketera: (item as any).ticketera ?? item.tiketera ?? "",
      areaId: 0,
    }))
  );
};
