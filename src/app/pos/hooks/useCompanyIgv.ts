import { useEffect, useState } from "react";
import { apiRequest } from "@/shared/helpers/apiRequest";
import { buildApiUrl } from "@/shared/config/api";
import { useAuthStore } from "@/app/auth/store/auth.store";

export function useCompanyIgv() {
  const companyId = useAuthStore((s) => s.user?.companyId);
  const [tasa, setTasa] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    setTasa(null);
    if (!companyId) return;
    void apiRequest<unknown>({ url: buildApiUrl("/Nota/tasa-igv") }).then((result) => {
      if (!active || !result || typeof result !== "object" || !("porcentajeIgv" in result)) return;
      const n = Number(result.porcentajeIgv);
      if (Number.isFinite(n) && n > 0 && n <= 100) setTasa(n);
    });
    return () => { active = false; };
  }, [companyId]);
  return tasa;
}
