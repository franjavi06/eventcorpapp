import { beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { createEmpresa } from "@/modules/empresas/services/empresa.service";
import { createEmpleado } from "@/modules/empleados/services/empleado.service";
import {
  addEmpresaToEvento,
  createEvento,
} from "@/modules/eventos/services/evento.service";
import { importAsistencias } from "@/modules/participantes/services/asistencia-import.service";
import { cleanDatabase } from "./helpers";

const EMPRESA = {
  codigo: "ACME",
  nombre: "Acme",
  clasificacion: null,
  ubicacion: null,
};

const EVENTO = {
  codigo: "EVT-IMP",
  nombre: "Evento Import",
  descripcion: null,
  ubicacion: null,
  fechaInicio: new Date("2026-12-18T18:00:00Z"),
  fechaFin: new Date("2026-12-18T23:00:00Z"),
};

const empleadoInput = (empresaId: string, over: object = {}) => ({
  empresaId,
  codigo: "E-1",
  identificacion: null,
  nombres: "Ana",
  apellidos: "Lopez",
  correo: `ana-${Math.random()}@example.com`,
  departamento: null,
  puesto: null,
  zona: null,
  clasificacion: null,
  fechaIngreso: new Date("2020-01-15"),
  ...over,
});

async function setup() {
  const empresa = await createEmpresa(EMPRESA);
  const evento = await createEvento(EVENTO);
  await addEmpresaToEvento(evento.id, { empresaId: empresa.id });
  return { empresa, evento };
}

describe("importAsistencias", () => {
  beforeEach(cleanDatabase);

  it("poncha e inscribe empleados por código", async () => {
    const { empresa, evento } = await setup();
    await createEmpleado(empleadoInput(empresa.id, { codigo: "001" }));
    await createEmpleado(empleadoInput(empresa.id, { codigo: "002" }));

    const resultado = await importAsistencias(evento.id, [
      { fila: 2, valores: { codigo: "001" } },
      { fila: 3, valores: { codigo: "002" } },
    ]);

    expect(resultado.registrados).toBe(2);
    expect(resultado.errores).toHaveLength(0);

    const participantes = await prisma.eventoParticipante.findMany({
      where: { eventoId: evento.id },
      include: { asistencia: true },
    });
    expect(participantes).toHaveLength(2);
    expect(participantes.every((p) => p.asistencia !== null)).toBe(true);
  });

  it("reporta códigos inexistentes sin abortar el lote", async () => {
    const { empresa, evento } = await setup();
    await createEmpleado(empleadoInput(empresa.id, { codigo: "001" }));

    const resultado = await importAsistencias(evento.id, [
      { fila: 2, valores: { codigo: "NOEXISTE" } },
      { fila: 3, valores: { codigo: "001" } },
    ]);

    expect(resultado.registrados).toBe(1);
    expect(resultado.errores).toHaveLength(1);
    expect(resultado.errores[0].fila).toBe(2);
    expect(resultado.errores[0].mensaje).toContain("NOEXISTE");
  });

  it("reporta duplicados dentro del archivo", async () => {
    const { empresa, evento } = await setup();
    await createEmpleado(empleadoInput(empresa.id, { codigo: "001" }));

    const resultado = await importAsistencias(evento.id, [
      { fila: 2, valores: { codigo: "001" } },
      { fila: 3, valores: { codigo: "001" } },
    ]);

    expect(resultado.registrados).toBe(1);
    expect(resultado.errores).toHaveLength(1);
    expect(resultado.errores[0].fila).toBe(3);
    expect(resultado.errores[0].mensaje).toContain("Duplicado");
  });

  it("reporta empleados que ya registraron asistencia", async () => {
    const { empresa, evento } = await setup();
    await createEmpleado(empleadoInput(empresa.id, { codigo: "001" }));

    const primero = await importAsistencias(evento.id, [
      { fila: 2, valores: { codigo: "001" } },
    ]);
    expect(primero.registrados).toBe(1);

    const segundo = await importAsistencias(evento.id, [
      { fila: 2, valores: { codigo: "001" } },
    ]);
    expect(segundo.registrados).toBe(0);
    expect(segundo.errores).toHaveLength(1);
    expect(segundo.errores[0].mensaje).toContain("ya registró");
  });

  it("rechaza empresa no habilitada en la columna empresa", async () => {
    const { empresa, evento } = await setup();
    await createEmpleado(empleadoInput(empresa.id, { codigo: "001" }));

    const resultado = await importAsistencias(evento.id, [
      { fila: 2, valores: { codigo: "001", empresa: "NOHAB" } },
    ]);

    expect(resultado.registrados).toBe(0);
    expect(resultado.errores).toHaveLength(1);
    expect(resultado.errores[0].mensaje).toContain("NOHAB");
  });

  it("reporta filas sin código", async () => {
    const { evento } = await setup();

    const resultado = await importAsistencias(evento.id, [
      { fila: 2, valores: {} },
    ]);

    expect(resultado.registrados).toBe(0);
    expect(resultado.errores[0].mensaje).toContain("código");
  });

  it("cada check-in queda auditado", async () => {
    const { empresa, evento } = await setup();
    await createEmpleado(empleadoInput(empresa.id, { codigo: "001" }));

    await importAsistencias(evento.id, [
      { fila: 2, valores: { codigo: "001" } },
    ]);

    const auditoria = await prisma.auditoria.findMany({
      where: { accion: "CHECK_IN" },
    });
    expect(auditoria).toHaveLength(1);
  });
});
