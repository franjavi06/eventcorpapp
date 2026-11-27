import { Workbook } from "exceljs";

import { formatDateTime } from "@/lib/format";
import { NotFoundError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";

export type ExportFile = { buffer: Buffer; filename: string };

function safeFilename(name: string): string {
  return name.replace(/[^A-Za-z0-9_-]/g, "_");
}

const HEADERS = [
  "Hora Check-in",
  "Código",
  "Apellidos",
  "Nombres",
  "Empresa",
  "Departamento",
  "Puesto",
  "Zona",
];

/** Genera el Excel de asistencia: solo participantes que ya poncharon, en orden de llegada. */
export async function buildAsistenciaExcel(
  eventoId: string,
): Promise<ExportFile> {
  const evento = await prisma.evento.findUnique({
    where: { id: eventoId },
    select: { codigo: true, nombre: true },
  });
  if (!evento) throw new NotFoundError("Evento no encontrado");

  const ponchados = await prisma.eventoParticipante.findMany({
    where: { eventoId, asistencia: { isNot: null } },
    orderBy: { asistencia: { registradoAt: "asc" } },
    include: {
      empleado: {
        select: {
          codigo: true,
          apellidos: true,
          nombres: true,
          puesto: true,
          departamento: true,
          zona: true,
          empresa: { select: { nombre: true } },
        },
      },
      asistencia: { select: { registradoAt: true } },
    },
  });

  const wb = new Workbook();
  const sheet = wb.addWorksheet("Asistencia");
  sheet.addRow(["Asistencia del evento", evento.nombre]).font = {
    bold: true,
    size: 13,
  };
  sheet.addRow([]);

  const headerRow = sheet.addRow(HEADERS);
  headerRow.font = { bold: true };
  for (const p of ponchados) {
    sheet.addRow([
      p.asistencia ? formatDateTime(p.asistencia.registradoAt) : "",
      p.empleado.codigo,
      p.empleado.apellidos,
      p.empleado.nombres,
      p.empleado.empresa.nombre,
      p.empleado.departamento ?? "",
      p.empleado.puesto ?? "",
      p.empleado.zona ?? "",
    ]);
  }
  sheet.columns.forEach((col) => {
    col.width = 22;
  });

  const buffer = Buffer.from(await wb.xlsx.writeBuffer());
  return {
    buffer,
    filename: `asistencia-${safeFilename(evento.codigo)}.xlsx`,
  };
}
