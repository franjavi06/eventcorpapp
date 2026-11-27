import { Workbook } from "exceljs";

import { prisma } from "@/lib/prisma";
import type { EmpleadoListQuery } from "@/modules/empleados/schemas/empleado.schema";

export type ExportFile = { buffer: Buffer; filename: string };

const EXPORT_MAX_FILAS = 10_000;

const HEADERS = [
  "Empresa",
  "Código Empresa",
  "Código",
  "Identificación",
  "Apellidos",
  "Nombres",
  "Correo",
  "Teléfono",
  "Departamento",
  "Puesto",
  "Zona",
  "Clasificación",
  "Fecha Ingreso",
  "Activo",
];

function formatFecha(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Genera el Excel de empleados aplicando los mismos filtros de la página (sin paginar). */
export async function buildEmpleadosExcel(
  query: Pick<EmpleadoListQuery, "q" | "empresaId" | "activo">,
): Promise<ExportFile> {
  const { q, empresaId, activo } = query;

  const empleados = await prisma.empleado.findMany({
    where: {
      ...(empresaId && { empresaId }),
      ...(activo !== "all" && { activo: activo === "true" }),
      ...(q && {
        OR: [
          { codigo: { contains: q, mode: "insensitive" } },
          { nombres: { contains: q, mode: "insensitive" } },
          { apellidos: { contains: q, mode: "insensitive" } },
          { correo: { contains: q, mode: "insensitive" } },
        ],
      }),
    },
    orderBy: [
      { empresa: { codigo: "asc" } },
      { apellidos: "asc" },
      { nombres: "asc" },
    ],
    take: EXPORT_MAX_FILAS,
    include: {
      empresa: { select: { codigo: true, nombre: true } },
    },
  });

  const wb = new Workbook();
  const sheet = wb.addWorksheet("Empleados");
  const headerRow = sheet.addRow(HEADERS);
  headerRow.font = { bold: true };
  for (const e of empleados) {
    sheet.addRow([
      e.empresa.nombre,
      e.empresa.codigo,
      e.codigo,
      e.identificacion ?? "",
      e.apellidos,
      e.nombres,
      e.correo ?? "",
      e.telefono ?? "",
      e.departamento ?? "",
      e.puesto ?? "",
      e.zona ?? "",
      e.clasificacion ?? "",
      formatFecha(e.fechaIngreso),
      e.activo ? "Sí" : "No",
    ]);
  }
  sheet.columns.forEach((col) => {
    col.width = 20;
  });

  const buffer = Buffer.from(await wb.xlsx.writeBuffer());
  return {
    buffer,
    filename: `empleados-${formatFecha(new Date())}.xlsx`,
  };
}
