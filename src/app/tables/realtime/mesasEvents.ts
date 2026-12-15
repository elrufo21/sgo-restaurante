export const mesasClientId = globalThis.crypto?.randomUUID?.() ??
  `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export type MesasEvent = { mesas?: number[]; estado?: string | null; origen?: string };
export const MESAS_CHANGED_EVENT = "sgo:mesas-actualizadas";
