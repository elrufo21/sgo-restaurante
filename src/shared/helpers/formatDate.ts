const pad = (value: number) => value.toString().padStart(2, "0");

const parseDate = (value: string | number | Date) => {
  if (value instanceof Date) return value;

  if (typeof value === "string") {
    const trimmed = value.trim();
    // Avoid timezone shifts when the API returns "YYYY-MM-DD"
    const dateOnlyMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (dateOnlyMatch) {
      const [, y, m, d] = dateOnlyMatch;
      return new Date(Number(y), Number(m) - 1, Number(d));
    }
    return new Date(trimmed);
  }

  return new Date(value);
};

export const formatDate = (value?: string | number | Date | null) => {
  if (!value) return "";
  const date = parseDate(value);
  if (Number.isNaN(date.getTime())) return "";
  const day = pad(date.getDate());
  const month = pad(date.getMonth() + 1);
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
};

export const formatDateTime = (value?: string | null) => {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}:\d{2}(?::\d{2})?))?/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}${iso[4] ? ` ${iso[4]}` : ""}`;
  const local = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}:\d{2}(?::\d{2})?))?/);
  if (local) return `${local[1].padStart(2, "0")}/${local[2].padStart(2, "0")}/${local[3]}${local[4] ? ` ${local[4]}` : ""}`;
  return "";
};

export const dateForInput = (value?: string | null) => {
  const formatted = formatDateTime(value);
  const match = formatted.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : "";
};
