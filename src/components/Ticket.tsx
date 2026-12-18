import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  Image,
} from "@react-pdf/renderer";

import type { PosCartItem, PosTotals } from "@/app/pos/types/pos";

export type TicketDocumentProps = {
  clientName?: string;
  clientId?: string;
  clientAddress?: string;
  docType?: "boleta" | "factura" | "proforma";
  paymentMethod?: string;
  items?: PosCartItem[];
  totals?: PosTotals;
  documentNumber?: string;
  noteId?: number | string | null;
  companyName?: string;
  companyRuc?: string;
  companyAddress?: string;
  companyDistrict?: string;
  companyPhone?: string;
  seller?: string;
  paymentCondition?: string;
  summary?: {
    operacionGravada?: number;
    movilidad?: number;
    cardAdditional?: number;
    descuento?: number;
    showDiscount?: boolean;
    subtotal?: number;
    igv?: number;
    igvRate?: number;
    icbper?: number;
    total?: number;
  };
  preGeneratedQrBase64?: string;
  emissionDate?: string;
  consultationCopy?: boolean;
  status?: string;
};

const AUTH_STORAGE_KEY = "sgo.auth.session";

const normalizePhoneLine = (value: unknown): string => {
  const raw = String(value ?? "").trim();
  if (!raw) return "";

  const lowerRaw = raw.toLowerCase();
  const telefIndex = lowerRaw.indexOf("telef:");
  if (telefIndex >= 0) {
    return raw.slice(telefIndex).trim();
  }

  const telIndex = lowerRaw.indexOf("tel:");
  if (telIndex >= 0) {
    return raw.slice(telIndex).trim();
  }

  return raw;
};

const readCompanyPhoneFromStorage = (): string => {
  if (typeof window === "undefined") return "";

  try {
    const rawSession = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!rawSession) return "";

    const parsed = JSON.parse(rawSession) as
      | {
          user?: { companyPhone?: unknown } | null;
          loginPayload?: { companiaTelefono?: unknown } | null;
        }
      | null;

    const rawPhone =
      parsed?.user?.companyPhone ?? parsed?.loginPayload?.companiaTelefono;
    return normalizePhoneLine(rawPhone);
  } catch {
    return "";
  }
};

const UNITS = [
  "",
  "UNO",
  "DOS",
  "TRES",
  "CUATRO",
  "CINCO",
  "SEIS",
  "SIETE",
  "OCHO",
  "NUEVE",
];

const TENS = [
  "",
  "DIEZ",
  "VEINTE",
  "TREINTA",
  "CUARENTA",
  "CINCUENTA",
  "SESENTA",
  "SETENTA",
  "OCHENTA",
  "NOVENTA",
];

const SPECIALS: Record<number, string> = {
  10: "DIEZ",
  11: "ONCE",
  12: "DOCE",
  13: "TRECE",
  14: "CATORCE",
  15: "QUINCE",
  20: "VEINTE",
};

const HUNDREDS = [
  "",
  "CIENTO",
  "DOSCIENTOS",
  "TRESCIENTOS",
  "CUATROCIENTOS",
  "QUINIENTOS",
  "SEISCIENTOS",
  "SETECIENTOS",
  "OCHOCIENTOS",
  "NOVECIENTOS",
];

const threeDigitsToWords = (n: number) => {
  if (n === 0) return "";
  if (n === 100) return "CIEN";
  const hundreds = Math.floor(n / 100);
  const tens = Math.floor((n % 100) / 10);
  const units = n % 10;

  const hundredPart = HUNDREDS[hundreds];
  const twoDigit = n % 100;

  if (SPECIALS[twoDigit]) {
    return [hundredPart, SPECIALS[twoDigit]].filter(Boolean).join(" ").trim();
  }

  const tensPart = TENS[tens];
  const unitPart = units === 1 && tens === 0 ? "UNO" : UNITS[units];

  if (!tensPart) {
    return [hundredPart, unitPart].filter(Boolean).join(" ").trim();
  }

  if (tens === 2 && units > 0) {
    return [hundredPart, `VEINTI${unitPart.toLowerCase()}`]
      .filter(Boolean)
      .join(" ")
      .trim()
      .toUpperCase();
  }

  const tensUnits =
    units > 0 ? `${tensPart} Y ${unitPart}` : `${tensPart}`.trim();

  return [hundredPart, tensUnits].filter(Boolean).join(" ").trim();
};

const numberToWords = (amount: number, currencyLabel = "SOLES") => {
  if (Number.isNaN(amount)) return "";
  const value = Math.max(0, Math.round((amount + Number.EPSILON) * 100)) / 100;
  const integerPart = Math.floor(value);
  const cents = Math.round((value - integerPart) * 100)
    .toString()
    .padStart(2, "0");

  if (integerPart === 0) {
    return `CERO CON ${cents}/100 ${currencyLabel}`;
  }

  const millions = Math.floor(integerPart / 1_000_000);
  const thousands = Math.floor((integerPart % 1_000_000) / 1_000);
  const hundreds = integerPart % 1_000;

  const parts: string[] = [];
  if (millions > 0) {
    parts.push(
      millions === 1 ? "UN MILLON" : `${threeDigitsToWords(millions)} MILLONES`,
    );
  }
  if (thousands > 0) {
    parts.push(
      thousands === 1 ? "MIL" : `${threeDigitsToWords(thousands)} MIL`,
    );
  }
  if (hundreds > 0) {
    parts.push(threeDigitsToWords(hundreds));
  }

  const integerWords = parts.join(" ").trim();

  return `${integerWords} CON ${cents}/100 ${currencyLabel}`.toUpperCase();
};

const styles = StyleSheet.create({
  page: { backgroundColor: "#fff", paddingLeft: 12, paddingRight: 8, paddingTop: 8, paddingBottom: 8, fontFamily: "Helvetica", fontSize: 10 },
  center: { textAlign: "center", marginBottom: 3 },
  company: { textAlign: "center", fontSize: 10, fontWeight: "bold", marginBottom: 4 },
  docTitle: { textAlign: "center", fontSize: 10, fontWeight: "bold", marginTop: 5, marginBottom: 4 },
  docNumber: { textAlign: "center", fontSize: 11, fontWeight: "bold", marginBottom: 8 },
  info: { flexDirection: "row", marginBottom: 3 },
  label: { width: 86 },
  value: { flex: 1 },
  bold: { fontWeight: "bold" },
  tableHead: { flexDirection: "row", borderTopWidth: 0.7, borderBottomWidth: 0.7, borderColor: "#000", paddingVertical: 5, marginTop: 6 },
  item: { borderBottomWidth: 0.5, borderColor: "#000", paddingVertical: 5 },
  itemTop: { flexDirection: "row" },
  qty: { width: "17%" },
  unit: { width: "11%" },
  desc: { width: "72%" },
  moneyRow: { flexDirection: "row", justifyContent: "flex-end", marginTop: 3 },
  amount: { width: "25%", textAlign: "right" },
  itemCount: { marginVertical: 6 },
  summary: { flexDirection: "row", marginBottom: 3, fontSize: 10 },
  summaryLabel: { width: "58%", fontWeight: "bold" },
  currency: { width: "12%" },
  summaryValue: { width: "30%", textAlign: "right" },
  words: { marginTop: 6, marginBottom: 4 },
  footer: { marginTop: 7, fontSize: 9 },
  qr: { width: 74, height: 74, alignSelf: "center", marginTop: 8 },
});

const TicketDocument = (props: TicketDocumentProps) => {
  const { docType = "boleta", items = [], summary, totals, consultationCopy = false } = props;
  const money = (value: unknown) => {
    const n = Number(value);
    return (Number.isFinite(n) ? n : 0).toFixed(2);
  };
  const quantity = (value: unknown) => {
    const number = Number(value);
    return (Number.isFinite(number) ? number : 0).toLocaleString("es-PE", {
      useGrouping: false,
      maximumFractionDigits: 4,
    });
  };
  const value = (v: unknown) => String(v ?? "").trim() || "-";
  const displayUnit = (unit: unknown) => {
    const code = String(unit ?? "").trim();
    return ["ZZ", "NIU", "UNI", "UND", "UNID", "UNIDAD", "UNIDADES"].includes(code.toUpperCase())
      ? "UNI"
      : value(code);
  };
  const date = props.emissionDate ? new Date(props.emissionDate) : null;
  const dateText = date && !Number.isNaN(date.getTime())
    ? date.toLocaleString("es-PE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).replace(",", "")
    : "-";
  const total = Number(summary?.total ?? totals?.total ?? 0);
  const discount = Number(summary?.descuento ?? 0);
  const movement = Number(summary?.movilidad ?? 0);
  const cardAdditional = Number(summary?.cardAdditional ?? 0);
  const adjustment = (Number.isFinite(movement) ? Math.max(0, movement) : 0) +
    (Number.isFinite(cardAdditional) ? Math.max(0, cardAdditional) : 0);
  const gravada = Number(summary?.operacionGravada ?? 0);
  const subtotal = Number(summary?.subtotal ?? gravada);
  const igv = Number(summary?.igv ?? 0);
  const rate = summary?.igvRate;
  const typeName = docType === "factura" ? "FACTURA ELECTRÓNICA" : docType === "boleta" ? "BOLETA DE VENTA ELECTRÓNICA" : "PROFORMA DE VENTA";
  const representation = docType === "factura" ? "Factura Electrónica" : "Boleta de Venta Electrónica";
  const companyPhone = normalizePhoneLine(props.companyPhone || readCompanyPhoneFromStorage());
  const info = (label: string, text: unknown, bold = false) => <View style={styles.info}><Text style={styles.label}>{label}:</Text><Text style={[styles.value, ...(bold ? [styles.bold] : [])]}>{value(text)}</Text></View>;
  const totalRow = (label: string, amount: unknown) => <View style={styles.summary}><Text style={styles.summaryLabel}>{label}</Text><Text style={styles.currency}>S/</Text><Text style={styles.summaryValue}>{money(amount)}</Text></View>;
  return <Document><Page size={{ width: 226 }} wrap={false} style={styles.page}>
    <Text style={styles.company}>{value(props.companyName)}</Text>
    <Text style={styles.center}>R.U.C. {value(props.companyRuc)}</Text>
    <Text style={styles.center}>{value(props.companyAddress)}</Text>
    {props.companyDistrict ? <Text style={styles.center}>{props.companyDistrict}</Text> : null}
    {companyPhone ? <Text style={styles.center}>{/^tel/i.test(companyPhone) ? companyPhone : `Telef: ${companyPhone}`}</Text> : null}
    <Text style={styles.docTitle}>{typeName}</Text>
    <Text style={styles.docNumber}>{value(props.documentNumber)}</Text>
    {String(props.status ?? "").trim().toUpperCase().startsWith("ANULAD") && <Text style={[styles.center, styles.bold]}>ANULADO</Text>}
    {info("FECHA EMISIÓN", dateText)}
    {info("TIPO MONEDA", "SOLES")}
    {info("FORMA PAGO", props.paymentCondition || props.paymentMethod)}
    {info("SEÑOR(A)", props.clientName, true)}
    {info("DIRECCIÓN", props.clientAddress)}
    {info("DOC. IDENT.", props.clientId)}
    {info("VENDEDOR(A)", props.seller)}
    <View style={styles.tableHead} fixed><Text style={styles.qty}>Cant.</Text><Text style={styles.unit}>Uni</Text><Text style={{ width: "22%" }}>Descrip.</Text><Text style={styles.amount}>P. Uni</Text><Text style={styles.amount}>Importe</Text></View>
    {items.map((item, index) => <View key={`${item.productId}-${index}`} style={styles.item} wrap={false}>
      <View style={styles.itemTop}><Text style={styles.qty}>{quantity(item.cantidad)}</Text><Text style={styles.unit}>{displayUnit(item.unidadMedida)}</Text><Text style={styles.desc}>{value(item.nombre)}</Text></View>
      <View style={styles.moneyRow}><Text style={styles.amount}>{money(item.precio)}</Text><Text style={styles.amount}>{money(Number(item.precio) * Number(item.cantidad))}</Text></View>
    </View>)}
    {docType !== "proforma" && adjustment > 0 && <View style={styles.item} wrap={false}>
      <View style={styles.itemTop}><Text style={styles.qty}></Text><Text style={styles.unit}></Text><Text style={styles.desc}>MV/CT/DS</Text></View>
      <View style={styles.moneyRow}><Text style={styles.amount}></Text><Text style={styles.amount}>{money(adjustment)}</Text></View>
    </View>}
    <Text style={styles.itemCount}>Items: {items.length}</Text>
    {docType !== "proforma" && !consultationCopy && <>
      {totalRow("OP GRAVADA.", gravada)}{totalRow("DESCUENTO.", discount)}{totalRow("SUB TOTAL.", subtotal)}
      {totalRow(`I.G.V.${typeof rate === "number" && Number.isFinite(rate) ? ` (${Number(rate.toFixed(2))}%)` : ""}`, igv)}
      {totalRow("ICBPER.", summary?.icbper ?? 0)}
    </>}
    {totalRow("IMPORTE TOTAL.", total)}
    <Text style={styles.words}>SON:</Text><Text>{numberToWords(total, "SOLES")}</Text>
    <View style={styles.footer}>
      <Text>{consultationCopy ? "Copia de consulta. No sustituye el comprobante electrónico." : docType === "proforma" ? "No es comprobante de pago. Canjear por boleta o factura." : `Representación impresa de la ${representation}.`}</Text>
      {docType !== "proforma" && !consultationCopy && <><Text>Consulta tu comprobante en:</Text><Text>https://e-consulta.sunat.gob.pe/</Text><Text>ol-ti-itconsvalicpe/ConsValiCpe.htm</Text></>}
      <Text>ID: {value(props.noteId)}</Text>
    </View>
    {props.preGeneratedQrBase64 && !consultationCopy && <Image src={props.preGeneratedQrBase64} style={styles.qr} />}
  </Page></Document>;
};

export default TicketDocument;
