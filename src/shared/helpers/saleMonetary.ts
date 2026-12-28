export const IGV_RATE = 0.18;
export const IGV_FACTOR = 1 + IGV_RATE;

export const roundCurrency = (value: number) => {
  const numeric = Number(value ?? 0);
  if (!Number.isFinite(numeric)) return 0;
  return Math.round((numeric + Number.EPSILON) * 100) / 100;
};

export const roundUnitValue = (value: number) => {
  const numeric = Number(value ?? 0);
  if (!Number.isFinite(numeric)) return 0;
  return Math.round((numeric + Number.EPSILON) * 1_000_000) / 1_000_000;
};

export const sumCurrency = (values: number[]) =>
  roundCurrency(values.reduce((acc, value) => acc + value, 0));

type SavedPriceLine = {
  quantity: number;
  unitPrice: number;
  netAmount: unknown;
  originalPrice: unknown;
};

// Previously saved sales stored only rounded net amounts. Recover their gross
// prices when possible, and prefer the original price snapshot for new sales.
export const resolveSavedSalePrices = (
  header: Record<string, unknown>,
  lines: SavedPriceLine[],
): number[] => {
  const hasOriginal = (line: SavedPriceLine) =>
    line.originalPrice != null && Number.isFinite(Number(line.originalPrice));
  const prices = lines.map((line) => hasOriginal(line) ? Number(line.originalPrice) : line.unitPrice);
  if (!lines.length || lines.every(hasOriginal)) return prices;

  const total = Number(header.notaTotal ?? 0);
  const subtotal = Number(header.notaSubtotal ?? 0);
  const factor = subtotal > 0 && total >= subtotal ? total / subtotal : 1;
  const productsTotal = roundCurrency(total - (Number(header.notaMovilidad) || 0) -
    (Number(header.notaAdicional) || 0) + (Number(header.notaDescuento) || 0) -
    (Number(header.icbper) || 0));
  const netTotal = sumCurrency(lines.map((line) => line.unitPrice * line.quantity));
  if (String(header.notaDocu ?? "").toUpperCase().includes("PROFORMA") ||
    productsTotal <= 0 || Math.abs(roundCurrency(netTotal * factor) - productsTotal) > 0.05 ||
    Math.abs(netTotal - productsTotal) <= 0.05) return prices;

  lines.forEach((line, index) => {
    if (hasOriginal(line)) return;
    const amount = Number(line.netAmount);
    prices[index] = Number.isFinite(amount) && amount > 0 && line.quantity > 0
      ? roundCurrency(roundCurrency(amount * factor) / line.quantity)
      : roundCurrency(line.unitPrice * factor);
  });

  // Reconcile a small historical rounding difference only when exactly one
  // candidate also reproduces the stored fiscal amounts.
  if ([header.notaMovilidad, header.notaAdicional, header.notaDescuento, header.icbper].some(value => Number(value) !== 0 && value != null)) return prices;
  const currentTotal = sumCurrency(lines.map((line, index) => roundCurrency(line.quantity * prices[index])));
  const difference = roundCurrency(productsTotal - currentTotal);
  if (Math.abs(difference) !== 0.01) return prices;

  const candidates = lines.flatMap((line, index) => {
    if (hasOriginal(line) || line.quantity <= 0) return [];
    const adjusted = roundCurrency(prices[index] + difference / line.quantity);
    if (adjusted < 0 || roundCurrency(line.quantity * adjusted) - roundCurrency(line.quantity * prices[index]) === 0) return [];
    const candidate = prices.map((price, i) => i === index ? adjusted : price);
    if (sumCurrency(lines.map((l, i) => roundCurrency(l.quantity * candidate[i]))) !== productsTotal) return [];
    const monetary = buildSaleMonetarySummary({
      lines: lines.map((l, i) => ({ quantity: l.quantity, unitPrice: candidate[i] })),
      porcentajeIgv: (factor - 1) * 100,
      targetTotalWithIgv: productsTotal,
    });
    return monetary.lines.every((l, i) => lines[i].netAmount != null && l.importeWithoutIgv === Number(lines[i].netAmount)) ? [candidate] : [];
  });
  return candidates.length === 1 ? candidates[0] : prices;
};

const allocateAmountProportionally = (weights: number[], targetAmount: number) => {
  if (!weights.length) return [];

  const safeWeights = weights.map((weight) => Math.max(roundCurrency(weight), 0));
  let remainingWeight = sumCurrency(safeWeights);
  let remainingTarget = roundCurrency(targetAmount);

  return safeWeights.map((weight, index) => {
    const isLastLine = index === safeWeights.length - 1;
    const proportionalAmount =
      remainingWeight > 0 ? (weight / remainingWeight) * remainingTarget : 0;
    const allocatedAmount = isLastLine
      ? roundCurrency(Math.max(remainingTarget, 0))
      : roundCurrency(
          Math.min(
            Math.max(proportionalAmount, 0),
            Math.max(remainingTarget, 0),
          ),
        );

    remainingWeight = roundCurrency(Math.max(remainingWeight - weight, 0));
    remainingTarget = roundCurrency(remainingTarget - allocatedAmount);

    return allocatedAmount;
  });
};

export const normalizarUnidadSunat = (unidad?: string | null): string => {
  const valor = String(unidad ?? "").trim().toUpperCase();

  const map: Record<string, string> = {
    UNIDAD: "NIU",
    UNIDADES: "NIU",
    UND: "NIU",
    UNID: "NIU",
    NIU: "NIU",
    CAJA: "BX",
    CAJAS: "BX",
    BX: "BX",
    KG: "KGM",
    KILO: "KGM",
    KGM: "KGM",
    LITRO: "LTR",
    LTR: "LTR",
  };

  return map[valor] || "NIU";
};

export const normalizeSunatUnitCode = (value: unknown) =>
  normalizarUnidadSunat(String(value ?? ""));

export type SaleMonetaryInputLine = {
  quantity: number;
  unitPrice: number;
  unitMeasure?: unknown;
};

export type SaleMonetaryLine = {
  quantity: number;
  unitCode: string;
  unitPriceWithoutIgv: number;
  importeWithoutIgv: number;
  igv: number;
  totalWithIgv: number;
};

export type SaleMonetarySummary = {
  subtotalWithoutIgv: number;
  igv: number;
  totalWithIgv: number;
  lines: SaleMonetaryLine[];
};

export const buildSaleMonetarySummary = (options: {
  lines: SaleMonetaryInputLine[];
  pricesIncludeIgv?: boolean;
  targetTotalWithIgv?: number | null;
  porcentajeIgv?: number;
}): SaleMonetarySummary => {
  const { lines, pricesIncludeIgv = true, targetTotalWithIgv = null, porcentajeIgv = 18 } = options;
  const factor = 1 + porcentajeIgv / 100;

  const sanitizedLines = lines.map((line) => {
    const quantityRaw = Number(line.quantity ?? 0);
    const unitPriceRaw = Number(line.unitPrice ?? 0);
    const quantity = Number.isFinite(quantityRaw) ? Math.max(quantityRaw, 0) : 0;
    const unitPrice = Number.isFinite(unitPriceRaw) ? Math.max(unitPriceRaw, 0) : 0;

    return {
      quantity,
      unitPrice,
      unitCode: normalizeSunatUnitCode(line.unitMeasure ?? "UND"),
    };
  });

  const baseGrossByLine = sanitizedLines.map((line) => {
    if (pricesIncludeIgv) {
      return roundCurrency(line.quantity * line.unitPrice);
    }

    const subtotalWithoutIgv = roundCurrency(line.quantity * line.unitPrice);
    return roundCurrency(subtotalWithoutIgv * factor);
  });

  const baseTotalWithIgv = sumCurrency(baseGrossByLine);
  const totalWithIgv =
    targetTotalWithIgv === null || targetTotalWithIgv === undefined
      ? baseTotalWithIgv
      : roundCurrency(Math.max(Number(targetTotalWithIgv) || 0, 0));

  const adjustedGrossByLine =
    targetTotalWithIgv === null || targetTotalWithIgv === undefined
      ? baseGrossByLine
      : allocateAmountProportionally(baseGrossByLine, totalWithIgv);

  const targetSubtotalWithoutIgv = roundCurrency(totalWithIgv / factor);
  const subtotalByLine = allocateAmountProportionally(
    adjustedGrossByLine,
    targetSubtotalWithoutIgv,
  );

  const computedLines = sanitizedLines.map((line, index) => {
    const quantity = line.quantity;
    const targetImporteWithoutIgv = roundCurrency(subtotalByLine[index] ?? 0);
    const unitPriceWithoutIgv =
      quantity > 0
        ? roundUnitValue(targetImporteWithoutIgv / quantity)
        : 0;
    const importeWithoutIgv = roundCurrency(unitPriceWithoutIgv * quantity);
    const igv = roundCurrency((adjustedGrossByLine[index] ?? 0) - importeWithoutIgv);
    const totalLineWithIgv = roundCurrency(importeWithoutIgv + igv);

    return {
      quantity,
      unitCode: line.unitCode,
      unitPriceWithoutIgv,
      importeWithoutIgv,
      igv,
      totalWithIgv: totalLineWithIgv,
    };
  });

  const subtotalWithoutIgv = sumCurrency(
    computedLines.map((line) => line.importeWithoutIgv),
  );
  const totalFromLines = sumCurrency(computedLines.map((line) => line.totalWithIgv));
  const normalizedTotalWithIgv =
    targetTotalWithIgv === null || targetTotalWithIgv === undefined
      ? totalFromLines
      : totalWithIgv;
  const igv = roundCurrency(normalizedTotalWithIgv - subtotalWithoutIgv);

  return {
    subtotalWithoutIgv,
    igv,
    totalWithIgv: normalizedTotalWithIgv,
    lines: computedLines,
  };
};

export const validateSaleMonetarySummary = (options: {
  subtotalWithoutIgv: number;
  totalWithIgv: number;
  igv?: number;
  lines: Array<{
    quantity: number;
    unitPriceWithoutIgv: number;
    importeWithoutIgv: number;
  }>;
}) => {
  const { subtotalWithoutIgv, totalWithIgv, igv, lines } = options;

  const errors: string[] = [];
  const subtotalFromLines = sumCurrency(
    lines.map((line) => roundCurrency(Number(line.importeWithoutIgv ?? 0))),
  );

  if (roundCurrency(subtotalWithoutIgv) !== subtotalFromLines) {
    errors.push("La suma de importes de detalle no coincide con el subtotal.");
  }

  if (roundCurrency(totalWithIgv) < roundCurrency(subtotalWithoutIgv)) {
    errors.push("El total no puede ser menor al subtotal.");
  }

  const igvComputed = roundCurrency(
    roundCurrency(totalWithIgv) - roundCurrency(subtotalWithoutIgv),
  );

  if (igv !== undefined && roundCurrency(igv) !== igvComputed) {
    errors.push("IGV inconsistente: debe ser total menos subtotal.");
  }

  const invalidLine = lines.find((line) => {
    const quantity = Number(line.quantity ?? 0);
    const unitPriceWithoutIgv = Number(line.unitPriceWithoutIgv ?? 0);
    const importeWithoutIgv = roundCurrency(Number(line.importeWithoutIgv ?? 0));

    if (!Number.isFinite(quantity) || quantity <= 0) return true;
    if (!Number.isFinite(unitPriceWithoutIgv) || unitPriceWithoutIgv < 0)
      return true;

    return roundCurrency(quantity * unitPriceWithoutIgv) !== importeWithoutIgv;
  });

  if (invalidLine) {
    errors.push(
      "Precio unitario x cantidad debe coincidir con el importe de la línea.",
    );
  }

  return {
    ok: errors.length === 0,
    errors,
    subtotalFromLines,
    igvComputed,
  };
};
