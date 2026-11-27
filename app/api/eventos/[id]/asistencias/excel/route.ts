import { NextResponse } from "next/server";

import { handleApiError } from "@/lib/api";
import { UnauthorizedError } from "@/lib/errors";
import { idParamSchema } from "@/lib/validations/common";
import { getCurrentUser } from "@/modules/auth/services/auth.service";
import { buildAsistenciaExcel } from "@/modules/participantes/services/asistencia-export.service";

const XLSX_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export async function GET(
  _request: Request,
  context: RouteContext<"/api/eventos/[id]/asistencias/excel">,
) {
  try {
    if (!(await getCurrentUser())) {
      throw new UnauthorizedError("Debe iniciar sesión para continuar");
    }
    const { id } = idParamSchema.parse(await context.params);
    const { buffer, filename } = await buildAsistenciaExcel(id);

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": XLSX_CONTENT_TYPE,
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
