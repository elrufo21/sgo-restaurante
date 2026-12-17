import { roundCurrency } from "./saleMonetary";

export function calculateSalePaymentTotals({
  productsTotal,
  mobility,
  isCard,
  isProforma,
  taxRate,
}: {
  productsTotal: number;
  mobility: number;
  isCard: boolean;
  isProforma: boolean;
  taxRate: number;
}) {
  const base = roundCurrency(productsTotal + mobility);
  const cardAdditional = isCard ? roundCurrency(base * 0.05) : 0;
  const total = roundCurrency(base + cardAdditional);
  const subtotal = roundCurrency(isProforma ? total : total / (1 + taxRate / 100));
  return { cardAdditional, total, subtotal, igv: isProforma ? 0 : roundCurrency(total - subtotal) };
}
