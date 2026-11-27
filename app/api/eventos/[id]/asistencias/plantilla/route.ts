import { Workbook } from "exceljs";
import { NextResponse } from "next/server";

import { handleApiError } from "@/lib/api";
import { UnauthorizedError } from "@/lib/errors";
import { getCurrentUser } from "@/modules/auth/services/auth.service";

const XLSX_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export async function GET() {
  try {
    if (!(await getCurrentUser())) {
      throw new UnauthorizedError("Debe iniciar sesión para continuar");
    }

    const workbook = new Workbook();
    const sheet = workbook.addWorksheet("asistencia");
    sheet.addRow(["codigo", "empresa"]);
    sheet.addRow(["00123", "IB"]);
    sheet.getRow(1).font = { bold: true };
    sheet.getColumn(1).width = 16;
    sheet.getColumn(2).width = 16;

    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": XLSX_CONTENT_TYPE,
        "Content-Disposition": `attachment; filename="plantilla-asistencia.xlsx"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
