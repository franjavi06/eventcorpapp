import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  construirFrase,
  vozRequestSchema,
} from "@/modules/sorteos/lib/voz-frases";
import {
  cacheKeyVoz,
  obtenerAudioVoz,
  vozConfigurada,
} from "@/modules/sorteos/lib/voz";

describe("plantillas de voz", () => {
  it("construye frases en español para cada tipo", () => {
    expect(
      construirFrase({ tipo: "inicio", nombreSorteo: "Tablet Samsung" }),
    ).toBe("¡Bienvenidos! Comienza el sorteo Tablet Samsung.");
    expect(
      construirFrase({
        tipo: "ganador",
        posicion: 2,
        nombre: "Ana López",
        puesto: "Vendedora",
        departamento: "Ventas",
      }),
    ).toBe(
      "¡Y el ganador número 2 es, Ana López, Vendedora del departamento de Ventas!",
    );
    expect(construirFrase({ tipo: "reemplazo" })).toContain("reemplazo");
    expect(construirFrase({ tipo: "cierre" })).toContain("ganadores");
  });

  it("omite puesto/departamento ausentes y capitaliza nombres en mayúsculas", () => {
    expect(
      construirFrase({
        tipo: "ganador",
        posicion: 1,
        nombre: "JUAN CARLOS PÉREZ",
        puesto: null,
        departamento: null,
      }),
    ).toBe("¡Y el ganador número 1 es, Juan Carlos Pérez!");
    expect(
      construirFrase({
        tipo: "ganador",
        posicion: 3,
        nombre: "MARÍA LÓPEZ",
        puesto: "ANALISTA",
        departamento: null,
      }),
    ).toBe("¡Y el ganador número 3 es, María López, Analista!");
    expect(
      construirFrase({
        tipo: "ganador",
        posicion: 4,
        nombre: "Ana Ruiz",
        departamento: "OPERACIONES",
      }),
    ).toBe(
      "¡Y el ganador número 4 es, Ana Ruiz, del departamento de Operaciones!",
    );
  });

  it("la frase de ganador no contiene elipsis larga antes del nombre", () => {
    const frase = construirFrase({
      tipo: "ganador",
      posicion: 1,
      nombre: "Ana",
      puesto: null,
      departamento: null,
    });
    expect(frase).not.toContain("…");
    expect(frase).not.toContain("...");
  });

  it("valida el esquema y rechaza texto libre o tipos desconocidos", () => {
    expect(
      vozRequestSchema.safeParse({
        tipo: "ganador",
        posicion: 1,
        nombre: "Ana",
        puesto: "Vendedora",
        departamento: "Ventas",
      }).success,
    ).toBe(true);
    expect(vozRequestSchema.safeParse({ tipo: "decir", texto: "x" }).success)
      .toBe(false);
    expect(
      vozRequestSchema.safeParse({ tipo: "ganador", posicion: 0, nombre: "A" }).success,
    ).toBe(false);
    expect(vozRequestSchema.safeParse({ tipo: "inicio" }).success).toBe(false);
  });
});

describe("síntesis con caché", () => {
  let tempDir: string;
  const envBackup: Record<string, string | undefined> = {};

  const ENV_KEYS = [
    "ELEVENLABS_API_KEY",
    "ELEVENLABS_VOICE_ID",
    "ELEVENLABS_MODEL_ID",
    "VOZ_DIR",
  ];

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "eventcorp-voz-"));
    for (const key of ENV_KEYS) envBackup[key] = process.env[key];
    process.env.ELEVENLABS_API_KEY = "test-key";
    process.env.ELEVENLABS_VOICE_ID = "test-voice";
    delete process.env.ELEVENLABS_MODEL_ID;
    process.env.VOZ_DIR = tempDir;
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    for (const key of ENV_KEYS) {
      if (envBackup[key] === undefined) delete process.env[key];
      else process.env[key] = envBackup[key];
    }
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  function mockFetchOk(audio = Buffer.from("mp3-fake")) {
    const spy = vi.fn().mockResolvedValue(
      new Response(new Uint8Array(audio), {
        status: 200,
        headers: { "content-type": "audio/mpeg" },
      }),
    );
    vi.stubGlobal("fetch", spy);
    return spy;
  }

  it("vozConfigurada requiere clave y voz", () => {
    expect(vozConfigurada()).toBe(true);
    delete process.env.ELEVENLABS_API_KEY;
    expect(vozConfigurada()).toBe(false);
  });

  it("sin configuración devuelve null sin llamar a la API", async () => {
    delete process.env.ELEVENLABS_API_KEY;
    const spy = mockFetchOk();
    expect(await obtenerAudioVoz("hola")).toBeNull();
    expect(spy).not.toHaveBeenCalled();
  });

  it("sintetiza y persiste en caché; segunda llamada no golpea la API", async () => {
    const spy = mockFetchOk();
    const audio = await obtenerAudioVoz("frase de prueba");
    expect(audio?.toString()).toBe("mp3-fake");
    expect(spy).toHaveBeenCalledTimes(1);
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("text-to-speech/test-voice");
    expect((init?.headers as Record<string, string>)["xi-api-key"]).toBe(
      "test-key",
    );

    const archivo = path.join(
      tempDir,
      `${cacheKeyVoz("frase de prueba")}.mp3`,
    );
    expect((await fs.readFile(archivo)).toString()).toBe("mp3-fake");

    const segundo = await obtenerAudioVoz("frase de prueba");
    expect(segundo?.toString()).toBe("mp3-fake");
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("textos distintos generan claves de caché distintas", async () => {
    const spy = mockFetchOk();
    await obtenerAudioVoz("una frase");
    await obtenerAudioVoz("otra frase");
    expect(spy).toHaveBeenCalledTimes(2);
    expect(cacheKeyVoz("una frase")).not.toBe(cacheKeyVoz("otra frase"));
  });

  it("fallo de la API devuelve null sin lanzar", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("err", { status: 429 })),
    );
    expect(await obtenerAudioVoz("texto")).toBeNull();
  });

  it("error de red devuelve null sin lanzar", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("sin internet")),
    );
    expect(await obtenerAudioVoz("texto")).toBeNull();
  });
});
