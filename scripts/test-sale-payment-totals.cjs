const assert = require("node:assert/strict");
const vm = require("node:vm");
const esbuild = require("esbuild");

const bundle = esbuild.buildSync({
  entryPoints: ["src/shared/helpers/salePaymentTotals.ts"],
  bundle: true,
  platform: "node",
  format: "cjs",
  write: false,
}).outputFiles[0].text;
const moduleContext = { exports: {} };
vm.runInNewContext(bundle, { module: moduleContext, exports: moduleContext.exports });
const { calculateSalePaymentTotals } = moduleContext.exports;

const cases = [
  [{ productsTotal: 100, mobility: 10, isCard: true, isProforma: false, taxRate: 10.5 }, [5.5, 115.5, 104.52, 10.98]],
  [{ productsTotal: 100, mobility: 10, isCard: false, isProforma: false, taxRate: 18 }, [0, 110, 93.22, 16.78]],
  [{ productsTotal: 100, mobility: 10, isCard: true, isProforma: true, taxRate: 10.5 }, [5.5, 115.5, 115.5, 0]],
  [{ productsTotal: 0.05, mobility: 0.01, isCard: false, isProforma: false, taxRate: 10.5 }, [0, 0.06, 0.05, 0.01]],
];

for (const [input, expected] of cases) {
  const result = calculateSalePaymentTotals(input);
  assert.deepEqual(
    [result.cardAdditional, result.total, result.subtotal, result.igv],
    expected,
  );
}
console.log("Cálculos de venta verificados.");
