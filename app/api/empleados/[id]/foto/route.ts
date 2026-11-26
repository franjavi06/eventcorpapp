import path from "node:path";

import { handleApiError, ok } from "@/lib/api";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { idParamSchema } from "@/lib/validations/common";
import { requirePermission } from "@/modules/auth/services/auth.service";
import {
  deleteEmpleadoFoto,
  saveEmpleadoFoto,
} from "@/modules/empleados/lib/fotos";
import { empleadoRepository } from "@/modules/empleados/repositories/empleado.repository";

const MAX_FOTO_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXT = new Set([".jpg", ".jpeg", ".png", ".webp"]);

export async function POST(
  request: Request,
  context: RouteContext<"/api/empleados/[id]/foto">,
) {
  try {
    await requirePermission("EMPLEADOS_WRITE");
    const { id } = idParamSchema.parse(await context.params);
    const empleado = await empleadoRepository.findById(id);
    if (!empleado) {
      throw new NotFoundError("Empleado no encontrado");
    }

    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) {
      throw new ValidationError("Seleccione una imagen (.jpg, .png o .webp)");
    }
    if (file.size > MAX_FOTO_BYTES) {
      throw new ValidationError("La imagen supera el límite de 5 MB");
    }

    const ext = path.extname(file.name).toLowerCase();
    if (!ALLOWED_EXT.has(ext)) {
      throw new ValidationError(
        "Formato no permitido (use .jpg, .jpeg, .png o .webp)",
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    await saveEmpleadoFoto(
      empleado.empresa.codigo,
      empleado.codigo,
      buffer,
      ext,
    );

    return ok(
      {
        empresaCodigo: empleado.empresa.codigo,
        empleadoCodigo: empleado.codigo,
      },
      201,
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: RouteContext<"/api/empleados/[id]/foto">,
) {
  try {
    await requirePermission("EMPLEADOS_WRITE");
    const { id } = idParamSchema.parse(await context.params);
    const empleado = await empleadoRepository.findById(id);
    if (!empleado) {
      throw new NotFoundError("Empleado no encontrado");
    }
    await deleteEmpleadoFoto(empleado.empresa.codigo, empleado.codigo);
    return ok({ eliminada: true });
  } catch (error) {
    return handleApiError(error);
  }
}
