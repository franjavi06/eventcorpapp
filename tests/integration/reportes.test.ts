import { beforeEach, describe, expect, it } from "vitest";

import ExcelJS from "exceljs";

import {
  createEmpleado,
} from "@/modules/empleados/services/empleado.service";
import { createEmpresa } from "@/modules/empresas/services/empresa.service";
import {
  addEmpresaToEvento,
  createEvento,
} from "@/modules/eventos/services/evento.service";
import { checkIn } from "@/modules/participantes/services/participante.service";
import {
  buildEventoReporteExcel,
  buildEventoReportePdf,
  buildGlobalReporteExcel,
  buildGlobalReportePdf,
} from "@/modules/reportes/services/reporte-export.service";
import { getReporteEvento } from "@/modules/reportes/services/reporte.service";
import {
  agregarGanadoresAdicionales,
  ejecutarSorteo,
  listEjecuciones,
  reemplazarGanadorAusente,
} from "@/modules/sorteos/services/ejecucion.service";
import {
  createSorteo,
  updateSorteo,
} from "@/modules/sorteos/services/sorteo.service";
import { cleanDatabase } from "./helpers";

const EMPRESA = {
  codigo: "ACME",
  nombre: "Acme",
  clasificacion: null,
  ubicacion: null,
};

const EVENTO = {
  codigo: "EVT-1",
  nombre: "Evento Anual",
  descripcion: null,
  ubicacion: null,
  fechaInicio: new Date("2026-12-18T18:00:00Z"),
  fechaFin: new Date("2026-12-18T23:00:00Z"),
};

async function setupConGanador() {
  const empresa = await createEmpresa(EMPRESA);
  const evento = await createEvento(EVENTO);
  await addEmpresaToEvento(evento.id, { empresaId: empresa.id });
  for (let i = 1; i <= 3; i++) {
    const e = await createEmpleado({
      empresaId: empresa.id,
      codigo: `E-${i}`,
      identificacion: null,
      nombres: `Empleado${i}`,
      apellidos: "Test",
      correo: null,
      departamento: null,
      puesto: null,
      zona: null,
      clasificacion: null,
      fechaIngreso: new Date("2020-01-15"),
    });
    await checkIn(evento.id, { empleadoId: e.id });
  }
  const sorteo = await createSorteo(evento.id, {
    nombre: "Premio $500",
    descripcion: null,
    cantidadGanadores: 1,
    orden: 0,
    asistenciaObligatoria: true,
  });
  await updateSorteo(sorteo.id, { estado: "ACTIVO" });
  await ejecutarSorteo(sorteo.id);
  return { empresa, evento, sorteo };
}

async function loadWorkbook(buffer: Buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(new Uint8Array(buffer).buffer as ArrayBuffer);
  return wb;
}

describe("exportación de reportes", () => {
  beforeEach(cleanDatabase);

  it("genera el Excel del evento con las hojas esperadas", async () => {
    const { evento } = await setupConGanador();

    const { buffer, filename } = await buildEventoReporteExcel(evento.id);

    expect(filename).toBe("reporte-EVT-1.xlsx");
    expect(buffer.subarray(0, 2).toString()).toBe("PK");

    const wb = await loadWorkbook(buffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      "Resumen",
      "Sorteos",
      "Ganadores",
      "Asistencia",
      "Participantes",
    ]);

    const ganadores = wb.getWorksheet("Ganadores");
    expect(ganadores?.rowCount).toBeGreaterThan(1);

    const asistencia = wb.getWorksheet("Asistencia");
    expect(asistencia?.rowCount).toBe(4); // encabezado + 3 ponchados

    const participantes = wb.getWorksheet("Participantes");
    expect(participantes?.rowCount).toBe(4); // encabezado + 3 empleados
  });

  it("expone en asistentes solo a quienes hicieron check-in", async () => {
    const { empresa, evento } = await setupConGanador();
    // Participante inscrito sin asistencia (creado tras los 3 con check-in)
    await createEmpleado({
      empresaId: empresa.id,
      codigo: "E-SIN-ASISTENCIA",
      identificacion: null,
      nombres: "Sin",
      apellidos: "Asistencia",
      correo: null,
      departamento: null,
      puesto: null,
      zona: null,
      clasificacion: null,
      fechaIngreso: new Date("2020-01-15"),
    }).then((e) =>
      import("@/modules/participantes/services/participante.service").then(
        (m) => m.addParticipante(evento.id, { empleadoId: e.id }),
      ),
    );

    const reporte = await getReporteEvento(evento.id);

    expect(reporte.asistentes).toHaveLength(3);
    expect(reporte.totales.asistencias).toBe(3);
    expect(reporte.totales.participantes).toBe(4);
    expect(
      reporte.asistentes.every((a) => a.registradoAt instanceof Date),
    ).toBe(true);
    // Orden de llegada ascendente
    const horas = reporte.asistentes.map((a) => a.registradoAt!.getTime());
    expect([...horas].sort((x, y) => x - y)).toEqual(horas);
  });

  it("genera el PDF del evento en formato válido", async () => {
    const { evento } = await setupConGanador();

    const { buffer, filename } = await buildEventoReportePdf(evento.id);

    expect(filename).toBe("reporte-EVT-1.pdf");
    expect(buffer.subarray(0, 5).toString()).toBe("%PDF-");
    expect(buffer.subarray(-6).toString()).toContain("%%EOF");
  });

  it("genera el Excel global con Resumen Global y Eventos", async () => {
    await setupConGanador();

    const { buffer, filename } = await buildGlobalReporteExcel();

    expect(filename).toBe("reporte-global.xlsx");
    expect(buffer.subarray(0, 2).toString()).toBe("PK");

    const wb = await loadWorkbook(buffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      "Resumen Global",
      "Eventos",
    ]);
    expect(wb.getWorksheet("Eventos")?.rowCount).toBe(2);
  });

  it("genera el PDF global en formato válido aun sin datos", async () => {
    const { buffer, filename } = await buildGlobalReportePdf();

    expect(filename).toBe("reporte-global.pdf");
    expect(buffer.subarray(0, 5).toString()).toBe("%PDF-");
    expect(buffer.subarray(-6).toString()).toContain("%%EOF");
  });

  it("reporta solo ganadores VALIDO y expone los reemplazos", async () => {
    const { evento, sorteo } = await setupConGanador();
    const [eje] = await listEjecuciones(sorteo.id);
    await reemplazarGanadorAusente(evento.id, sorteo.id, eje.ganadores[0].id);

    const reporte = await getReporteEvento(evento.id);

    expect(reporte.totales.ganadores).toBe(1); // solo el válido
    expect(reporte.ganadores).toHaveLength(1);
    expect(reporte.ganadores[0].esReemplazo).toBe(true);
    expect(reporte.reemplazos).toHaveLength(1);
    expect(reporte.reemplazos[0].sustituto).toBe(reporte.ganadores[0].empleado);
  });

  it("agrega la hoja Reemplazos y marca Tipo en Ganadores solo cuando hay ausentes", async () => {
    const { evento, sorteo } = await setupConGanador();
    const [eje] = await listEjecuciones(sorteo.id);
    await reemplazarGanadorAusente(evento.id, sorteo.id, eje.ganadores[0].id);

    const { buffer } = await buildEventoReporteExcel(evento.id);
    const wb = await loadWorkbook(buffer);

    expect(wb.worksheets.map((w) => w.name)).toContain("Reemplazos");
    expect(wb.getWorksheet("Reemplazos")?.rowCount).toBe(2);
    const ganadores = wb.getWorksheet("Ganadores");
    expect(ganadores?.getRow(2).getCell(9).value).toBe("Titular / Reemplazo");
  });

  it("marca los ganadores adicionales en el reporte y el Excel", async () => {
    const { evento, sorteo } = await setupConGanador();
    await agregarGanadoresAdicionales(evento.id, sorteo.id, {
      cantidad: 1,
      motivo: "Premio extra",
      cuota: null,
    });

    const reporte = await getReporteEvento(evento.id);
    expect(reporte.totales.ganadores).toBe(2);
    expect(reporte.ganadores.filter((g) => g.esAdicional)).toHaveLength(1);

    const { buffer } = await buildEventoReporteExcel(evento.id);
    const wb = await loadWorkbook(buffer);
    const ganadores = wb.getWorksheet("Ganadores");
    const tipos = [2, 3].map((r) => ganadores?.getRow(r).getCell(9).value);
    expect(tipos).toContain("Adicional");
    expect(tipos).toContain("Titular");
  });
});
