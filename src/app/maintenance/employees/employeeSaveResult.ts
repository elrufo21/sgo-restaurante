export type EmployeeSaveResult = "saved" | "duplicate" | "error" | "unknown";

export function parseEmployeeSaveResult(response: unknown): EmployeeSaveResult {
  if (response === true) return "saved";
  if (typeof response === "string") {
    const value = response.trim().toLowerCase();
    if (value === "true") return "saved";
    if (value.includes("existe") && value.includes("dni")) return "duplicate";
    if (value === "false" || value === "error") return "error";
    return "unknown";
  }
  if (response === false) return "error";
  if (response && typeof response === "object" && "isAxiosError" in response) {
    const error = response as { response?: { status?: number } };
    const status = Number(error.response?.status ?? 0);
    return status >= 400 && status < 500 ? "error" : "unknown";
  }
  return "unknown";
}
