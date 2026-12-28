import { useRef, type KeyboardEvent, type RefObject } from "react";

export function useShiftToSearch(searchRef: RefObject<HTMLInputElement | null>, rowSelector: string) {
  const pendingTarget = useRef<EventTarget | null>(null);

  const onKeyDownCapture = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Shift" && !event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey &&
        event.target instanceof Element && event.target.closest(rowSelector)) {
      pendingTarget.current = event.target;
    } else if (event.key !== "Shift") {
      pendingTarget.current = null;
    }
  };

  const onKeyUpCapture = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Shift") return;
    const shouldFocus = pendingTarget.current === event.target && !event.ctrlKey && !event.altKey && !event.metaKey;
    pendingTarget.current = null;
    if (shouldFocus) searchRef.current?.focus();
  };

  return { onKeyDownCapture, onKeyUpCapture };
}
