/** Clasifica respuestas típicas de los procedimientos de mantenimiento. */
export function isConfirmedMutation(response: unknown): boolean {
  if (response === true) return true;
  if (typeof response === "number") return Number.isFinite(response) && response > 0;
  if (typeof response === "string") {
    const text = response.trim().toLowerCase();
    return text === "true" || text === "select true" || /^[1-9]\d*(?:\|.*)?$/.test(text);
  }
  if (!response || typeof response !== "object") return false;
  const value = response as Record<string, unknown>;
  if (value.isAxiosError === true || value.ok === false) return false;
  if (value.ok === true) return true;
  return ["id", "areaId", "idMaquina", "idSubLinea", "proveedorId", "cuentaId", "idFeriado", "idProducto", "usuarioID"]
    .some((key) => Number(value[key]) > 0);
}

export function mutationFailureMessage(response: unknown): string {
  if (response && typeof response === "object" && "isAxiosError" in response) {
    const error = response as { response?: { status?: number } };
    const status = Number(error.response?.status ?? 0);
    if (status >= 400 && status < 500) return "No se pudo guardar. Revisa los datos y vuelve a intentarlo.";
  } else if (response === false || (typeof response === "string" && ["false", "error"].includes(response.trim().toLowerCase()))) {
    return "No se pudo guardar. Revisa los datos y vuelve a intentarlo.";
  }
  return "No se pudo confirmar el resultado. Revisa el listado antes de volver a guardar.";
}

export function mutationRecordId(response: unknown): number | undefined {
  if (typeof response === "number" && Number.isInteger(response) && response > 0) return response;
  if (typeof response === "string" && /^[1-9]\d*$/.test(response.trim())) return Number(response.trim());
  if (response && typeof response === "object") {
    const row = response as Record<string, unknown>;
    for (const key of ["id", "proveedorId"]) {
      const value = Number(row[key]);
      if (Number.isInteger(value) && value > 0) return value;
    }
  }
  return undefined;
}
