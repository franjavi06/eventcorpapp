import { NextResponse } from "next/server";

import { handleApiError } from "@/lib/api";
import { UnauthorizedError } from "@/lib/errors";
import { firstValues } from "@/lib/params";
import { getCurrentUser } from "@/modules/auth/services/auth.service";
import { empleadoListQuerySchema } from "@/modules/empleados/schemas/empleado.schema";
import { buildEmpleadosExcel } from "@/modules/empleados/services/empleado-export.service";

const XLSX_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export async function GET(request: Request) {
  try {
    if (!(await getCurrentUser())) {
      throw new UnauthorizedError("Debe iniciar sesión para continuar");
    }
    const url = new URL(request.url);
    const query = empleadoListQuerySchema.parse(
      firstValues(Object.fromEntries(url.searchParams)),
    );
    const { buffer, filename } = await buildEmpleadosExcel(query);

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
