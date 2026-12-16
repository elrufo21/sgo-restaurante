const DEFAULT_API_BASE_URL = import.meta.env.PROD
  ? "https://api-restaurante-sgo.somee.com/api/v1"
  : "http://localhost:5000/api/v1";

const rawApiBaseUrl =
  String(import.meta.env.VITE_API_BASE_URL ?? DEFAULT_API_BASE_URL).trim() ||
  DEFAULT_API_BASE_URL;

export const API_BASE_URL = rawApiBaseUrl.replace(/\/+$/, "");
if (import.meta.env.PROD && !String(import.meta.env.VITE_API_BASE_URL ?? "").trim()) {
  console.warn(
    "VITE_API_BASE_URL no está configurada en producción. Se usará la URL de Somee."
  );
}

export const buildApiUrl = (path: string) => {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
};

export const PASSWORD_EXPIRATION_LOCK_ENABLED =
  String(import.meta.env.VITE_PASSWORD_EXPIRATION_LOCK_ENABLED ?? "true").toLowerCase() !==
  "false";

export const ENDPOINTS = {
  personal: "/Personal",
  personalList: "/Personal/list",
  personalRegister: "/Personal/registerpersonal",

  categoriaRegister: "/Linea/registerlinea",
  categoriaById: (id: number | string) => `/Linea/${id}`,

  areaRegister: "/Area/registerarea",
  areaById: (id: number | string) => `/Area/${id}`,

  maquinaRegister: "/Maquina/registermaquina",
  maquinaById: (id: number | string) => `/Maquina/${id}`,
} as const;

export const FEATURE_FLAGS = {
  richToasts: true,
};
