import { Workbook } from "exceljs";
import { beforeEach, describe, expect, it } from "vitest";

import { createEmpresa } from "@/modules/empresas/services/empresa.service";
import { createEmpleado } from "@/modules/empleados/services/empleado.service";
import { buildEmpleadosExcel } from "@/modules/empleados/services/empleado-export.service";
import { cleanDatabase } from "./helpers";

const EMPRESA = {
  codigo: "ACME",
  nombre: "Acme",
  clasificacion: null,
  ubicacion: null,
};

const empleadoInput = (empresaId: string, over: object = {}) => ({
  empresaId,
  codigo: "E-1",
  identificacion: null,
  nombres: "Ana",
  apellidos: "Lopez",
  correo: `ana-${Math.random()}@example.com`,
  departamento: "Ventas",
  puesto: "Vendedora",
  zona: null,
  clasificacion: null,
  fechaIngreso: new Date("2020-01-15"),
  ...over,
});

async function leerExcel(buffer: Buffer) {
  const wb = new Workbook();
  await wb.xlsx.load(buffer as never);
  const sheet = wb.worksheets[0];
  const filas: unknown[][] = [];
  sheet.eachRow((row, n) => {
    if (n > 1) filas.push((row.values as unknown[]).slice(1));
  });
  return filas;
}

describe("buildEmpleadosExcel", () => {
  beforeEach(cleanDatabase);

  it("exporta empleados con sus columnas", async () => {
    const empresa = await createEmpresa(EMPRESA);
    await createEmpleado(empleadoInput(empresa.id, { codigo: "001" }));

    const { buffer, filename } = await buildEmpleadosExcel({ activo: "all" });
    expect(filename).toMatch(/^empleados-\d{4}-\d{2}-\d{2}\.xlsx$/);

    const filas = await leerExcel(buffer);
    expect(filas).toHaveLength(1);
    const [empresaNombre, empresaCodigo, codigo, , apellidos, nombres] =
      filas[0] as string[];
    expect(empresaNombre).toBe("Acme");
    expect(empresaCodigo).toBe("ACME");
    expect(codigo).toBe("001");
    expect(apellidos).toBe("Lopez");
    expect(nombres).toBe("Ana");
  });

  it("aplica el filtro de búsqueda", async () => {
    const empresa = await createEmpresa(EMPRESA);
    await createEmpleado(empleadoInput(empresa.id, { codigo: "001", nombres: "Ana" }));
    await createEmpleado(empleadoInput(empresa.id, { codigo: "002", nombres: "Pedro" }));

    const { buffer } = await buildEmpleadosExcel({ q: "pedro", activo: "all" });
    const filas = await leerExcel(buffer);
    expect(filas).toHaveLength(1);
    expect((filas[0] as string[])[2]).toBe("002");
  });

  it("filtra por estado activo", async () => {
    const empresa = await createEmpresa(EMPRESA);
    await createEmpleado(empleadoInput(empresa.id, { codigo: "001" }));
    const inactivo = await createEmpleado(empleadoInput(empresa.id, { codigo: "002" }));
    const { updateEmpleado } = await import("@/modules/empleados/services/empleado.service");
    await updateEmpleado(inactivo.id, { activo: false });

    const activos = await buildEmpleadosExcel({ activo: "true" });
    expect(await leerExcel(activos.buffer)).toHaveLength(1);

    const todos = await buildEmpleadosExcel({ activo: "all" });
    expect(await leerExcel(todos.buffer)).toHaveLength(2);
  });
});
