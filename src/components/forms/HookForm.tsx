import { useEffect, useRef, type ReactNode, type KeyboardEvent } from "react";
import type {
  FieldValues,
  SubmitHandler,
  UseFormReturn,
} from "react-hook-form";
import { FormProvider } from "react-hook-form";
import { focusFirstInvalid, registerFormValidator } from "@/shared/helpers/formValidationFocus";

interface HookFormProps<T extends FieldValues> {
  methods: UseFormReturn<T>;
  onSubmit: SubmitHandler<T>;
  children: ReactNode;
  className?: string;
  formId?: string;
  preventSubmitOnEnter?: boolean;
}

export function HookForm<T extends FieldValues>({
  methods,
  onSubmit,
  children,
  className,
  formId,
  preventSubmitOnEnter = false,
}: HookFormProps<T>) {
  const submittingRef = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const { trigger } = methods;
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    return registerFormValidator(form, async () => {
      const valid = await trigger(undefined, { shouldFocus: true });
      if (!valid) focusFirstInvalid(form);
      return valid;
    });
  }, [trigger]);
  const handleSubmit = methods.handleSubmit(async (values, event) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    try {
      await onSubmit(values, event);
    } finally {
      submittingRef.current = false;
    }
  }, () => { if (formRef.current) focusFirstInvalid(formRef.current); });

  const handleKeyDownCapture = (event: KeyboardEvent<HTMLFormElement>) => {
    if (!preventSubmitOnEnter) return;
    if (event.key !== "Enter") return;

    const target = event.target as HTMLElement | null;
    const tag = target?.tagName?.toLowerCase();
    const type = (target as HTMLInputElement | null)?.type?.toLowerCase();
    const isButtonLike = tag === "button" || type === "submit" || type === "button";
    const isTextArea = tag === "textarea";

    if (isTextArea || isButtonLike || target?.matches('[data-auto-next="true"]')) return;

    event.preventDefault();
  };

  return (
    <FormProvider {...methods}>
      <form
        ref={formRef}
        className={className}
        id={formId}
        onSubmit={handleSubmit}
        onKeyDownCapture={handleKeyDownCapture}
        data-prevent-submit-on-enter={preventSubmitOnEnter ? "true" : undefined}
        autoComplete="off"
        data-lpignore="true"
        data-1p-ignore="true"
        data-bwignore="true"
        data-form-type="other"
        noValidate
      >
        {children}
      </form>
    </FormProvider>
  );
}
