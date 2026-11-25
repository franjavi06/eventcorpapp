import { NextResponse } from "next/server";

import { getCurrentUser } from "@/modules/auth/services/auth.service";
import {
  construirFrase,
  vozRequestSchema,
} from "@/modules/sorteos/lib/voz-frases";
import { obtenerAudioVoz, vozConfigurada } from "@/modules/sorteos/lib/voz";

/**
 * Sintetiza frases de la animadora con ElevenLabs. El body es estructurado
 * (tipo + parámetros validados): el texto exacto lo construye el servidor
 * con plantillas cerradas, así ninguna sesión puede sintetizar texto
 * arbitrario consumiendo créditos.
 * La voz es un extra: cualquier fallo responde 503 y el cliente sigue en
 * silencio sin bloquear la ruleta.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Sesión requerida" } },
      { status: 401 },
    );
  }
  if (!vozConfigurada()) {
    return new NextResponse(null, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const parsed = vozRequestSchema.safeParse(body);
  if (!parsed.success) {
    return new NextResponse(null, { status: 400 });
  }

  const audio = await obtenerAudioVoz(construirFrase(parsed.data));
  if (!audio) {
    return new NextResponse(null, { status: 503 });
  }

  return new NextResponse(new Uint8Array(audio), {
    status: 200,
    headers: {
      "Content-Type": "audio/mpeg",
      "Cache-Control": "private, max-age=86400",
    },
  });
}
