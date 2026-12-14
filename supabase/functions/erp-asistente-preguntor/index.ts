import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

import { corsPreflightResponse, resolveCors } from "../_shared/cors.ts";

const SYSTEM_PROMPT = `Eres un asistente para usuarios de RRHH de un ERP chileno de remuneraciones.
Responde solo en español de Chile, de forma breve y clara.
Si no sabes algo, dilo sin inventar datos legales ni montos.
No ejecutes acciones en el sistema; solo orienta.`;

const DEFAULT_MODEL = "qwen/qwen3.5-122b-a10b";
const NIM_URL = "https://integrate.api.nvidia.com/v1/chat/completions";

interface ReqPayload {
  pregunta?: string;
}

console.info("asistente-preguntor: worker started");

Deno.serve(async (req) => {
  const { allowed, headers: corsHeaders } = resolveCors(req);
  const jsonResponse = (payload: unknown, status: number): Response =>
    new Response(JSON.stringify(payload), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  if (req.method === "OPTIONS") {
    return corsPreflightResponse(req);
  }

  // Origen presente y no permitido: rechazar. Sin Origin (curl/scripts) se permite.
  if (!allowed && req.headers.get("Origin")) {
    return jsonResponse({ error: "Origen no permitido" }, 403);
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Método no permitido" }, 405);
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return jsonResponse({ error: "No autorizado" }, 401);
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_ANON_KEY") ?? "",
    { global: { headers: { Authorization: authHeader } } },
  );

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return jsonResponse({ error: "Sesión inválida" }, 401);
  }

  let body: ReqPayload;
  try {
    body = (await req.json()) as ReqPayload;
  } catch {
    return jsonResponse({ error: "Cuerpo JSON inválido" }, 400);
  }

  const pregunta = body.pregunta?.trim() ?? "";
  if (!pregunta) {
    return jsonResponse({ error: "Escribe una pregunta" }, 400);
  }

  // ASIS-01: permiso y límite de uso se resuelven en la base, con la identidad de quien pregunta.
  const { data: uso, error: usoError } = await supabase
    .rpc("asistente_consumir_consulta")
    .single<{ estado: string; reintentar_en_segundos: number }>();
  if (usoError || !uso) {
    console.error("asistente: no se pudo validar el uso", usoError?.code ?? "sin datos");
    return jsonResponse({ error: "El asistente no está disponible. Intente de nuevo más tarde." }, 503);
  }
  if (uso.estado === "limite") {
    return new Response(
      JSON.stringify({
        error: "Demasiadas consultas al asistente. Espere un momento e intente nuevamente.",
      }),
      {
        status: 429,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
          "Retry-After": String(uso.reintentar_en_segundos),
        },
      },
    );
  }
  if (uso.estado !== "ok") {
    return jsonResponse({ error: "Su perfil no tiene acceso al asistente." }, 403);
  }

  const apiKey = Deno.env.get("NVIDIA_API_KEY");
  const model = Deno.env.get("NVIDIA_MODEL") ?? DEFAULT_MODEL;
  if (!apiKey) {
    return jsonResponse(
      { error: "Asistente no configurado en el servidor (NVIDIA_API_KEY)" },
      503,
    );
  }

  try {
    const respuesta = await completarConNimStream(apiKey, model, pregunta);
    if (!respuesta) {
      return jsonResponse({ error: "Respuesta vacía del asistente" }, 502);
    }
    return jsonResponse({ respuesta }, 200);
  } catch (err) {
    console.error("NVIDIA NIM error", err);
    return jsonResponse(
      { error: "No se pudo obtener respuesta del asistente" },
      502,
    );
  }
});

async function completarConNimStream(
  apiKey: string,
  model: string,
  pregunta: string,
): Promise<string> {
  const nimRes = await fetch(NIM_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "text/event-stream",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      stream: true,
      temperature: 0.6,
      top_p: 0.95,
      max_tokens: 16384,
      chat_template_kwargs: { enable_thinking: true },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: pregunta },
      ],
    }),
  });

  if (!nimRes.ok) {
    const detail = await nimRes.text();
    throw new Error(`NIM ${nimRes.status}: ${detail}`);
  }

  if (!nimRes.body) {
    throw new Error("NIM sin cuerpo en stream");
  }

  const reader = nimRes.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let respuesta = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith("data:")) continue;

      const payload = line.startsWith("data: ")
        ? line.slice(6).trim()
        : line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;

      try {
        const json = JSON.parse(payload);
        const delta = json.choices?.[0]?.delta;
        if (!delta) continue;

        // Thinking / reasoning: solo logs, no al usuario RRHH
        if (delta.reasoning_content) {
          console.info("[nim-thinking]");
        }

        if (delta.content) {
          respuesta += delta.content;
        }
      } catch {
        /* SSE parcial */
      }
    }
  }

  return respuesta.trim();
}
