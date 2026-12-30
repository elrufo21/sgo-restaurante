import React, {
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
} from "react";
import { Save, Plus, Trash2, X, Camera, Upload, PlusIcon } from "lucide-react";
import { useForm } from "react-hook-form";
import TextField from "@mui/material/TextField";
import { API_BASE_URL } from "@/shared/config/api";
import { apiRequest } from "@/shared/helpers/apiRequest";
import { toast } from "@/shared/ui/toast";
import type { Product } from "@/app/products/types/product";
import { useMaintenanceStore } from "@/app/maintenance/store/maintenance.store";
import { useDialogStore } from "@/app/store/dialog.store";
import { useProductsStore } from "@/app/products/store/products.store";
import { useAuthStore } from "@/app/auth/store/auth.store";
import { HookForm } from "@/components/forms/HookForm";
import { HookFormInput } from "@/components/forms/HookFormInput";
import { HookFormSelect } from "@/components/forms/HookFormSelect";
import { HookFormAutocomplete } from "../../../components/forms/HookFormAutocomplete";
import { BackArrowButton } from "@/components/common/BackArrowButton";
import { parseDateLikeToLocalDate } from "@/shared/helpers/localDate";
import CategoriaForm from "../../maintenance/categories/components/CategoriaForm";
import type { Category } from "@/app/maintenance/types/maintenance";

interface ProductFormBaseProps {
  initialData?: Partial<Product>;
  mode: "create" | "edit";
  onSave: (
    data: Omit<Product, "id"> & {
      images?: string[];
      imageFile?: File | null;
      unidadImagenAlternaFile?: File | null;
    },
  ) => Promise<boolean | void> | boolean | void;
  onNew?: () => void;
  onArchive?: () => void;
  onDelete?: () => void;
}

const getPeruDateTime = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}:${part("second")}`;
};

const normalizeUnitLabel = (value: unknown) => String(value ?? "").trim();

type ProductFormValues = Omit<Product, "id"> & {
  images?: string[];
  preVentaB?: number | null;
  imageFile?: File | null;
  imageRemoved?: boolean;
  aplicaOtraUnidad?: boolean;
  unidadAlterna?: string;
  unidadesPorEmpaque?: number | null;
  preVentaUnidadAlterna?: number | null;
  valorUMUnidadAlterna?: number | null;
  unidadImagenAlterna?: string;
  unidadImagenAlternaFile?: File | null;
};

const dataUrlToFile = (dataUrl: string, fileName: string) => {
  const arr = dataUrl.split(",");
  const mimeMatch = arr[0]?.match(/:(.*?);/);
  const mime = mimeMatch?.[1] ?? "image/png";
  const bstr = atob(arr[1] ?? "");
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) {
    u8arr[n] = bstr.charCodeAt(n);
  }
  return new File([u8arr], fileName, { type: mime });
};

export default function ProductFormBase({
  initialData,
  mode,
  onSave,
  onNew,
  onDelete,
}: ProductFormBaseProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const categoryFieldRef = useRef<HTMLDivElement>(null);
  const authUser = useAuthStore((s) => s.user);
  const { categories, fetchCategories, addCategory, deleteCategory } =
    useMaintenanceStore();
  const { products, fetchProducts } = useProductsStore();
  const fallbackUser = useMemo(
    () => authUser?.displayName?.trim() || authUser?.username?.trim() || "Usuario",
    [authUser],
  );
  const productsLoading = useProductsStore((s) => s.loading);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [takingPhoto, setTakingPhoto] = useState(false);

  const [codeError, setCodeError] = useState(false);
  const codeRequestRef = useRef(0);
  const previousStockRef = useRef<ProductFormValues["cantidad"] | null>(null);

  const defaults = useMemo<ProductFormValues>(() => {
    return {
      categoria: initialData?.categoria ?? "",
      idSubLinea:
        initialData?.idSubLinea !== undefined &&
        initialData?.idSubLinea !== null
          ? Number(initialData.idSubLinea)
          : null,
      codigo: initialData?.codigo ?? "",
      nombre: initialData?.nombre ?? "",
      unidadMedida: normalizeUnitLabel(initialData?.unidadMedida).toLocaleUpperCase("es-PE") || "UNIDAD",
      valorCritico: initialData?.valorCritico ?? 0,
      preCosto: initialData?.preCosto ?? null,
      preVenta: initialData?.preVenta ?? null,
      preVentaB: 0,
      aplicaINV: initialData?.aplicaINV === "N" || initialData?.aplicaINV === "servicio" ? "N" : "S",
      cantidad: initialData?.aplicaINV === "N" || initialData?.aplicaINV === "servicio"
        ? 0
        : initialData?.cantidad ?? null,
      usuario: initialData?.usuario?.trim() || fallbackUser,
      fecha: initialData?.fecha ?? null,
      estado: initialData?.estado ?? "ACTIVO",
      images: initialData?.images ?? [],
      imageFile: null,
      imageRemoved: false,
      unidadImagenAlternaFile: null,
    };
  }, [initialData, fallbackUser]);

  const formMethods = useForm<ProductFormValues>({
    defaultValues: defaults,
  });

  const {
    reset,
    setFocus,
    setValue,
    watch,
    getValues,
    setError,
    formState: { isSubmitting },
  } = formMethods;
  const openDialog = useDialogStore((s) => s.openDialog);

  useEffect(() => {
    previousStockRef.current = null;
    reset(defaults);
  }, [defaults, reset]);

  const focusCategoryField = useCallback(() => {
    const focusInput = () => {
      setFocus("idSubLinea");

      const categoryInput =
        categoryFieldRef.current?.querySelector<HTMLInputElement>("input");
      if (!categoryInput) return false;
      categoryInput.focus();
      categoryInput.select();
      return true;
    };

    window.requestAnimationFrame(() => {
      if (focusInput()) return;
      window.setTimeout(() => {
        focusInput();
      }, 0);
    });
  }, [setFocus]);

  const focusProductNameField = useCallback(() => {
    const focusInput = () => {
      setFocus("nombre");
      const nameInput =
        containerRef.current?.querySelector<HTMLInputElement>(
          'input[name="nombre"]',
        ) ?? null;
      if (!nameInput) return false;
      nameInput.focus();
      nameInput.select();
      return true;
    };

    window.requestAnimationFrame(() => {
      if (focusInput()) return;
      window.setTimeout(() => {
        if (focusInput()) return;
        window.setTimeout(() => {
          focusInput();
        }, 120);
      }, 0);
    });
  }, [setFocus]);

  useEffect(() => {
    focusCategoryField();
  }, [mode, initialData, focusCategoryField]);

  useEffect(() => {
    if (!categories.length) {
      fetchCategories();
    }
  }, [categories.length, fetchCategories]);

  useEffect(() => {
    if (!products.length) {
      fetchProducts();
    }
  }, [products.length, fetchProducts]);

  const loadNextCode = useCallback(async () => {
    const request = ++codeRequestRef.current;
    setCodeError(false);
    const result = await apiRequest<unknown>({ url: `${API_BASE_URL}/Productos/siguiente-codigo`, fallback: null });
    if (request !== codeRequestRef.current || formMethods.getFieldState("codigo").isDirty) return;
    if (!result || typeof result !== "object" || !("codigo" in result) || typeof result.codigo !== "string" || !/^CD[0-9]+$/.test(result.codigo)) {
      setCodeError(true);
      return;
    }
    setValue("codigo", result.codigo, { shouldDirty: false, shouldValidate: true });
  }, [formMethods, setValue]);

  useEffect(() => {
    if (mode === "create") void loadNextCode();
    return () => { codeRequestRef.current++; };
  }, [mode, loadNextCode]);

  const selectedSubLineaId = watch("idSubLinea");
  const responsibleUser = watch("usuario");
  const responsibleDate = mode === "create"
    ? parseDateLikeToLocalDate(getPeruDateTime())
    : parseDateLikeToLocalDate(initialData?.fecha);
  const responsibleLabel = [
    responsibleUser?.trim(),
    responsibleDate?.toLocaleString("es-PE", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      ...(mode === "create" || !/^\d{4}-\d{2}-\d{2}$/.test(String(initialData?.fecha ?? ""))
        ? { hour: "2-digit" as const, minute: "2-digit" as const, second: "2-digit" as const }
        : {}),
      hour12: false,
    }),
  ].filter(Boolean).join(" - ");
  const placeholderImage =
    "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='400' height='400'><rect width='100%' height='100%' fill='%23f3f4f6'/><text x='50%' y='50%' dominant-baseline='middle' text-anchor='middle' fill='%239ca3af' font-size='20' font-family='Arial, sans-serif'>No image</text></svg>";
  const currentImage = (watch("images")?.[0] ?? "").trim();
  const displayImage = currentImage !== "" ? currentImage : placeholderImage;
  const hasImage = currentImage !== "";

  useEffect(() => {
    if (selectedSubLineaId === null || selectedSubLineaId === undefined) {
      setValue("categoria", "");
      return;
    }
    const selected = categories.find(
      (cat) => String(cat.id ?? cat.idSubLinea) === String(selectedSubLineaId),
    );
    setValue("categoria", selected?.nombreSublinea ?? "");
  }, [categories, selectedSubLineaId, setValue]);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const file = e.target.files[0];
    if (!file) return;
    const previewUrl = URL.createObjectURL(file);
    setValue("images", [previewUrl]);
    setValue("imageFile", file, { shouldDirty: true, shouldValidate: true });
    setValue("imageRemoved", false, {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  const removeImage = () => {
    setValue("images", []);
    setValue("imageFile", null, { shouldDirty: true, shouldValidate: true });
    setValue("imageRemoved", true, {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  const openImageModal = () => {
    if (!hasImage) return;
    openDialog({
      title: "Foto del producto",
      content: (
        <div className="rounded-lg bg-black p-1">
          <img
            src={currentImage}
            alt="Foto producto ampliada"
            className="max-h-[75vh] w-full object-contain"
          />
        </div>
      ),
      cancelText: "Cerrar",
      maxWidth: "lg",
      fullWidth: true,
    });
  };

  const stopCamera = () => {
    const stream = videoRef.current?.srcObject as MediaStream | null;
    stream?.getTracks().forEach((t) => t.stop());
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setTakingPhoto(false);
  };

  const startCamera = async () => {
    try {
      setTakingPhoto(true);
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true });
      }
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (error) {
      console.error("No se pudo iniciar la camara", error);
      setTakingPhoto(false);
    }
  };

  const takePhoto = () => {
    const video = videoRef.current;
    if (!video) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL("image/png");
    const file = dataUrlToFile(dataUrl, `producto-${Date.now()}.png`);

    setValue("images", [dataUrl], { shouldDirty: true });
    setValue("imageFile", file, { shouldDirty: true, shouldValidate: true });
    setValue("imageRemoved", false, {
      shouldDirty: true,
      shouldValidate: true,
    });
    stopCamera();
  };
  useEffect(() => stopCamera, []);

  const resetForm = () => {
    previousStockRef.current = null;
    reset(defaults);
    if (mode === "create") void loadNextCode();
    focusCategoryField();
  };

  const onSubmit = async (values: ProductFormValues) => {
    const trimmedCode = values.codigo?.trim() ?? "";
    if (!trimmedCode) {
      setError("codigo", {
        type: "required",
        message: "El codigo es obligatorio",
      }, { shouldFocus: true });
      return;
    }

    const payload = {
      ...values,
      usuario: fallbackUser,
      fecha: getPeruDateTime(),
      codigo: trimmedCode,
      aplicaINV: values.aplicaINV === "N" ? "N" as const : "S" as const,
      valorCritico: 0,
      preVentaB: 0,
      cantidad: values.aplicaINV === "N" ? 0 : Number.isFinite(Number(values.cantidad)) ? Number(values.cantidad) : 0,
      nombre: values.nombre?.toUpperCase() ?? "",
      unidadMedida: normalizeUnitLabel(values.unidadMedida).toLocaleUpperCase("es-PE") || "UNIDAD",
      aplicaOtraUnidad: false,
      unidadImagenAlternaFile: null,
    };
    const saved = await Promise.resolve(onSave(payload));
    if (saved === false) return;
    previousStockRef.current = null;

    if (mode === "create") {
      reset(defaults);
      void loadNextCode();
      focusCategoryField();
    } else {
      focusCategoryField();
    }
  };

  const handleNewClick = () => {
    resetForm();
    onNew?.();
  };

  return (
    <div
      ref={containerRef}
      className="h-auto from-blue-50 via-indigo-50 to-purple-50 py-8 px-4 sm:px-6 lg:px-8"
    >
      <div className="max-w-5xl mx-auto">
        <div className="bg-white rounded-2xl shadow-xl overflow-visible relative">
          {productsLoading && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/60 backdrop-blur-[2px]">
              <div className="flex items-center gap-3 px-4 py-3 bg-white border border-slate-100 rounded-xl shadow-lg">
                <div className="w-6 h-6 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
                <span className="text-sm font-medium text-slate-700">
                  Procesando, por favor espera...
                </span>
              </div>
            </div>
          )}

          <HookForm methods={formMethods} onSubmit={onSubmit}>
            <div className="fixed inset-x-0 top-20 z-30 px-4 pt-[env(safe-area-inset-top)] sm:sticky sm:top-2 sm:px-0 sm:pt-0">
              <div className="mx-auto flex max-w-5xl items-center justify-between rounded-b-xl bg-[#B23636] px-4 py-3 text-white shadow-lg shadow-black/10 sm:max-w-none sm:rounded-t-2xl sm:rounded-b-none">
                <div className="flex items-center gap-3">
                  <BackArrowButton />
                  <h1 className="text-base font-semibold">
                    {mode === "create"
                      ? "Crear Nuevo Producto"
                      : "Editar Producto"}
                  </h1>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex items-center gap-2 px-3 py-1.5 text-sm rounded bg-white/10 hover:bg-white/20 disabled:opacity-70 transition-colors"
                    title="Guardar"
                  >
                    <Save className="w-4 h-4" />
                    <span className="hidden sm:inline">Guardar</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleNewClick}
                    className="flex items-center gap-2 px-3 py-1.5 text-sm rounded bg-white/10 hover:bg-white/20 transition-colors"
                    title="Nuevo"
                  >
                    <Plus className="w-4 h-4" />
                    <span className="hidden sm:inline">Nuevo</span>
                  </button>
                  {mode === "edit" && onDelete && (
                    <button
                      type="button"
                      onClick={onDelete}
                      className="flex items-center gap-2 px-3 py-1.5 text-sm rounded bg-red-600 hover:bg-red-700 transition-colors"
                      title="Eliminar"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span className="hidden sm:inline">Eliminar</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="px-6 pb-6 pt-24 sm:p-8">
              {mode === "create" && codeError && <p role="alert" className="mb-4 text-sm text-red-700">No se pudo obtener el siguiente código. <button type="button" className="underline" onClick={() => void loadNextCode()}>Reintentar</button></p>}
              <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
                <div className="grid grid-cols-1 content-start gap-x-6 gap-y-4 self-start md:grid-cols-2 lg:col-span-2 [&_.MuiOutlinedInput-root]:min-h-10">
                  <div
                    ref={categoryFieldRef}
                    className="flex min-w-0 items-start gap-2"
                  >
                    <HookFormAutocomplete<ProductFormValues>
                      name="idSubLinea"
                      label="Categoria"
                      options={[
                        { value: "", label: "Seleccionar..." },
                        ...categories.map((cat) => ({
                          value:
                            cat.idSubLinea !== undefined &&
                            cat.idSubLinea !== null
                              ? Number(cat.idSubLinea)
                              : cat.id !== undefined && cat.id !== null
                                ? Number(cat.id)
                                : "",
                          label: cat.nombreSublinea,
                        })),
                      ]}
                      rules={{
                        setValueAs: (v) =>
                          v === "" ? null : Number((v as any)?.value ?? v),
                        required: "La categoria es obligatoria",
                        validate: (v) =>
                          v !== 0 && v !== null && v !== undefined
                            ? true
                            : "La categoria es obligatoria",
                      }}
                      onOptionSelected={(opt) =>
                        setValue("categoria", opt?.label ?? "")
                      }
                      modalTitle="Eliminar categoría seleccionada"
                      modalIcon={<Trash2 size={18} className="text-red-600" />}
                      onOpenModal={(selectedOption) => {
                        const selectedId = Number(selectedOption.value);
                        if (!Number.isFinite(selectedId) || selectedId <= 0) return;
                        openDialog({
                          title: "Eliminar categoría",
                          content: <p>Estás eliminando la categoría <strong>{selectedOption.label}</strong>. ¿Deseas proseguir?</p>,
                          confirmText: "Eliminar",
                          cancelText: "Cancelar",
                          onConfirm: async () => {
                            const deleted = await deleteCategory(selectedId);
                            if (!deleted) {
                              toast.error("No se pudo eliminar la categoría. Comprueba si está relacionada con productos u otros registros.");
                              return false;
                            }
                            if (Number(getValues("idSubLinea")) === selectedId) {
                              setValue("idSubLinea", null, { shouldDirty: true, shouldValidate: true });
                              setValue("categoria", "", { shouldDirty: true });
                            }
                            await fetchCategories();
                            toast.success("Categoría eliminada correctamente.");
                          },
                        });
                      }}
                      className="min-w-0 flex-1 !mt-1"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        openDialog({
                          title: "Registrar categoria",
                          content: (
                            <CategoriaForm
                              variant="modal"
                              mode="create"
                              onSave={() => {}}
                              initialData={{}}
                            />
                          ),
                          onConfirm: async (data) => {
                            const payload = (data ?? {}) as Partial<Category>;
                            const nombreSublinea = payload.nombreSublinea?.trim() ?? "";
                            if (!nombreSublinea) {
                              toast.error("El nombre de la categoría es obligatorio.");
                              return false;
                            }
                            const created = await addCategory({ nombreSublinea, codigoSunat: payload.codigoSunat ?? "" });
                            if (!created) return false;
                            await fetchCategories();

                            const normalizedName = (
                              payload.nombreSublinea ?? ""
                            )
                              .trim()
                              .toUpperCase();
                            const refreshedCategories =
                              useMaintenanceStore.getState().categories ?? [];

                            const createdCategory = refreshedCategories.find(
                              (c) =>
                                (c.nombreSublinea ?? "")
                                  .trim()
                                  .toUpperCase() === normalizedName,
                            );

                            const createdId = Number(
                              createdCategory?.idSubLinea ??
                                createdCategory?.id ??
                                0,
                            );

                            if (createdId > 0) {
                              setValue("idSubLinea", createdId, {
                                shouldDirty: true,
                                shouldValidate: true,
                              });
                              setValue(
                                "categoria",
                                createdCategory?.nombreSublinea ??
                                  payload.nombreSublinea ??
                                  "",
                                {
                                  shouldDirty: true,
                                  shouldValidate: true,
                                },
                              );
                            }

                            focusProductNameField();
                          },
                          maxWidth: "md",
                          fullWidth: true,
                        })
                      }
                      className="mt-1 h-10 w-9 shrink-0 inline-flex items-center justify-center rounded-md border border-blue-200 text-blue-600 bg-blue-50 hover:bg-blue-100 transition-colors"
                      title="Registrar categoria"
                    >
                      <PlusIcon className="w-4 h-4" />
                    </button>
                  </div>

                  <div>
                    <HookFormInput<ProductFormValues>
                      name="codigo"
                      label="Codigo del Producto"
                      placeholder="AUTO-GENERADO"
                      onKeyDown={(e) => {
                        if (e.key === " ") e.preventDefault();
                      }}
                      onPaste={(e) => {
                        e.preventDefault();
                        const pasted = e.clipboardData?.getData("text") ?? "";
                        const cleaned = pasted.replace(/\s+/g, "");
                        e.currentTarget.value = cleaned;
                        setValue("codigo", cleaned, {
                          shouldValidate: true,
                          shouldDirty: true,
                        });
                      }}
                      rules={{
                        required: "El codigo es obligatorio",
                        validate: (v) =>
                          (v?.toString().trim?.() ?? "").length > 0 ||
                          "El codigo es obligatorio",
                      }}
                    />
                  </div>

                  <div className="space-y-2 md:col-span-2">
                    <HookFormInput<ProductFormValues>
                      data-focus-first
                      name="nombre"
                      label="Nombre del Producto"
                      placeholder="Ingrese el nombre completo del producto"
                      rules={{ required: "El nombre es obligatorio" }}
                    />
                  </div>

                  <div className="md:col-span-2 grid grid-cols-1 items-start gap-x-3 gap-y-3 md:grid-cols-2">
                    <HookFormInput<ProductFormValues>
                        name="preCosto"
                        label="Precio de Costo"
                        type="number"
                        step="0.01"
                        min="0.01"
                        rules={{
                          valueAsNumber: true,
                          required: "El precio de costo es obligatorio",
                          validate: (v) =>
                            v !== undefined &&
                            v !== null &&
                            !Number.isNaN(v) &&
                            v > 0
                              ? true
                              : "El precio de costo debe ser mayor a 0",
                        }}
                      />
                    <HookFormInput<ProductFormValues>
                        name="preVenta"
                        label="Precio de Venta"
                        type="number"
                        step="0.01"
                        min="0.01"
                        rules={{
                          valueAsNumber: true,
                          required: "El precio de venta es obligatorio",
                          validate: (v) =>
                            v !== undefined &&
                            v !== null &&
                            !Number.isNaN(v) &&
                            v > 0
                              ? true
                              : "El precio de venta debe ser mayor a 0",
                        }}
                      />
                    <HookFormInput<ProductFormValues>
                        name="cantidad"
                        label="Cantidad en Stock"
                        type="number"
                        disabled={watch("aplicaINV") === "N"}
                        rules={{ valueAsNumber: true }}
                      />
                    <label className="mt-1 flex min-h-10 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={watch("aplicaINV") !== "N"}
                        onChange={(event) => {
                          const enabled = event.target.checked;
                          if (!enabled) {
                            previousStockRef.current = getValues("cantidad") ?? null;
                          }
                          setValue("aplicaINV", enabled ? "S" : "N", { shouldDirty: true });
                          setValue("cantidad", enabled ? previousStockRef.current ?? 0 : 0, { shouldDirty: true });
                          if (enabled) {
                            window.requestAnimationFrame(() => setFocus("cantidad", { shouldSelect: true }));
                          }
                        }}
                        className="h-4 w-4 rounded border-slate-300"
                      />
                      Aplica inventario
                    </label>
                    <div className="mt-1">
                      <TextField
                        fullWidth
                        size="small"
                        label="Usuario responsable, fecha y hora"
                        value={responsibleLabel}
                        InputProps={{ readOnly: true }}
                        inputProps={{ title: responsibleLabel }}
                        sx={{ "& .MuiOutlinedInput-input": { fontSize: "0.75rem" } }}
                      />
                    </div>
                    <HookFormSelect<ProductFormValues>
                        name="estado"
                        label="Estado del Producto"
                        disabled={mode === "create"}
                        options={[
                          { value: "ACTIVO", label: "Activo" },
                          { value: "INACTIVO", label: "Inactivo" },
                        ]}
                        rules={{ required: "El estado es obligatorio" }}
                      />
                  </div>
                </div>
                <div className="border-t-2 border-gray-100">
                  <div className="space-y-5">
                    <h3 className="text-lg font-semibold">Foto del producto</h3>

                    <div className="relative h-64 w-full overflow-hidden rounded-lg border bg-slate-50 shadow-md">
                      {takingPhoto ? (
                        <>
                          <video
                            ref={videoRef}
                            autoPlay
                            playsInline
                            className="h-full w-full bg-black object-contain"
                          />
                          <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/70 to-transparent">
                            <div className="flex gap-3">
                              <button
                                type="button"
                                onClick={takePhoto}
                                className="flex-1 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
                              >
                                Capturar
                              </button>
                              <button
                                type="button"
                                onClick={stopCamera}
                                className="flex-1 py-2 bg-slate-200 text-slate-800 rounded-lg hover:bg-slate-300"
                              >
                                Cancelar
                              </button>
                            </div>
                          </div>
                        </>
                      ) : (
                        <>
                          <img
                            src={displayImage}
                            onClick={openImageModal}
                            className={`h-full w-full object-contain ${
                              hasImage ? "cursor-zoom-in" : ""
                            }`}
                            alt="Foto producto"
                          />
                          {hasImage && (
                            <button
                              onClick={removeImage}
                              className="absolute top-2 right-2 bg-red-500 text-white rounded-full p-2 hover:bg-red-600 shadow-lg"
                              title="Eliminar imagen"
                              type="button"
                            >
                              <X className="w-5 h-5" />
                            </button>
                          )}
                        </>
                      )}
                    </div>

                    <div className="space-y-3">
                      <label className="cursor-pointer flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
                        <Upload className="w-5 h-5" />
                        Subir Foto
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          onChange={handleImageChange}
                          className="hidden"
                        />
                      </label>

                      {!takingPhoto ? (
                        <button
                          type="button"
                          onClick={startCamera}
                          className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-white hover:bg-indigo-700"
                        >
                          <Camera className="w-5 h-5" />
                          Tomar Foto
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </HookForm>
        </div>
      </div>
    </div>
  );
}
