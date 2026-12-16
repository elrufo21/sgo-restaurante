import { useEffect } from "react";

const fieldSelector = "input, select, textarea";
const excludedInputTypes = new Set([
  "button", "checkbox", "file", "hidden", "image", "radio", "reset", "submit",
]);

function canFocus(field: HTMLElement): boolean {
  if (field.matches(":disabled, [aria-disabled='true'], [tabindex='-1']")) return false;
  if (!field.getClientRects().length || field.closest("[inert], [aria-hidden='true']")) return false;
  if (field instanceof HTMLInputElement && excludedInputTypes.has(field.type)) return false;
  if (
    (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) &&
    field.readOnly &&
    !field.hasAttribute("data-history-managed-readonly")
  ) return false;
  return true;
}

export function EnterNavigation() {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key !== "Enter" || event.defaultPrevented || event.isComposing ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat
      ) return;

      const source = event.target;
      if (!(source instanceof HTMLInputElement || source instanceof HTMLSelectElement)) return;
      if (!canFocus(source) || source.hasAttribute("data-auto-next")) return;
      if (source.getAttribute("role") === "combobox" && source.getAttribute("aria-expanded") === "true") return;

      const scope = source.closest("form") ?? source.closest('[role="dialog"]') ??
        source.closest("main") ?? document;
      const fields = Array.from(scope.querySelectorAll<HTMLElement>(fieldSelector)).filter(canFocus);
      const index = fields.indexOf(source);
      const next = index >= 0 ? fields[index + 1] : undefined;
      if (!next) return;

      event.preventDefault();
      next.focus();
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  return null;
}
