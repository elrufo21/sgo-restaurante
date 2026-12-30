import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

export type CashDesktopReport = {
  id: number;
  encargado: string;
  usuario: string;
  apertura: string;
  cierre: string;
  empresa?: string;
  direccion?: string;
  telefono?: string;
  inicial: number;
  ingresos: number;
  tarjeta: number;
  salidas: number;
  movilidad: number;
  movimientos: Array<{ fecha: string; notaId: number; movimiento: string; concepto: string; monto: number }>;
  productos: Array<{ descripcion: string; unidad: string; cantidad: number; importe: number }>;
};

// 80 mm de ancho, con páginas que se dividen automáticamente en informes largos.
const TICKET_PAGE = { width: 226.77, height: 841.89 };
const styles = StyleSheet.create({
  page: { paddingHorizontal: 10, paddingVertical: 12, fontFamily: "Helvetica", fontSize: 9, color: "#000" },
  title: { fontSize: 12, fontWeight: "bold", textAlign: "center", marginBottom: 5 },
  company: { textAlign: "center", fontSize: 8, marginBottom: 2 },
  rule: { borderBottomWidth: 0.7, borderBottomColor: "#000", marginVertical: 6 },
  info: { fontSize: 9, marginBottom: 3 },
  section: { fontSize: 10, fontWeight: "bold", textAlign: "center", marginTop: 8, marginBottom: 4 },
  row: { flexDirection: "row", alignItems: "flex-start", borderBottomWidth: 0.5, borderBottomColor: "#a3a3a3", paddingVertical: 5 },
  header: { fontWeight: "bold", borderBottomColor: "#000" },
  quantity: { width: "15%", paddingRight: 3 },
  description: { width: "61%", paddingRight: 4 },
  amount: { width: "24%", textAlign: "right" },
  outDescription: { width: "76%", paddingRight: 4 },
  name: { fontWeight: "bold" },
  count: { marginTop: 5, fontSize: 8 },
  totalRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3, fontSize: 9 },
  grandTotal: { fontWeight: "bold", fontSize: 10, borderTopWidth: 0.6, borderTopColor: "#000", marginTop: 3, paddingTop: 5 },
  note: { marginTop: 12, fontSize: 8 },
});
const money = (value: number) => Number(value || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const quantity = (value: number) => Number(value || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });

export function CashDesktopReportPdf({ report }: { report: CashDesktopReport }) {
  const subtotal = report.productos.reduce((sum, product) => sum + Number(product.importe || 0), 0);
  const outputs = report.movimientos.filter((movement) => movement.movimiento.trim().toUpperCase() === "SALIDA");
  const totals = [
    ["Monto inicial", report.inicial],
    ["Efectivo", report.ingresos],
    ["Movilidad", report.movilidad],
    ["Tarjeta / Yape / Depósito", report.tarjeta],
    ["Salidas", -report.salidas],
    ["Total caja", report.inicial + report.ingresos - report.salidas],
  ] as const;

  return <Document title={`Resumen de ventas - Caja ${report.id}`}>
    <Page size={TICKET_PAGE} style={styles.page} wrap>
      <Text style={styles.title}>RESUMEN DE VENTAS</Text>
      {report.empresa?.trim() && <Text style={styles.company}>{report.empresa.trim()}</Text>}
      {report.direccion?.trim() && <Text style={styles.company}>{report.direccion.trim()}</Text>}
      {report.telefono?.trim() && <Text style={styles.company}>Teléfono: {report.telefono.trim()}</Text>}
      <View style={styles.rule} />
      <Text style={styles.info}>Caja ID: {report.id}</Text>
      <Text style={[styles.info, styles.name]}>Encargado: {report.encargado}</Text>
      <Text style={styles.info}>Fecha apertura: {report.apertura || "-"}</Text>
      <Text style={styles.info}>Fecha cierre: {report.cierre || "-"}</Text>
      <View style={[styles.row, styles.header]}><Text style={styles.quantity}>Cant.</Text><Text style={styles.description}>Descripción</Text><Text style={styles.amount}>Importe</Text></View>
      {report.productos.map((product, index) => <View key={index} style={styles.row} wrap={false}>
        <Text style={styles.quantity}>{quantity(product.cantidad)}</Text><Text style={[styles.description, styles.name]}>{product.descripcion}</Text><Text style={styles.amount}>{money(product.importe)}</Text>
      </View>)}
      {!report.productos.length && <Text style={styles.count}>Sin productos registrados.</Text>}
      <Text style={styles.count}>Ítems: {report.productos.length}</Text>
      <View style={styles.rule} />
      <Text style={styles.section}>VENTA TOTAL DEL DÍA</Text>
      <View style={styles.totalRow}><Text>Subtotal S/</Text><Text>{money(subtotal)}</Text></View>
      <View style={styles.totalRow}><Text>Movilidad S/</Text><Text>{money(report.movilidad)}</Text></View>
      <View style={[styles.totalRow, styles.grandTotal]}><Text>Venta total S/</Text><Text>{money(subtotal + report.movilidad)}</Text></View>
      <View style={styles.rule} />
      <Text style={styles.section}>DETALLE DE SALIDAS</Text>
      {outputs.map((output, index) => <View key={index} style={styles.row} wrap={false}><Text style={[styles.outDescription, styles.name]}>{output.concepto}</Text><Text style={styles.amount}>{money(output.monto)}</Text></View>)}
      {!outputs.length && <Text style={styles.count}>Sin salidas registradas.</Text>}
      <Text style={styles.count}>Ítems: {outputs.length}</Text>
      <View style={styles.rule} />
      <Text style={styles.section}>DETALLE DE CAJA</Text>
      {totals.map(([label, value], index) => <View key={label} style={index === totals.length - 1 ? [styles.totalRow, styles.grandTotal] : styles.totalRow} wrap={false}><Text>{label} S/</Text><Text>{money(value)}</Text></View>)}
      <Text style={styles.note}>Reporte interno de caja y productos.</Text>
    </Page>
  </Document>;
}
