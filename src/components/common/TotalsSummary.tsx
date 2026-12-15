import type { ReactNode } from "react";

type TotalItem = {
  label: string;
  value: ReactNode;
  className?: string;
  labelClassName?: string;
  valueClassName?: string;
};

export function TotalsSummary({ items }: { items: TotalItem[] }) {
  return (
    <div className="flex justify-end">
      <div className="flex max-w-full flex-wrap overflow-hidden rounded-xl border border-slate-200 bg-white">
        {items.map((item, index) => (
          <div key={item.label} className={`min-w-36 flex-1 px-4 py-3 text-right ${index < items.length - 1 ? "border-r border-slate-200" : ""} ${item.className ?? ""}`}>
            <p className={`text-[11px] font-semibold uppercase tracking-wide ${item.labelClassName ?? "text-slate-500"}`}>{item.label}</p>
            <p className={`text-xl font-semibold ${item.valueClassName ?? "text-slate-800"}`}>{item.value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
