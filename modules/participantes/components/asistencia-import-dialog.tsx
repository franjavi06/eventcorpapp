"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { FileSpreadsheet, Upload } from "lucide-react";
import { toast } from "sonner";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

type ResultadoImport = {
  registrados: number;
  errores: { fila: number; codigo?: string; mensaje: string }[];
};

export function AsistenciaImportDialog({ eventoId }: { eventoId: string }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ResultadoImport | null>(null);
  const [pending, startTransition] = useTransition();

  function limpiar() {
    setFileName(null);
    setResultado(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  function importar() {
    const file = fileRef.current?.files?.[0];
    if (!file) {
      toast.error("Seleccione un archivo .xlsx");
      return;
    }
    startTransition(async () => {
      const formData = new FormData();
      formData.set("file", file);
      const res = await fetch(`/api/eventos/${eventoId}/asistencias/importar`, {
        method: "POST",
        body: formData,
      });
      const body = (await res.json().catch(() => null)) as
        | { data?: ResultadoImport; error?: { message?: string } }
        | null;
      if (!res.ok || !body?.data) {
        toast.error(body?.error?.message ?? "No se pudo importar el archivo");
        return;
      }
      setResultado(body.data);
      if (body.data.registrados > 0) {
        toast.success(
          `${body.data.registrados} asistencia${body.data.registrados === 1 ? "" : "s"} registrada${body.data.registrados === 1 ? "" : "s"}`,
        );
        router.refresh();
      } else {
        toast.warning("No se registró ninguna asistencia");
      }
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
      >
        <Upload className="size-4" />
        Importar
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) limpiar();
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileSpreadsheet className="size-4 text-indigo-500" />
              Importar asistencia
            </DialogTitle>
            <DialogDescription>
              Suba un Excel con la columna <code>codigo</code> (obligatoria) y{" "}
              <code>empresa</code> (opcional, para desambiguar códigos
              repetidos entre empresas). Cada empleado quedará ponchado e
              inscrito como participante si aún no lo estaba.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx"
                className="w-full text-sm file:mr-3 file:rounded-lg file:border file:border-input file:bg-transparent file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-muted"
                onChange={(e) =>
                  setFileName(e.target.files?.[0]?.name ?? null)
                }
              />
            </div>
            <a
              href={`/api/eventos/${eventoId}/asistencias/plantilla`}
              className={cn(
                buttonVariants({ variant: "link", size: "sm" }),
                "h-auto px-0",
              )}
            >
              Descargar plantilla
            </a>

            {resultado && (
              <div className="space-y-2">
                <p className="text-sm font-medium">
                  {resultado.registrados} registrada
                  {resultado.registrados === 1 ? "" : "s"}
                  {resultado.errores.length > 0 &&
                    ` · ${resultado.errores.length} con error`}
                </p>
                {resultado.errores.length > 0 && (
                  <div className="max-h-48 overflow-auto rounded-lg border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-16">Fila</TableHead>
                          <TableHead className="w-24">Código</TableHead>
                          <TableHead>Error</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {resultado.errores.map((e, i) => (
                          <TableRow key={`${e.fila}-${i}`}>
                            <TableCell>{e.fila}</TableCell>
                            <TableCell className="font-mono text-xs">
                              {e.codigo ?? "—"}
                            </TableCell>
                            <TableCell className="text-xs">
                              {e.mensaje}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              onClick={importar}
              disabled={pending || !fileName}
            >
              {pending ? "Importando…" : "Importar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
