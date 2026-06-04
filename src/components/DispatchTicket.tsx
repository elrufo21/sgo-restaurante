import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

type DispatchTicketItem = {
  cantidad: number;
  descripcion: string;
};

type DispatchTicketProps = {
  companyTitle?: string;
  addressLine?: string;
  phoneLine?: string;
  orderNumber?: string;
  issuedAt?: string;
  tableLabel?: string;
  locationLabel?: string;
  clientName?: string;
  waiterName?: string;
  observations?: string;
  items?: DispatchTicketItem[];
};

const styles = StyleSheet.create({
  page: {
    backgroundColor: "#fff",
    padding: 8,
    fontFamily: "Helvetica",
    fontSize: 10,
  },
  wrapper: {
    borderWidth: 1,
    borderColor: "#111",
    padding: 8,
  },
  title: {
    fontSize: 14,
    fontWeight: "bold",
    marginBottom: 6,
  },
  text: {
    fontSize: 10,
    marginBottom: 4,
  },
  stars: {
    fontSize: 10,
    marginTop: 4,
    marginBottom: 10,
    color: "#444",
  },
  infoText: {
    fontSize: 10,
    marginBottom: 4,
  },
  infoStrong: {
    fontWeight: "bold",
  },
  tableHeader: {
    borderBottomWidth: 1,
    borderBottomColor: "#111",
    paddingBottom: 4,
    marginTop: 10,
  },
  tableHeaderText: {
    fontSize: 10,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#111",
    paddingVertical: 7,
    paddingHorizontal: 2,
  },
  qty: {
    width: "22%",
    fontSize: 12,
    fontWeight: "bold",
  },
  desc: {
    width: "78%",
    fontSize: 12,
    fontWeight: "bold",
  },
  block: {
    marginTop: 10,
  },
  obsLine: {
    fontSize: 11,
    marginBottom: 6,
  },
  itemCount: {
    fontSize: 10,
    marginBottom: 8,
  },
  mesaBig: {
    marginBottom: 8,
    fontSize: 24,
    fontWeight: "bold",
    textAlign: "center",
  },
  location: {
    marginBottom: 6,
    fontSize: 11,
    fontWeight: "bold",
    textAlign: "center",
  },
});

const DEFAULT_TITLE = "<ORDEN DE PEDIDO>";
const DEFAULT_ADDRESS = "Av. San Felipe Nro.705 Urb San Felipe";
const DEFAULT_PHONE = "Telef: 955-340-163";

const formatDateTime = (value?: string) => {
  const raw = String(value ?? "").trim();
  if (!raw) return new Date().toLocaleString("es-PE", { hour12: false });
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleString("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
};

const toOrderNumber = (value?: string) => {
  const clean = String(value ?? "").trim();
  if (clean) return clean;
  return "0001-00000000";
};

const toQty = (value: number) => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return "0.00";
  return numeric.toFixed(2);
};

const DispatchTicket = ({
  companyTitle = DEFAULT_TITLE,
  addressLine = DEFAULT_ADDRESS,
  phoneLine = DEFAULT_PHONE,
  orderNumber,
  issuedAt,
  tableLabel,
  locationLabel,
  clientName,
  waiterName,
  observations,
  items,
}: DispatchTicketProps) => {
  const safeItems =
    items && items.length > 0
      ? items
      : [{ cantidad: 1, descripcion: "PRODUCTO" }];

  return (
    <Document>
      <Page size={[226, 700]} style={styles.page}>
        <View style={styles.wrapper}>
          <Text style={styles.title}>{companyTitle}</Text>
          <Text style={styles.mesaBig}>
            {String(tableLabel ?? "MESA 1").trim() || "MESA 1"}
          </Text>
          <Text style={styles.location}>
            {String(locationLabel ?? "").trim() || "PRIMER PISO"}
          </Text>
          <Text style={styles.text}>{addressLine}</Text>
          <Text style={styles.text}>{phoneLine}</Text>
          <Text style={styles.stars}>
            ************************************************************
          </Text>

          <Text style={styles.infoText}>
            Nro Orden: {toOrderNumber(orderNumber)}
          </Text>
          <Text style={styles.infoText}>Fecha: {formatDateTime(issuedAt)}</Text>
          <Text style={styles.infoText}>
            Cliente: {String(clientName ?? "PUBLICO GENERAL").trim() || "PUBLICO GENERAL"}
          </Text>
          <Text style={styles.infoText}>
            <Text style={styles.infoStrong}>Mozo: </Text>
            {String(waiterName ?? "USUARIO").trim() || "USUARIO"}
          </Text>

          <View style={styles.tableHeader}>
            <Text style={styles.tableHeaderText}>Cantidad Descripcion</Text>
          </View>

          {safeItems.map((item, index) => (
            <View key={`${item.descripcion}-${index}`} style={styles.row}>
              <Text style={styles.qty}>{toQty(item.cantidad)}</Text>
              <Text style={styles.desc}>{item.descripcion}</Text>
            </View>
          ))}

          <View style={styles.block}>
            <Text style={styles.obsLine}>
              OBS: {String(observations ?? "").trim()}
            </Text>
            <Text style={styles.itemCount}>Items: {safeItems.length}</Text>
          </View>
        </View>
      </Page>
    </Document>
  );
};

export default DispatchTicket;
