import { roundCurrency } from "./saleMonetary";

const readMoney = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? roundCurrency(parsed) : null;
};

export function getSavedSaleTotals(receipt: Record<string, unknown>, isProforma: boolean) {
  const subtotal = readMoney(receipt.notaSubtotal);
  const documentTotal = readMoney(receipt.notaTotal);
  const icbper = readMoney(receipt.icbper) ?? 0;
  const igv = isProforma
    ? null
    : subtotal !== null && documentTotal !== null && documentTotal >= subtotal + icbper
      ? roundCurrency(documentTotal - subtotal - icbper)
      : null;
  return {
    subtotal,
    igv,
    mobility: readMoney(receipt.notaMovilidad),
    additional: readMoney(receipt.notaAdicional),
    discount: readMoney(receipt.notaDescuento),
    icbper,
    total: readMoney(receipt.notaPagar) ?? documentTotal,
  };
}
