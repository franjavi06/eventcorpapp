import { prisma } from "@/lib/prisma";
import { NotFoundError } from "@/lib/errors";

export async function getReporteEvento(eventoId: string) {
  const evento = await prisma.evento.findUnique({
    where: { id: eventoId },
    include: {
      empresas: {
        include: {
          empresa: {
            select: { id: true, codigo: true, nombre: true, activo: true },
          },
        },
        orderBy: { empresa: { nombre: "asc" } },
      },
    },
  });
  if (!evento) throw new NotFoundError("Evento no encontrado");

  const [participantes, asistentesRows, elegibles, sorteos, ganadores] =
    await prisma.$transaction([
      prisma.eventoParticipante.count({ where: { eventoId } }),
      prisma.eventoParticipante.findMany({
        where: { eventoId, asistencia: { isNot: null } },
        orderBy: { asistencia: { registradoAt: "asc" } },
        select: {
          id: true,
          empleado: {
            select: {
              codigo: true,
              nombres: true,
              apellidos: true,
              puesto: true,
              departamento: true,
              zona: true,
              empresa: { select: { nombre: true, codigo: true } },
            },
          },
          asistencia: { select: { registradoAt: true } },
        },
      }),
      prisma.eventoParticipante.count({
        where: {
          eventoId,
          participaSorteos: true,
          empleado: { activo: true, empresa: { activo: true } },
        },
      }),
    prisma.sorteo.findMany({
      where: { eventoId },
      orderBy: [{ orden: "asc" }, { nombre: "asc" }],
      include: {
        _count: { select: { reglas: true, ejecuciones: true } },
        ejecuciones: {
          where: { estado: { in: ["COMPLETADA", "PARCIAL"] } },
          select: {
            id: true,
            estado: true,
            ejecutadoAt: true,
            ejecutadoPor: true,
          },
          take: 1,
        },
      },
    }),
    prisma.sorteoGanador.findMany({
      where: { eventoId },
      orderBy: [{ createdAt: "asc" }, { posicion: "asc" }],
      include: {
        participante: {
          include: {
            empleado: {
              select: {
                codigo: true,
                nombres: true,
                apellidos: true,
                puesto: true,
                departamento: true,
                zona: true,
                clasificacion: true,
                empresa: { select: { nombre: true } },
              },
            },
          },
        },
        ejecucion: {
          include: {
            sorteo: { select: { id: true, nombre: true } },
          },
        },
        reemplazadoCon: {
          include: {
            participante: {
              include: {
                empleado: {
                  select: { codigo: true, nombres: true, apellidos: true },
                },
              },
            },
          },
        },
      },
    }),
  ]);

  const empresas = await Promise.all(
    evento.empresas.map(async ({ empresa }) => {
      const [total, asistidos] = await prisma.$transaction([
        prisma.eventoParticipante.count({
          where: { eventoId, empresaId: empresa.id },
        }),
        prisma.eventoParticipante.count({
          where: {
            eventoId,
            empresaId: empresa.id,
            asistencia: { isNot: null },
          },
        }),
      ]);
      return { ...empresa, participantes: total, asistencias: asistidos };
    }),
  );

  return {
    evento: {
      id: evento.id,
      codigo: evento.codigo,
      nombre: evento.nombre,
      estado: evento.estado,
      fechaInicio: evento.fechaInicio,
      fechaFin: evento.fechaFin,
      ubicacion: evento.ubicacion,
    },
    totales: {
      empresas: evento.empresas.length,
      participantes,
      asistencias: asistentesRows.length,
      elegibles,
      sorteos: sorteos.length,
      ganadores: ganadores.filter((g) => g.estado === "VALIDO").length,
    },
    empresas,
    asistentes: asistentesRows.map((p) => ({
      id: p.id,
      codigo: p.empleado.codigo,
      nombres: p.empleado.nombres,
      apellidos: p.empleado.apellidos,
      empleado: `${p.empleado.nombres} ${p.empleado.apellidos}`,
      puesto: p.empleado.puesto,
      departamento: p.empleado.departamento,
      zona: p.empleado.zona,
      empresa: p.empleado.empresa.nombre,
      registradoAt: p.asistencia?.registradoAt ?? null,
    })),
    sorteos: sorteos.map((s) => ({
      id: s.id,
      nombre: s.nombre,
      estado: s.estado,
      cantidadGanadores: s.cantidadGanadores,
      adjudicados: ganadores.filter(
        (g) => g.ejecucion.sorteo.id === s.id && g.estado === "VALIDO",
      ).length,
      ejecucionParcial: s.ejecuciones[0]?.estado === "PARCIAL",
      reglas: s._count.reglas,
      ejecuciones: s._count.ejecuciones,
      ejecutadoAt: s.ejecuciones[0]?.ejecutadoAt ?? null,
      ejecutadoPor: s.ejecuciones[0]?.ejecutadoPor ?? null,
    })),
    ganadores: ganadores
      .filter((g) => g.estado === "VALIDO")
      .map((g) => ({
        id: g.id,
        empleado: `${g.participante.empleado.nombres} ${g.participante.empleado.apellidos}`,
        codigoEmpleado: g.participante.empleado.codigo,
        puesto: g.participante.empleado.puesto,
        departamento: g.participante.empleado.departamento,
        zona: g.participante.empleado.zona,
        clasificacion: g.participante.empleado.clasificacion,
        empresa: g.participante.empleado.empresa.nombre,
        sorteo: g.ejecucion.sorteo.nombre,
        esReemplazo: g.reemplazaAGanadorId !== null,
        esAdicional: g.ejecucion.esAdicional,
        creadoAt: g.createdAt,
      })),
    reemplazos: ganadores
      .filter((g) => g.estado === "AUSENTE")
      .map((g) => ({
        id: g.id,
        empleado: `${g.participante.empleado.nombres} ${g.participante.empleado.apellidos}`,
        codigoEmpleado: g.participante.empleado.codigo,
        empresa: g.participante.empleado.empresa.nombre,
        sorteo: g.ejecucion.sorteo.nombre,
        motivo: g.motivoAusencia,
        reemplazadoAt: g.reemplazadoAt,
        reemplazadoPor: g.reemplazadoPor,
        sustituto: g.reemplazadoCon
          ? `${g.reemplazadoCon.participante.empleado.nombres} ${g.reemplazadoCon.participante.empleado.apellidos}`
          : null,
        codigoSustituto: g.reemplazadoCon
          ? g.reemplazadoCon.participante.empleado.codigo
          : null,
      })),
  };
}

export async function getReporteGlobal() {
  const [
    empresas,
    empleados,
    empleadosActivos,
    todosEstados,
    sorteosFinalizados,
    ganadores,
    eventos,
  ] = await prisma.$transaction([
    prisma.empresa.count(),
    prisma.empleado.count(),
    prisma.empleado.count({ where: { activo: true } }),
    prisma.evento.findMany({ select: { estado: true } }),
    prisma.sorteo.count({ where: { estado: "FINALIZADO" } }),
    prisma.sorteoGanador.count({ where: { estado: "VALIDO" } }),
    prisma.evento.findMany({
      orderBy: { fechaInicio: "desc" },
      take: 20,
      select: {
        id: true,
        codigo: true,
        nombre: true,
        estado: true,
        fechaInicio: true,
        _count: { select: { empresas: true } },
      },
    }),
  ]);

  const statsPorEvento = await Promise.all(
    eventos.map(async (e) => {
      const [participantes, asistencias, sorteos, ganadoresEvento] =
        await prisma.$transaction([
          prisma.eventoParticipante.count({ where: { eventoId: e.id } }),
          prisma.eventoParticipante.count({
            where: { eventoId: e.id, asistencia: { isNot: null } },
          }),
          prisma.sorteo.count({ where: { eventoId: e.id } }),
          prisma.sorteoGanador.count({
            where: { eventoId: e.id, estado: "VALIDO" },
          }),
        ]);
      return {
        eventoId: e.id,
        participantes,
        asistencias,
        sorteos,
        ganadores: ganadoresEvento,
      };
    }),
  );
  const statsMap = new Map(statsPorEvento.map((s) => [s.eventoId, s]));

  const eventosPorEstado: Record<string, number> = {};
  for (const e of todosEstados) {
    eventosPorEstado[e.estado] = (eventosPorEstado[e.estado] ?? 0) + 1;
  }

  return {
    totales: {
      empresas,
      empleados,
      empleadosActivos,
      eventos: todosEstados.length,
      eventosPorEstado,
      sorteosFinalizados,
      ganadores,
    },
    eventos: eventos.map((e) => ({
      id: e.id,
      codigo: e.codigo,
      nombre: e.nombre,
      estado: e.estado,
      fechaInicio: e.fechaInicio,
      empresas: e._count.empresas,
      participantes: statsMap.get(e.id)?.participantes ?? 0,
      asistencias: statsMap.get(e.id)?.asistencias ?? 0,
      sorteos: statsMap.get(e.id)?.sorteos ?? 0,
      ganadores: statsMap.get(e.id)?.ganadores ?? 0,
    })),
  };
}
