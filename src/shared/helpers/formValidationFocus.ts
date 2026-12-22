const validators = new WeakMap<HTMLFormElement, () => Promise<boolean>>();

export function registerFormValidator(form: HTMLFormElement, validate: () => Promise<boolean>) {
  validators.set(form, validate);
  return () => validators.delete(form);
}

export async function validateDialogForms(root: HTMLElement): Promise<boolean> {
  for (const form of root.querySelectorAll("form")) {
    const validate = validators.get(form);
    if (validate && !(await validate())) return false;
  }
  return true;
}

export function focusFirstInvalid(root: ParentNode) {
  window.requestAnimationFrame(() => {
    for (const selector of ['[aria-invalid="true"]', 'input:invalid, select:invalid, textarea:invalid']) {
      for (const element of root.querySelectorAll<HTMLElement>(selector)) {
        if (element.matches(":disabled, [type=hidden], [aria-hidden=true]") || !element.getClientRects().length) continue;
        element.focus();
        if (document.activeElement === element) return;
      }
    }
  });
}
