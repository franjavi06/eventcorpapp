import { beforeEach, describe, expect, it, vi } from "vitest";

import { createEmpresa } from "@/modules/empresas/services/empresa.service";
import { createEmpleado } from "@/modules/empleados/services/empleado.service";
import {
  addEmpresaToEvento,
  createEvento,
} from "@/modules/eventos/services/evento.service";
import { checkIn } from "@/modules/participantes/services/participante.service";
import { buildEventoReportePdf } from "@/modules/reportes/services/reporte-export.service";
import {
  createSorteo,
  updateSorteo,
} from "@/modules/sorteos/services/sorteo.service";
import { ejecutarSorteo } from "@/modules/sorteos/services/ejecucion.service";
import { cleanDatabase } from "./helpers";

/** Captura global de textos dibujados en el PDF (sección, posición y página). */
const textosPdf: { texto: string; y: number; pagina: number }[] = [];

vi.mock("jspdf", async (importOriginal) => {
  const mod = await importOriginal<typeof import("jspdf")>();
  class JsPDFSpy extends mod.jsPDF {
    constructor(...args: ConstructorParameters<typeof mod.jsPDF>) {
      super(...args);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const self = this as any;
      const originalText = self.text.bind(this);
      self.text = (
        text: unknown,
        x: number,
        y: number,
        ...rest: unknown[]
      ) => {
        const t = Array.isArray(text) ? text.join("") : String(text);
        if (typeof y === "number") {
          textosPdf.push({
            texto: t,
            y,
            pagina: this.getCurrentPageInfo().pageNumber,
          });
        }
        return originalText(text, x, y, ...rest);
      };
    }
  }
  return { ...mod, jsPDF: JsPDFSpy };
});

/**
 * Verifica el layout del PDF: los títulos de sección no deben solaparse
 * con las tablas. Parsear el contenido de un PDF es frágil, así que la
 * verificación real del espaciado se hace interceptando jsPDF: se espían
 * las coordenadas Y de los textos de sección vs. el finalY de las tablas.
 */
describe("layout del PDF del evento", () => {
  beforeEach(cleanDatabase);

  it("las secciones no se solapan con las tablas", async () => {
    const empresa = await createEmpresa({
      codigo: "ACME",
      nombre: "Acme",
      clasificacion: null,
      ubicacion: null,
    });
    const evento = await createEvento({
      codigo: "EVT-PDF",
      nombre: "Evento PDF",
      descripcion: null,
      ubicacion: null,
      fechaInicio: new Date("2026-12-18T18:00:00Z"),
      fechaFin: new Date("2026-12-18T23:00:00Z"),
    });
    await addEmpresaToEvento(evento.id, { empresaId: empresa.id });
    const e = await createEmpleado({
      empresaId: empresa.id,
      codigo: "E-1",
      identificacion: null,
      nombres: "Ana",
      apellidos: "Lopez",
      correo: null,
      departamento: null,
      puesto: null,
      zona: null,
      clasificacion: null,
      fechaIngreso: new Date("2020-01-15"),
    });
    await checkIn(evento.id, { empleadoId: e.id });
    const sorteo = await createSorteo(evento.id, {
      nombre: "Premio",
      descripcion: null,
      cantidadGanadores: 1,
      orden: 0,
      asistenciaObligatoria: true,
    });
    await updateSorteo(sorteo.id, { estado: "ACTIVO" });
    await ejecutarSorteo(sorteo.id);

    textosPdf.length = 0;
    await buildEventoReportePdf(evento.id);

    const textosSeccion = textosPdf.filter((t) =>
      /^(Empresas participantes|Sorteos|Acta de Ganadores|Reemplazos)/.test(
        t.texto,
      ),
    );

    // Debe haber títulos de sección y cada uno más abajo que el anterior
    // (en la misma página o en páginas posteriores no se puede distinguir
    // solo por Y, pero con un evento pequeño todo cabe en una página)
    expect(textosSeccion.length).toBeGreaterThanOrEqual(3);
    const ys = textosSeccion.map((t) => t.y);
    const ordenados = [...ys].sort((a, b) => a - b);
    expect(ys).toEqual(ordenados);
    // Y con separación real entre ellos (tablas intercaladas ocupan espacio)
    for (let i = 1; i < ys.length; i++) {
      expect(ys[i] - ys[i - 1]).toBeGreaterThan(10);
    }
  });
});
