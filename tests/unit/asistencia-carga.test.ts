import { Workbook } from "exceljs";
import { describe, expect, it } from "vitest";

import { extraerFilasAsistencia } from "@/modules/participantes/lib/asistencia-carga";

async function buildSheet(rows: (string | number | null)[][]) {
  const wb = new Workbook();
  const sheet = wb.addWorksheet("asistencia");
  for (const row of rows) sheet.addRow(row);
  return sheet;
}

describe("extraerFilasAsistencia", () => {
  it("extrae filas con codigo y empresa", async () => {
    const sheet = await buildSheet([
      ["codigo", "empresa"],
      ["00123", "IB"],
      ["00456", "LFB"],
    ]);
    const resultado = extraerFilasAsistencia(sheet);
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.filas).toHaveLength(2);
    expect(resultado.filas[0]).toEqual({
      fila: 2,
      valores: { codigo: "00123", empresa: "IB" },
    });
    expect(resultado.filas[1].valores.codigo).toBe("00456");
  });

  it("falla si falta la columna codigo", async () => {
    const sheet = await buildSheet([
      ["empresa", "nombre"],
      ["IB", "Juan"],
    ]);
    const resultado = extraerFilasAsistencia(sheet);
    expect(resultado.ok).toBe(false);
    if (resultado.ok) return;
    expect(resultado.faltantes).toEqual(["codigo"]);
  });

  it("acepta variantes de encabezados con mayúsculas y acentos", async () => {
    const sheet = await buildSheet([
      ["Código Empleado", "EMPRESA"],
      ["00123", "IB"],
    ]);
    const resultado = extraerFilasAsistencia(sheet);
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.filas[0].valores.codigo).toBe("00123");
    expect(resultado.filas[0].valores.empresa).toBe("IB");
  });

  it("la columna empresa es opcional", async () => {
    const sheet = await buildSheet([
      ["codigo"],
      ["00123"],
    ]);
    const resultado = extraerFilasAsistencia(sheet);
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.filas[0].valores.empresa).toBeUndefined();
  });

  it("omite filas vacías y convierte códigos numéricos a string", async () => {
    const sheet = await buildSheet([
      ["codigo", "empresa"],
      [null, null],
      [123, "IB"],
    ]);
    const resultado = extraerFilasAsistencia(sheet);
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.filas).toHaveLength(1);
    expect(resultado.filas[0].fila).toBe(3);
    expect(resultado.filas[0].valores.codigo).toBe("123");
  });

  it("conserva ceros a la izquierda en códigos de texto", async () => {
    const sheet = await buildSheet([
      ["codigo"],
      ["00871"],
    ]);
    const resultado = extraerFilasAsistencia(sheet);
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.filas[0].valores.codigo).toBe("00871");
  });
});
