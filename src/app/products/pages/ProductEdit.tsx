import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router";
import { useProductsStore } from "@/app/products/store/products.store";
import type { Product } from "@/app/products/types/product";
import ProductFormBase from "@/app/products/components/ProductFormBase";
import { toast } from "@/shared/ui/toast";
import { useDialogStore } from "@/app/store/dialog.store";
import { apiRequest } from "@/shared/helpers/apiRequest";
import { buildApiUrl } from "@/shared/config/api";

export default function ProductEdit() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const openDialog = useDialogStore((s) => s.openDialog);
  const { products, fetchProducts, updateProduct, deleteProduct } =
    useProductsStore();

  const [form, setForm] = useState<Product | null>(null);
  const [audit, setAudit] = useState<{ id: string; fecha: string | null; usuario: string | null } | null>(null);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setAudit(null);
    void apiRequest<{ productoFecha?: string | null; productoUsuario?: string | null } | null>({
      url: buildApiUrl(`/Productos/${encodeURIComponent(id)}`),
      fallback: null,
    }).then((detail) => {
      if (active) setAudit({ id, fecha: detail?.productoFecha ?? null, usuario: detail?.productoUsuario ?? null });
    }).catch(() => {
      if (active) setAudit({ id, fecha: null, usuario: null });
    });
    return () => { active = false; };
  }, [id]);

  useEffect(() => {
    if (products.length === 0) fetchProducts();
  }, [products.length, fetchProducts]);

  useEffect(() => {
    const prod = products.find((p) => p.id === Number(id));
    if (prod) {
      if (!audit || audit.id !== id) return;
      setForm({ ...prod, fecha: audit.fecha ?? prod.fecha, usuario: audit.usuario ?? prod.usuario, images: prod.images || [] });
    }
  }, [products, id, audit]);

  if (!form) return <div>Cargando producto...</div>;

  const handleSave = async (frm) => {
    if (!id) return;
    const ok = await updateProduct(Number(id), frm);
    if (ok) {
      toast.success("Producto guardado correctamente");
      navigate("/products");
      return true;
    } else {
      return false;
    }
  };

  const handleDelete = () => {
    if (!id) return;
    openDialog({
      title: "Eliminar",
      content: <p>Seguro que deseas eliminar este producto?</p>,
      onConfirm: async () => {
        try {
          const result = await deleteProduct(Number(id));
          if (result === false) {
            toast.error("No se pudo eliminar el producto.");
            return;
          }
          toast.success("Producto eliminado correctamente");
          navigate("/products");
        } catch (error) {
          console.error("Error eliminando producto", error);
          toast.error("Ocurrio un error al eliminar el producto.");
        }
      },
    });
  };

  return (
    <ProductFormBase
      mode="edit"
      initialData={form}
      onSave={handleSave}
      onArchive={() => {}}
      onNew={() => {
        navigate("/products/create");
      }}
      onDelete={handleDelete}
    />
  );
}
