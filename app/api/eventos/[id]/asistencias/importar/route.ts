import { Workbook } from "exceljs";

import { handleApiError, ok } from "@/lib/api";
import { BadRequestError, ValidationError } from "@/lib/errors";
import { idParamSchema } from "@/lib/validations/common";
import { requirePermission } from "@/modules/auth/services/auth.service";
import { extraerFilasAsistencia } from "@/modules/participantes/lib/asistencia-carga";
import { importAsistencias } from "@/modules/participantes/services/asistencia-import.service";

const MAX_BYTES = 5 * 1024 * 1024;

export async function POST(
  request: Request,
  context: RouteContext<"/api/eventos/[id]/asistencias/importar">,
) {
  try {
    await requirePermission("CHECKIN_WRITE");
    const { id } = idParamSchema.parse(await context.params);

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      throw new BadRequestError("Debe adjuntar un archivo .xlsx");
    }
    if (file.size === 0) {
      throw new BadRequestError("El archivo está vacío");
    }
    if (file.size > MAX_BYTES) {
      throw new BadRequestError("El archivo supera el máximo de 5 MB");
    }

    const workbook = new Workbook();
    try {
      await workbook.xlsx.load(await file.arrayBuffer());
    } catch {
      throw new BadRequestError(
        "No se pudo leer el archivo; verifique que sea un .xlsx válido",
      );
    }

    const worksheet = workbook.worksheets[0];
    if (!worksheet) {
      throw new BadRequestError("El archivo no contiene hojas de cálculo");
    }

    const resultado = extraerFilasAsistencia(worksheet);
    if (!resultado.ok) {
      throw new ValidationError(
        `Faltan columnas obligatorias: ${resultado.faltantes.join(", ")}. ` +
          "Descargue la plantilla para ver el formato esperado.",
      );
    }

    return ok(await importAsistencias(id, resultado.filas), 201);
  } catch (error) {
    return handleApiError(error);
  }
}
