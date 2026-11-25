import { z } from "zod";

/**
 * Plantillas cerradas de las frases de la animadora. El endpoint de voz
 * solo acepta estos tipos estructurados — nunca texto libre — para evitar
 * abuso de créditos de ElevenLabs desde cualquier sesión autenticada.
 */

const textoCorto = z.string().trim().min(1).max(150);

export const vozRequestSchema = z.discriminatedUnion("tipo", [
  z.object({
    tipo: z.literal("inicio"),
    nombreSorteo: textoCorto,
  }),
  z.object({
    tipo: z.literal("intro-ganador"),
  }),
  z.object({
    tipo: z.literal("ganador"),
    nombre: textoCorto,
    puesto: textoCorto.nullish(),
    departamento: textoCorto.nullish(),
  }),
  z.object({
    tipo: z.literal("reemplazo"),
  }),
  z.object({
    tipo: z.literal("cierre"),
  }),
]);

export type VozRequest = z.infer<typeof vozRequestSchema>;

/**
 * Palabras en MAYÚSCULAS sostenidas (típicas en datos de empleados) el TTS
 * las puede deletrear como siglas; se pasan a formato capitalizado.
 */
function capitalizar(palabra: string): string {
  if (palabra.length > 2 && palabra === palabra.toUpperCase()) {
    return palabra.charAt(0).toUpperCase() + palabra.slice(1).toLowerCase();
  }
  return palabra;
}

function normalizarNombre(texto: string): string {
  return texto.split(/(\s+)/).map((parte) => capitalizar(parte)).join("");
}

function detalleGanador(input: {
  nombre: string;
  puesto?: string | null;
  departamento?: string | null;
}): string {
  const nombre = normalizarNombre(input.nombre);
  const puesto = input.puesto?.trim()
    ? normalizarNombre(input.puesto.trim())
    : null;
  const departamento = input.departamento?.trim()
    ? normalizarNombre(input.departamento.trim())
    : null;
  if (puesto && departamento) {
    return `${nombre}, ${puesto} del departamento de ${departamento}`;
  }
  if (puesto) return `${nombre}, ${puesto}`;
  if (departamento) return `${nombre}, del departamento de ${departamento}`;
  return nombre;
}

/** Construye el texto exacto a sintetizar para un tipo de frase. */
export function construirFrase(input: VozRequest): string {
  switch (input.tipo) {
    case "inicio":
      return `¡Bienvenidos! Comienza el sorteo ${input.nombreSorteo}.`;
    case "intro-ganador":
      // Fija y compartida entre todos los sorteos: se sintetiza una sola
      // vez y queda en caché para siempre.
      return "¡Y el ganador es!";
    case "ganador":
      // Frase exclamada e independiente (sin número ni elipsis): suena
      // natural encadenada tras "¡Y el ganador es!" y mantiene el texto
      // variable lo más corto posible (menos caracteres sintetizados).
      return `¡${detalleGanador(input)}!`;
    case "reemplazo":
      return "El ganador no se encuentra presente. Sorteamos un reemplazo.";
    case "cierre":
      return "¡Felicidades a todos los ganadores!";
  }
}
