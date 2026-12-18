import { create } from "zustand";
import { persist } from "zustand/middleware";
import { API_BASE_URL } from "@/shared/config/api";
import { apiRequest } from "@/shared/helpers/apiRequest";
import type {
  RestaurantTable,
  TableOrder,
  TableOrderPayment,
  TableReservation,
  TableStatus,
} from "@/app/tables/types/table";

interface TablesState {
  tables: RestaurantTable[];
  loading: boolean;
  fetchTables: (params?: { page?: number; pageSize?: number }) => Promise<boolean>;
  setTableStatus: (tableId: number, status: TableStatus) => void;
  combineTables: (tableId: number, targetTableIds: number[]) => void;
  clearCombination: (tableId: number) => void;
  createTablesBatch: (payload: {
    zone: string;
    prefix: string;
    startNumber: number;
    quantity: number;
    status: TableStatus;
    padLength?: number;
  }) => { created: number; skipped: number; codes: string[] };
  deleteTable: (tableId: number) => void;
  saveReservation: (
    tableId: number,
    payload: Omit<TableReservation, "notes"> & { notes?: string },
  ) => void;
  clearReservation: (tableId: number) => void;
  saveOrder: (tableId: number, payload: TableOrder) => void;
  moveOrder: (fromTableId: number, toTableId: number) => boolean;
  clearOrder: (tableId: number) => void;
  releaseTable: (tableId: number) => void;
  resetTables: () => void;
}

interface ApiMesaItem {
  idMesa?: unknown;
  nroMesa?: unknown;
  capacidad?: unknown;
  ubicacion?: unknown;
  estado?: unknown;
}

const nowIso = () => new Date().toISOString();
const tablesBaseUrl = `${API_BASE_URL}/Mesa`;

const isAxiosLikeError = (value: unknown): boolean => {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return Boolean(record.isAxiosError) || ("response" in record && "config" in record);
};

const toPositiveInt = (value: unknown, fallback = 0) => {
  const numeric =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value)
        : NaN;
  const parsed = Math.trunc(numeric);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const normalizeText = (value: unknown, fallback = "") => {
  const normalized = String(value ?? "").trim();
  return normalized || fallback;
};

const toTableStatus = (value: unknown): TableStatus => {
  const normalized = normalizeText(value).toUpperCase();

  if (["OCUPADO", "OCUPADA"].includes(normalized)) return "OCUPADA";
  if (["RESERVADO", "RESERVADA"].includes(normalized)) return "RESERVADA";
  return "DISPONIBLE";
};

const fallbackTableCode = (id: number) => `M${String(id).padStart(2, "0")}`;

const extractMesaList = (payload: unknown): ApiMesaItem[] => {
  if (Array.isArray(payload)) return payload as ApiMesaItem[];
  if (!payload || typeof payload !== "object") return [];

  const arrayCandidate = Object.values(payload as Record<string, unknown>).find(
    Array.isArray,
  );
  return Array.isArray(arrayCandidate) ? (arrayCandidate as ApiMesaItem[]) : [];
};

const mapApiMesaToTable = (item: ApiMesaItem): RestaurantTable | null => {
  const id = toPositiveInt(item.idMesa, 0);
  if (!id) return null;

  const code = normalizeText(item.nroMesa, fallbackTableCode(id));
  const zone = normalizeText(item.ubicacion, "Sin ubicacion");
  const capacity = toPositiveInt(item.capacidad, 0);

  return {
    id,
    code,
    zone,
    capacity: capacity > 0 ? capacity : undefined,
    status: toTableStatus(item.estado),
    updatedAt: nowIso(),
  };
};

const seedTables = (): RestaurantTable[] => {
  const base: RestaurantTable[] = [
    { id: 1, code: "M-01", zone: "Salon principal", status: "DISPONIBLE", updatedAt: nowIso() },
    { id: 2, code: "M-02", zone: "Salon principal", status: "OCUPADA", updatedAt: nowIso() },
    { id: 3, code: "M-03", zone: "Salon principal", status: "DISPONIBLE", updatedAt: nowIso() },
    { id: 4, code: "M-04", zone: "Salon principal", status: "RESERVADA", updatedAt: nowIso() },
    { id: 5, code: "M-05", zone: "Salon principal", status: "OCUPADA", updatedAt: nowIso() },
    { id: 6, code: "M-06", zone: "Salon principal", status: "DISPONIBLE", updatedAt: nowIso() },
    { id: 7, code: "T-01", zone: "Terraza", status: "RESERVADA", updatedAt: nowIso() },
    { id: 8, code: "T-02", zone: "Terraza", status: "DISPONIBLE", updatedAt: nowIso() },
    { id: 9, code: "T-03", zone: "Terraza", status: "DISPONIBLE", updatedAt: nowIso() },
    { id: 10, code: "T-04", zone: "Terraza", status: "OCUPADA", updatedAt: nowIso() },
    { id: 11, code: "B-01", zone: "Barra", status: "DISPONIBLE", updatedAt: nowIso() },
    { id: 12, code: "B-02", zone: "Barra", status: "DISPONIBLE", updatedAt: nowIso() },
  ];

  return base.map((table) => {
    if (table.code === "M-02") {
      return {
        ...table,
        order: {
          code: "PED-1024",
          total: 79.5,
          items: [
            {
              id: "p8",
              code: "PB-001",
              name: "1/4 POLLO + PAPAS",
              category: "POLLO A LA BRASA",
              price: 17,
              qty: 3,
              amount: 51,
            },
            {
              id: "p11",
              code: "BB-001",
              name: "INCA KOLA 500ML",
              category: "BEBIDAS",
              price: 5,
              qty: 2,
              amount: 10,
            },
          ],
          notes: "Sin aji para ninos.",
          updatedAt: nowIso(),
        },
      };
    }
    if (table.code === "M-05") {
      return {
        ...table,
        order: {
          code: "PED-1027",
          total: 134,
          items: [
            {
              id: "p10",
              code: "PB-003",
              name: "POLLO ENTERO + PAPAS",
              category: "POLLO A LA BRASA",
              price: 62,
              qty: 2,
              amount: 124,
            },
            {
              id: "p11",
              code: "BB-001",
              name: "INCA KOLA 500ML",
              category: "BEBIDAS",
              price: 5,
              qty: 2,
              amount: 10,
            },
          ],
          updatedAt: nowIso(),
        },
      };
    }
    if (table.code === "T-04") {
      return {
        ...table,
        order: {
          code: "PED-1031",
          total: 92,
          items: [
            {
              id: "p2",
              code: "CH-002",
              name: "CHAUFA COMPARTIDO",
              category: "CHIFA",
              price: 17,
              qty: 2,
              amount: 34,
            },
            {
              id: "p8",
              code: "PB-001",
              name: "1/4 POLLO + PAPAS",
              category: "POLLO A LA BRASA",
              price: 17,
              qty: 2,
              amount: 34,
            },
            {
              id: "p12",
              code: "BB-002",
              name: "COCA COLA 1.5L",
              category: "BEBIDAS",
              price: 10,
              qty: 2,
              amount: 20,
            },
          ],
          notes: "Sin cebolla en un plato.",
          updatedAt: nowIso(),
        },
      };
    }
    if (table.status !== "RESERVADA") return table;
    return {
      ...table,
      reservation: {
        customerName: table.code === "M-04" ? "Familia Torres" : "Mesa cumpleaños",
        reservedAt: new Date(Date.now() + 45 * 60 * 1000).toISOString(),
        notes:
          table.code === "M-04"
            ? "Ventana y silla para bebe."
            : "Decoracion simple para celebracion.",
      },
    };
  });
};

const normalizeNotes = (value: string | undefined) => {
  const next = String(value ?? "").trim();
  return next.length > 0 ? next : undefined;
};

const normalizePayment = (
  payload: TableOrder["payment"],
): TableOrderPayment | undefined => {
  if (!payload) return undefined;

  const method = String(payload.method ?? "").trim().toUpperCase();
  const allowedMethods = new Set(["EFECTIVO", "TARJETA", "YAPE", "TRANSFERENCIA"]);
  const safeMethod = allowedMethods.has(method) ? method : "EFECTIVO";

  return {
    method: safeMethod as TableOrderPayment["method"],
    received: Math.max(0, Number(payload.received) || 0),
    change: Math.max(0, Number(payload.change) || 0),
    paidAt: payload.paidAt ?? nowIso(),
  };
};

const normalizeOrder = (payload: TableOrder): TableOrder => {
  const normalizedItems = (payload.items ?? [])
    .map((item) => {
      const qty = Number(item.qty) > 0 ? Number(item.qty) : 1;
      const price = Number(item.price) || 0;
      return {
        id: String(item.id ?? ""),
        code: String(item.code ?? "").trim(),
        name: String(item.name ?? "").trim(),
        category: item.category ? String(item.category).trim() : undefined,
        price,
        cost: item.cost,
        qty,
        amount: Number(item.amount) || price * qty,
      };
    })
    .filter((item) => item.id && item.code && item.name);
  const payment = normalizePayment(payload.payment);
  const ticketNumber = String(payload.ticket?.number ?? "").trim();
  const backendOrderId = Math.max(0, Math.trunc(Number(payload.backendOrderId) || 0));
  const serie = String(payload.serie ?? "").trim();
  const numero = String(payload.numero ?? "").trim();

  return {
    code: String(payload.code ?? "").trim(),
    total: Number(payload.total) || 0,
    items: normalizedItems.length > 0 ? normalizedItems : undefined,
    notes: normalizeNotes(payload.notes),
    customerName: normalizeNotes(payload.customerName),
    backendOrderId: backendOrderId > 0 ? backendOrderId : undefined,
    serie: serie || undefined,
    numero: numero || undefined,
    payment,
    ticket: ticketNumber
      ? {
          number: ticketNumber,
          issuedAt: payload.ticket?.issuedAt ?? nowIso(),
        }
      : undefined,
    updatedAt: payload.updatedAt ?? nowIso(),
  };
};

const cloneOrder = (order: TableOrder | undefined) => {
  if (!order) return undefined;
  return {
    ...order,
    items: order.items?.map((item) => ({ ...item })),
    payment: order.payment ? { ...order.payment } : undefined,
    ticket: order.ticket ? { ...order.ticket } : undefined,
  };
};

const formatTableCode = (prefix: string, number: number, padLength = 2) => {
  const safePrefix = prefix.trim().toUpperCase();
  const safeNumber = Math.max(0, Math.trunc(number));
  const safePad = Math.max(1, Math.trunc(padLength));
  return `${safePrefix}-${String(safeNumber).padStart(safePad, "0")}`;
};

const buildCombinationId = () =>
  `cmb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

const getRelatedTableIds = (tables: RestaurantTable[], tableId: number) => {
  const target = tables.find((table) => table.id === tableId);
  if (!target) return [];
  if (!target.combinationId) return [tableId];
  return tables
    .filter((table) => table.combinationId === target.combinationId)
    .map((table) => table.id);
};

const normalizeCombinationGroups = (tables: RestaurantTable[]) => {
  const counts = new Map<string, number>();
  for (const table of tables) {
    if (!table.combinationId) continue;
    counts.set(table.combinationId, (counts.get(table.combinationId) ?? 0) + 1);
  }

  return tables.map((table) => {
    if (!table.combinationId) return table;
    if ((counts.get(table.combinationId) ?? 0) > 1) return table;
    return {
      ...table,
      combinationId: undefined,
      updatedAt: nowIso(),
    };
  });
};

export const useTablesStore = create<TablesState>()(
  persist(
    (set) => {
      const initialTables = seedTables();
      return {
        tables: initialTables,
        loading: false,

        fetchTables: async ({ page = 1, pageSize = 50 } = {}) => {
          set({ loading: true });
          try {
            const safePage = Math.max(1, Math.trunc(Number(page) || 1));
            const safePageSize = Math.min(
              100,
              Math.max(1, Math.trunc(Number(pageSize) || 50)),
            );
            const allItems: ApiMesaItem[] = [];
            let currentPage = safePage;
            while (true) {
              const query = new URLSearchParams({ page: String(currentPage), pageSize: String(safePageSize) });
              const response = await apiRequest<unknown>({
                url: `${tablesBaseUrl}/list?${query.toString()}`,
                method: "GET",
                fallback: null,
              });
              if (!response || isAxiosLikeError(response)) return false;
              const items = extractMesaList(response);
              allItems.push(...items);
              if (safePage !== 1 || safePageSize !== 100 || items.length < safePageSize) break;
              currentPage++;
            }

            const mappedTables = allItems
              .map(mapApiMesaToTable)
              .filter((table): table is RestaurantTable => Boolean(table))
              .sort((a, b) => a.id - b.id);

            set({
              tables: normalizeCombinationGroups(mappedTables),
            });

            return true;
          } catch (error) {
            console.error("Error loading tables", error);
            return false;
          } finally {
            set({ loading: false });
          }
        },

        setTableStatus: (tableId, status) =>
          set((state) => {
            const relatedIds = new Set(getRelatedTableIds(state.tables, tableId));
            return {
              tables: state.tables.map((table) => {
                if (!relatedIds.has(table.id)) return table;

                if (status === "DISPONIBLE") {
                  return {
                    ...table,
                    status: "DISPONIBLE",
                    reservation: undefined,
                    order: undefined,
                    updatedAt: nowIso(),
                  };
                }

                if (status === "RESERVADA") {
                  return {
                    ...table,
                    status: "RESERVADA",
                    order: undefined,
                    updatedAt: nowIso(),
                  };
                }

                return {
                  ...table,
                  status: "OCUPADA",
                  reservation: undefined,
                  updatedAt: nowIso(),
                };
              }),
            };
          }),

        combineTables: (tableId, targetTableIds) =>
          set((state) => {
            const uniqueTargets = Array.from(
              new Set(
                [tableId, ...targetTableIds]
                  .map((value) => Number(value))
                  .filter((value) => Number.isFinite(value) && value > 0),
              ),
            );
            if (uniqueTargets.length < 2) return state;

            const selected = state.tables.filter((table) =>
              uniqueTargets.includes(table.id),
            );
            if (selected.length < 2) return state;

            const selectedCombinationIds = new Set(
              selected
                .map((table) => table.combinationId)
                .filter((value): value is string => Boolean(value)),
            );

            const memberIds = new Set<number>(uniqueTargets);
            for (const table of state.tables) {
              if (!table.combinationId) continue;
              if (selectedCombinationIds.has(table.combinationId)) {
                memberIds.add(table.id);
              }
            }

            if (memberIds.size < 2) return state;
            const hasNonAvailableTable = state.tables.some(
              (table) =>
                memberIds.has(table.id) && table.status !== "DISPONIBLE",
            );
            if (hasNonAvailableTable) return state;

            const existingCombinationId = selected.find(
              (table) => table.combinationId,
            )?.combinationId;
            const nextCombinationId = existingCombinationId ?? buildCombinationId();
            const sharedOrder =
              state.tables.find((table) => memberIds.has(table.id) && table.order)
                ?.order ?? undefined;

            return {
              tables: state.tables.map((table) => {
                if (!memberIds.has(table.id)) return table;
                return {
                  ...table,
                  combinationId: nextCombinationId,
                  status: "OCUPADA",
                  reservation: undefined,
                  order: cloneOrder(sharedOrder),
                  updatedAt: nowIso(),
                };
              }),
            };
          }),

        clearCombination: (tableId) =>
          set((state) => {
            const relatedIds = new Set(getRelatedTableIds(state.tables, tableId));
            if (relatedIds.size <= 1) return state;
            return {
              tables: state.tables.map((table) =>
                relatedIds.has(table.id)
                  ? {
                      ...table,
                      combinationId: undefined,
                      updatedAt: nowIso(),
                    }
                  : table,
              ),
            };
          }),

        createTablesBatch: (payload) => {
          const zone = payload.zone.trim() || "Salon principal";
          const prefix = payload.prefix.trim() || "M";
          const startNumber = Math.max(1, Math.trunc(payload.startNumber || 1));
          const quantity = Math.max(1, Math.trunc(payload.quantity || 1));
          const status: TableStatus = payload.status;
          const padLength = Math.max(2, Math.trunc(payload.padLength ?? 2));

          const result = { created: 0, skipped: 0, codes: [] as string[] };

          set((state) => {
            const existingCodes = new Set(
              state.tables.map((table) => table.code.trim().toUpperCase()),
            );
            const nextTables = [...state.tables];
            let nextId =
              state.tables.reduce(
                (maxId, table) => Math.max(maxId, Number(table.id) || 0),
                0,
              ) + 1;

            for (let offset = 0; offset < quantity; offset += 1) {
              const code = formatTableCode(
                prefix,
                startNumber + offset,
                padLength,
              );
              const codeKey = code.toUpperCase();
              if (existingCodes.has(codeKey)) {
                result.skipped += 1;
                continue;
              }

              existingCodes.add(codeKey);
              result.created += 1;
              result.codes.push(code);

              nextTables.push({
                id: nextId,
                code,
                zone,
                status,
                updatedAt: nowIso(),
              });

              nextId += 1;
            }

            return { tables: nextTables };
          });

          return result;
        },

        deleteTable: (tableId) =>
          set((state) => ({
            tables: normalizeCombinationGroups(
              state.tables.filter((table) => table.id !== tableId),
            ),
          })),

        saveReservation: (tableId, payload) =>
          set((state) => {
            const relatedIds = new Set(getRelatedTableIds(state.tables, tableId));
            return {
              tables: state.tables.map((table) => {
                if (!relatedIds.has(table.id)) return table;

                return {
                  ...table,
                  status: "RESERVADA",
                  order: undefined,
                  updatedAt: nowIso(),
                  reservation: {
                    customerName: payload.customerName.trim(),
                    reservedAt: payload.reservedAt,
                    notes: normalizeNotes(payload.notes),
                  },
                };
              }),
            };
          }),

        clearReservation: (tableId) =>
          set((state) => {
            const relatedIds = new Set(getRelatedTableIds(state.tables, tableId));
            return {
              tables: state.tables.map((table) => {
                if (!relatedIds.has(table.id)) return table;
                return {
                  ...table,
                  reservation: undefined,
                  status:
                    table.status === "RESERVADA" ? "DISPONIBLE" : table.status,
                  updatedAt: nowIso(),
                };
              }),
            };
          }),

        saveOrder: (tableId, payload) =>
          set((state) => {
            const relatedIds = new Set(getRelatedTableIds(state.tables, tableId));
            const order = normalizeOrder(payload);
            return {
              tables: state.tables.map((table) => {
                if (!relatedIds.has(table.id)) return table;

                return {
                  ...table,
                  status: "OCUPADA",
                  reservation: undefined,
                  updatedAt: nowIso(),
                  order,
                };
              }),
            };
          }),

        moveOrder: (fromTableId, toTableId) => {
          let moved = false;

          set((state) => {
            const sourceIds = new Set(getRelatedTableIds(state.tables, fromTableId));
            const targetIds = new Set(getRelatedTableIds(state.tables, toTableId));

            if (sourceIds.size === 0 || targetIds.size === 0) return state;
            if (sourceIds.has(toTableId) || targetIds.has(fromTableId)) return state;

            const sourceOrder =
              state.tables.find((table) => sourceIds.has(table.id) && table.order)
                ?.order ?? undefined;
            if (!sourceOrder) return state;

            const targetIsAvailable = state.tables.every((table) => {
              if (!targetIds.has(table.id)) return true;
              return (
                table.status === "DISPONIBLE" &&
                !table.order &&
                !table.reservation
              );
            });
            if (!targetIsAvailable) return state;

            moved = true;

            return {
              tables: state.tables.map((table) => {
                if (sourceIds.has(table.id)) {
                  return {
                    ...table,
                    status: "DISPONIBLE",
                    reservation: undefined,
                    order: undefined,
                    updatedAt: nowIso(),
                  };
                }

                if (targetIds.has(table.id)) {
                  return {
                    ...table,
                    status: "OCUPADA",
                    reservation: undefined,
                    order: cloneOrder(sourceOrder),
                    updatedAt: nowIso(),
                  };
                }

                return table;
              }),
            };
          });

          return moved;
        },

        clearOrder: (tableId) =>
          set((state) => {
            const relatedIds = new Set(getRelatedTableIds(state.tables, tableId));
            return {
              tables: state.tables.map((table) => {
                if (!relatedIds.has(table.id)) return table;

                return {
                  ...table,
                  order: undefined,
                  updatedAt: nowIso(),
                };
              }),
            };
          }),

        releaseTable: (tableId) =>
          set((state) => {
            const relatedIds = new Set(getRelatedTableIds(state.tables, tableId));
            return {
              tables: state.tables.map((table) => {
                if (!relatedIds.has(table.id)) return table;

                return {
                  ...table,
                  status: "DISPONIBLE",
                  reservation: undefined,
                  order: undefined,
                  updatedAt: nowIso(),
                };
              }),
            };
          }),

        resetTables: () => set({ tables: seedTables() }),
      };
    },
    { name: "restaurant-tables-store-v2" },
  ),
);
