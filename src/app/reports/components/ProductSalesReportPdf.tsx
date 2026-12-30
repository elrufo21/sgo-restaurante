import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { ProductRow } from "../pages/ProductSalesReportPage";

const styles = StyleSheet.create({
  page: { padding: 28, fontSize: 9, fontFamily: "Helvetica", color: "#172b49" },
  title: { fontSize: 16, fontWeight: "bold", marginBottom: 8 },
  period: { marginBottom: 14 },
  row: { flexDirection: "row", paddingVertical: 6, borderBottomWidth: 0.5, borderBottomColor: "#dbe2ea" },
  header: { fontWeight: "bold", backgroundColor: "#f1f5f9" },
  description: { width: "55%", paddingHorizontal: 4 },
  quantity: { width: "15%", textAlign: "right", paddingHorizontal: 4 },
  unit: { width: "12%", paddingHorizontal: 4 },
  amount: { width: "18%", textAlign: "right", paddingHorizontal: 4 },
  total: { marginTop: 12, textAlign: "right", fontWeight: "bold" },
});
const number = (value: number) => Number(value || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const date = (value: string) => value.split("-").reverse().join("/");

export function ProductSalesReportPdf({ rows, inicio, fin, total }: { rows: ProductRow[]; inicio: string; fin: string; total: number }) {
  return <Document title="Resumen de ventas por producto"><Page size="A4" style={styles.page}>
    <Text style={styles.title}>Resumen de ventas por producto</Text>
    <Text style={styles.period}>Periodo: {date(inicio)} - {date(fin)}</Text>
    <View style={[styles.row, styles.header]} fixed><Text style={styles.description}>Descripción</Text><Text style={styles.quantity}>Cantidad</Text><Text style={styles.unit}>UM</Text><Text style={styles.amount}>Importe</Text></View>
    {rows.map((row, index) => <View key={index} style={styles.row} wrap={false}><Text style={styles.description}>{row.descripcion}</Text><Text style={styles.quantity}>{number(row.cantidad)}</Text><Text style={styles.unit}>{row.unidad}</Text><Text style={styles.amount}>{number(row.importe)}</Text></View>)}
    <Text style={styles.total}>Ítems: {rows.length}    Total S/ {number(total)}</Text>
  </Page></Document>;
}
