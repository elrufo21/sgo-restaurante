import { useEffect } from "react";

export function NumberInputGuard() {
  useEffect(() => {
    const preventNumberStep = (event: KeyboardEvent) => {
      if ((event.key === "ArrowUp" || event.key === "ArrowDown") &&
          event.target instanceof HTMLInputElement && event.target.type === "number") {
        event.preventDefault();
      }
    };
    // Run after React handlers so existing keyboard navigation still works.
    window.addEventListener("keydown", preventNumberStep);
    return () => window.removeEventListener("keydown", preventNumberStep);
  }, []);
  return null;
}
