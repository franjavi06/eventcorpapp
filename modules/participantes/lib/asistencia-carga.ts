import type { Worksheet } from "exceljs";

import {
  cellToValue,
  normalizarEncabezado,
} from "@/modules/empleados/lib/carga-columns";

export type CampoAsistencia = "codigo" | "empresa";

const HEADER_TO_FIELD: Record<string, CampoAsistencia> = {
  codigo: "codigo",
  codigoempleado: "codigo",
  empresa: "empresa",
  codigoempresa: "empresa",
};

export type FilaAsistencia = {
  /** Número de fila en el Excel (1 = encabezados). */
  fila: number;
  valores: Partial<Record<CampoAsistencia, string>>;
};

export type ResultadoFilasAsistencia =
  | { ok: true; filas: FilaAsistencia[] }
  | { ok: false; faltantes: string[] };

/**
 * Lee la primera hoja: fila 1 = encabezados, resto = datos.
 * `codigo` es obligatorio; `empresa` es opcional y desambigua códigos
 * repetidos entre empresas. Omite filas completamente vacías.
 */
export function extraerFilasAsistencia(
  worksheet: Worksheet,
): ResultadoFilasAsistencia {
  const headerRow = worksheet.getRow(1);
  const mapa = new Map<number, CampoAsistencia>();

  headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    const raw = cellToValue(cell.value);
    if (typeof raw !== "string") return;
    const campo = HEADER_TO_FIELD[normalizarEncabezado(raw)];
    if (campo && !mapa.has(colNumber)) mapa.set(colNumber, campo);
  });

  if (!new Set(mapa.values()).has("codigo")) {
    return { ok: false, faltantes: ["codigo"] };
  }

  const filas: FilaAsistencia[] = [];
  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const valores: FilaAsistencia["valores"] = {};
    let vacia = true;
    for (const [colNumber, campo] of mapa) {
      const v = cellToValue(row.getCell(colNumber).value);
      if (v !== null) {
        vacia = false;
        valores[campo] = v instanceof Date ? v.toISOString() : String(v).trim();
      }
    }
    if (!vacia) filas.push({ fila: rowNumber, valores });
  });
  return { ok: true, filas };
}
