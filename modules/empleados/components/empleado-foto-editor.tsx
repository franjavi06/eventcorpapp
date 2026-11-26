"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ImageUp, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { EmpleadoAvatar } from "@/components/shared/empleado-avatar";
import { Button } from "@/components/ui/button";

type EmpleadoFotoEditorProps = {
  empleadoId: string;
  empresaCodigo: string;
  empleadoCodigo: string;
  nombre: string;
};

export function EmpleadoFotoEditor({
  empleadoId,
  empresaCodigo,
  empleadoCodigo,
  nombre,
}: EmpleadoFotoEditorProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  // Bustea el caché del <img> tras subir o eliminar (la ruta sirve no-cache,
  // pero el navegador puede reusar la respuesta en la misma sesión).
  const [version, setVersion] = useState(0);

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    setFile(f);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(f ? URL.createObjectURL(f) : null);
  }

  function cancelarSeleccion() {
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
    setFile(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  async function subir() {
    if (!file) return;
    setSubiendo(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`/api/empleados/${empleadoId}/foto`, {
        method: "POST",
        body: fd,
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(body.error?.message ?? "No se pudo subir la foto");
        return;
      }
      toast.success("Foto actualizada");
      cancelarSeleccion();
      setVersion((v) => v + 1);
      router.refresh();
    } catch {
      toast.error("Error de red al subir la foto");
    } finally {
      setSubiendo(false);
    }
  }

  async function eliminar() {
    setEliminando(true);
    try {
      const res = await fetch(`/api/empleados/${empleadoId}/foto`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        toast.error(body.error?.message ?? "No se pudo eliminar la foto");
        return;
      }
      toast.success("Foto eliminada");
      cancelarSeleccion();
      setVersion((v) => v + 1);
      router.refresh();
    } catch {
      toast.error("Error de red al eliminar la foto");
    } finally {
      setEliminando(false);
    }
  }

  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card p-5">
      {preview ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={preview}
          alt="Vista previa de la foto"
          className="size-28 rounded-3xl border-2 border-indigo-500/50 object-cover md:size-32"
        />
      ) : (
        <EmpleadoAvatar
          key={version}
          empresaCodigo={empresaCodigo}
          empleadoCodigo={empleadoCodigo}
          nombre={nombre}
          size="xl"
        />
      )}
      <input
        ref={inputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp"
        onChange={onFileChange}
        className="hidden"
        id="empleado-foto-input"
      />
      {file ? (
        <div className="flex flex-col items-center gap-2">
          <p className="max-w-48 truncate text-xs text-muted-foreground">
            {file.name}
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              disabled={subiendo}
              onClick={() => void subir()}
            >
              <ImageUp className="size-4" />
              {subiendo ? "Subiendo…" : "Guardar foto"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={subiendo}
              onClick={cancelarSeleccion}
            >
              Cancelar
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => inputRef.current?.click()}
          >
            <ImageUp className="size-4" />
            Cambiar foto
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={eliminando}
            className="text-muted-foreground hover:text-rose-500"
            title="Eliminar foto"
            onClick={() => void eliminar()}
          >
            <Trash2 className="size-4" />
            {eliminando ? "Eliminando…" : "Quitar"}
          </Button>
        </div>
      )}
      <p className="text-center text-[11px] text-muted-foreground">
        .jpg, .png o .webp · máx. 5 MB
      </p>
    </div>
  );
}
