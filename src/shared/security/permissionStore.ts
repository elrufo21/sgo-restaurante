import { create } from "zustand";
import { API_BASE_URL } from "@/shared/config/api";
import { apiRequest } from "@/shared/helpers/apiRequest";

type PermissionState = {
  token: string | null;
  loading: boolean;
  error: boolean;
  permissions: string[];
  initialView: string | null;
  load: (token: string) => Promise<void>;
};

export const usePermissionStore = create<PermissionState>((set, get) => ({
  token: null, loading: false, error: false, permissions: [], initialView: null,
  load: async (token) => {
    if (get().token === token && (get().loading || !get().error)) return;
    set({ token, loading: true, error: false, permissions: [], initialView: null });
    const result = await apiRequest<unknown>({ url: `${API_BASE_URL}/Permisos/mis-permisos`, fallback: null });
    if (get().token !== token) return;
    if (!result || typeof result !== "object" || !("permisos" in result) || !Array.isArray(result.permisos)) {
      set({ loading: false, error: true, permissions: [] });
      return;
    }
    set({ loading: false, error: false, permissions: result.permisos.filter((x): x is string => typeof x === "string"), initialView: "vistaInicial" in result && typeof result.vistaInicial === "string" ? result.vistaInicial : null });
  },
}));
