export type TableStatus = "DISPONIBLE" | "OCUPADA" | "RESERVADA";
export type TablePaymentMethod =
  | "EFECTIVO"
  | "TARJETA"
  | "YAPE"
  | "TRANSFERENCIA";

export interface TableReservation {
  customerName: string;
  reservedAt: string;
  notes?: string;
}

export interface TableOrderItem {
  id: string;
  code: string;
  detalleId?: number;
  name: string;
  category?: string;
  price: number;
  cost?: number;
  qty: number;
  amount: number;
}

export interface TableOrderPayment {
  method: TablePaymentMethod;
  received: number;
  change: number;
  paidAt: string;
}

export interface TableOrderTicket {
  number: string;
  issuedAt: string;
}

export interface TableOrder {
  code: string;
  total: number;
  items?: TableOrderItem[];
  notes?: string;
  customerName?: string;
  backendOrderId?: number;
  serie?: string;
  numero?: string;
  payment?: TableOrderPayment;
  ticket?: TableOrderTicket;
  updatedAt?: string;
}

export interface RestaurantTable {
  id: number;
  code: string;
  zone: string;
  capacity?: number;
  status: TableStatus;
  updatedAt: string;
  reservation?: TableReservation;
  order?: TableOrder;
  combinationId?: string;
}
