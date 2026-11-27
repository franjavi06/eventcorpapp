import { AppError, ValidationError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import type { FilaAsistencia } from "@/modules/participantes/lib/asistencia-carga";
import { checkIn } from "@/modules/participantes/services/participante.service";

export const ASISTENCIA_CARGA_MAX_FILAS = 1000;

export type ErrorFilaAsistencia = { fila: number; codigo?: string; mensaje: string };

export type ResultadoImportAsistencia = {
  registrados: number;
  errores: ErrorFilaAsistencia[];
};

/**
 * Importación parcial de asistencia: poncha cada fila con la lógica de
 * `checkIn` (que inscribe al participante si no existe, valida empleado
 * activo/empresa habilitada y audita individualmente). Las filas con
 * error no abortan el lote; se reportan con su número de fila.
 */
export async function importAsistencias(
  eventoId: string,
  filas: FilaAsistencia[],
): Promise<ResultadoImportAsistencia> {
  if (filas.length === 0) {
    throw new ValidationError("El archivo no contiene filas de datos");
  }
  if (filas.length > ASISTENCIA_CARGA_MAX_FILAS) {
    throw new ValidationError(
      `El archivo supera el máximo de ${ASISTENCIA_CARGA_MAX_FILAS} filas`,
    );
  }

  // Resolver códigos de empresa a ids de una vez (solo empresas habilitadas en el evento)
  const codigosEmpresa = [
    ...new Set(
      filas
        .map((f) => f.valores.empresa?.trim().toLowerCase())
        .filter((v): v is string => Boolean(v)),
    ),
  ];
  const empresas =
    codigosEmpresa.length > 0
      ? await prisma.empresa.findMany({
          where: {
            eventos: { some: { eventoId } },
            OR: codigosEmpresa.map((c) => ({
              codigo: { equals: c, mode: "insensitive" as const },
            })),
          },
          select: { id: true, codigo: true },
        })
      : [];
  const empresaIdPorCodigo = new Map(
    empresas.map((e) => [e.codigo.toLowerCase(), e.id]),
  );

  const errores: ErrorFilaAsistencia[] = [];
  let registrados = 0;
  const vistos = new Map<string, number>();

  for (const { fila, valores } of filas) {
    const codigo = valores.codigo?.trim();
    if (!codigo) {
      errores.push({ fila, mensaje: "Falta el código del empleado" });
      continue;
    }

    const clave = `${codigo.toLowerCase()}|${(valores.empresa ?? "").trim().toLowerCase()}`;
    const dup = vistos.get(clave);
    if (dup) {
      errores.push({
        fila,
        codigo,
        mensaje: `Duplicado de la fila ${dup} dentro del archivo`,
      });
      continue;
    }
    vistos.set(clave, fila);

    let empresaId: string | undefined;
    const empresaCodigo = valores.empresa?.trim();
    if (empresaCodigo) {
      empresaId = empresaIdPorCodigo.get(empresaCodigo.toLowerCase());
      if (!empresaId) {
        errores.push({
          fila,
          codigo,
          mensaje: `La empresa "${empresaCodigo}" no está habilitada para este evento`,
        });
        continue;
      }
    }

    try {
      await checkIn(eventoId, { codigo, empresaId });
      registrados += 1;
    } catch (error) {
      if (error instanceof AppError) {
        errores.push({ fila, codigo, mensaje: error.message });
      } else {
        throw error;
      }
    }
  }

  return { registrados, errores };
}
