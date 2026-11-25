import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const TTS_TIMEOUT_MS = 15000;
const MAX_TEXTO_LEN = 500;

export function vozConfigurada(): boolean {
  return Boolean(
    process.env.ELEVENLABS_API_KEY?.trim() &&
      process.env.ELEVENLABS_VOICE_ID?.trim(),
  );
}

function vozBaseDir(): string {
  return (
    process.env.VOZ_DIR ?? path.join(process.cwd(), "data", "audio", "voz")
  );
}

/** Clave de caché estable: misma voz+modelo+texto → mismo archivo. */
export function cacheKeyVoz(texto: string): string {
  const voice = process.env.ELEVENLABS_VOICE_ID?.trim() ?? "";
  const model = process.env.ELEVENLABS_MODEL_ID?.trim() ?? "eleven_flash_v2_5";
  return createHash("sha256")
    .update(`${voice}|${model}|${texto}`)
    .digest("hex")
    .slice(0, 32);
}

async function sintetizar(texto: string): Promise<Buffer | null> {
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  const voiceId = process.env.ELEVENLABS_VOICE_ID?.trim();
  if (!apiKey || !voiceId) return null;

  const modelId =
    process.env.ELEVENLABS_MODEL_ID?.trim() ?? "eleven_flash_v2_5";
  try {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
          "content-type": "application/json",
          accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text: texto.slice(0, MAX_TEXTO_LEN),
          model_id: modelId,
          language_code: "es",
          voice_settings: {
            // Estabilidad alta: menos artifacts y menos divagaciones del
            // modelo a media frase (p. ej. cambios de idioma espurios).
            stability: 0.75,
            similarity_boost: 0.75,
            use_speaker_boost: true,
          },
        }),
        signal: AbortSignal.timeout(TTS_TIMEOUT_MS),
      },
    );
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  } catch {
    return null;
  }
}

// Evita síntesis duplicadas concurrentes del mismo texto (prefetch en paralelo).
const pendientes = new Map<string, Promise<Buffer | null>>();

/**
 * Obtiene el audio de un texto: primero caché en disco; si no existe,
 * sintetiza con ElevenLabs y lo persiste. Cualquier fallo devuelve null
 * (la voz es un extra: la ruleta nunca se bloquea por ella).
 */
export async function obtenerAudioVoz(
  texto: string,
): Promise<Buffer | null> {
  if (!vozConfigurada() || !texto.trim()) return null;

  const clave = cacheKeyVoz(texto);
  const filePath = path.join(vozBaseDir(), `${clave}.mp3`);
  try {
    return await fs.readFile(filePath);
  } catch {
    // no está en caché — sintetizar
  }

  const existente = pendientes.get(clave);
  if (existente) return existente;

  const promesa = (async () => {
    const audio = await sintetizar(texto);
    if (!audio) return null;
    try {
      await fs.mkdir(vozBaseDir(), { recursive: true });
      await fs.writeFile(filePath, audio);
    } catch {
      // sin disco no hay caché, pero el audio igual se devuelve
    }
    return audio;
  })().finally(() => {
    pendientes.delete(clave);
  });
  pendientes.set(clave, promesa);
  return promesa;
}
