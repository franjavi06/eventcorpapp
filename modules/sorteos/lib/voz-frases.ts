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
    tipo: z.literal("ganador"),
    posicion: z.coerce.number().int().min(1).max(999),
    nombre: textoCorto,
    empresa: textoCorto,
  }),
  z.object({
    tipo: z.literal("reemplazo"),
  }),
  z.object({
    tipo: z.literal("cierre"),
  }),
]);

export type VozRequest = z.infer<typeof vozRequestSchema>;

/** Construye el texto exacto a sintetizar para un tipo de frase. */
export function construirFrase(input: VozRequest): string {
  switch (input.tipo) {
    case "inicio":
      return `¡Bienvenidos! Comienza el sorteo ${input.nombreSorteo}.`;
    case "ganador":
      return `¡Y el ganador número ${input.posicion} es… ${input.nombre}, de ${input.empresa}!`;
    case "reemplazo":
      return "El ganador no se encuentra presente. Sorteamos un reemplazo.";
    case "cierre":
      return "¡Felicidades a todos los ganadores!";
  }
}
