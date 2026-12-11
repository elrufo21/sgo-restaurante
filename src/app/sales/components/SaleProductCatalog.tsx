import { createContext, memo, useContext, useDeferredValue, useMemo, useState } from "react";
import type { CellContext, ColumnDef } from "@tanstack/react-table";
import DataTable from "@/components/DataTable";
import NavigableNumberInput from "@/components/inputs/NavigableNumberInput";
import { usePosStore } from "@/app/pos/store/pos.store";
import { indexProductCatalog, searchProductCatalog } from "@/app/sales/helpers/productCatalogSearch";
import type { Product } from "@/app/products/types/product";

type CatalogProps = {
  products: Product[];
  loading: boolean;
  disabled: boolean;
  search: string;
};

const QuantityContext = createContext<{ disabled: boolean } | null>(null);
const money = (value: unknown) => Number(value ?? 0).toFixed(2);

function QuantityCell({ row }: CellContext<Product, unknown>) {
  const context = useContext(QuantityContext);
  const [draft, setDraft] = useState<string | null>(null);
  if (!context) throw new Error("Falta el contexto del catálogo de productos.");
  const product = row.original;
  const quantity = usePosStore((state) => state.items.find((item) =>
    item.productId === product.id &&
    (item.detalleId ?? 0) === ((product as Product & { detalleId?: number }).detalleId ?? 0) &&
    (item.unidadMedida ?? "").trim().toLowerCase() === product.unidadMedida.trim().toLowerCase()
  )?.cantidad ?? 0);
  const setProductQuantity = usePosStore((state) => state.setProductQuantity);

  return (
    <NavigableNumberInput
      aria-label={`Cantidad de ${product.codigo}`}
      type="text"
      min={0}
      step={1}
      inputMode="decimal"
      navGroup="pos-catalog-quantity"
      value={draft ?? (Number.isFinite(quantity) && quantity > 0 ? quantity : "")}
      onFocus={(event) => setDraft(event.currentTarget.value)}
      onBlur={() => setDraft(null)}
      onChange={(value) => {
        if (!/^\d*(?:[.,]\d{0,2})?$/.test(value)) return;
        setDraft(value);
        setProductQuantity(product, Number(value.replace(",", ".")));
      }}
      disabled={context.disabled}
      className="ml-auto h-8 w-24 rounded-md border border-slate-300 bg-white px-2 text-right text-sm text-slate-800 outline-none focus:border-red-400 focus:ring-1 focus:ring-red-100 disabled:bg-slate-50"
    />
  );
}

// Stable renderers preserve input focus while quantities update in the shared detail.
const quantityColumns: ColumnDef<Product, unknown>[] = [
  {
    accessorKey: "nombre",
    header: "Descripción",
    meta: { tdClassName: "min-w-48 whitespace-normal" },
  },
  { id: "cantidadVenta", header: "Cantidad", cell: QuantityCell, meta: { align: "right" } },
];

const saleColumns: ColumnDef<Product, unknown>[] = [
  ...quantityColumns,
  {
    accessorKey: "preVenta",
    header: "Precio",
    cell: ({ row }) => money(row.original.preVenta ?? row.original.preVentaB),
    meta: { align: "right" },
  },
];

const CatalogResults = memo(function CatalogResults({ index, search, loading, quantityOnly }: {
  index: ReturnType<typeof indexProductCatalog>;
  search: string;
  loading: boolean;
  quantityOnly: boolean;
}) {
  const filteredProducts = useMemo(() => searchProductCatalog(index, search), [index, search]);
  return (
      <DataTable
        columns={quantityOnly ? quantityColumns : saleColumns}
        data={filteredProducts}
        isLoading={loading}
        initialPageSize={100}
        tableMaxHeight="max(16rem, calc(100dvh - var(--app-shell-header-h) - 14.5rem))"
        tableHeight="max(16rem, calc(100dvh - var(--app-shell-header-h) - 14.5rem))"
        showSearch={false}
        globalFilterValue=""
        emptyMessage={search.trim() ? "No hay productos que coincidan con la búsqueda." : "No hay productos disponibles."}
      />
  );
});

export function SaleProductCatalog({ products, loading, disabled, search }: CatalogProps) {
  const index = useMemo(() => indexProductCatalog(products), [products]);
  const deferredSearch = useDeferredValue(search);
  const context = useMemo(() => ({ disabled }), [disabled]);

  return (
    <QuantityContext.Provider value={context}>
      <CatalogResults index={index} search={deferredSearch} loading={loading} quantityOnly={false} />
    </QuantityContext.Provider>
  );
}
