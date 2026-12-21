import type { AgentRunResult, AgentSpec } from "../types.ts";

export type DirectApiProvider = "anthropic" | "gemini" | "openai";

function detectProvider(): DirectApiProvider {
  if (process.env.ABOULD_API_PROVIDER === "gemini" || (!process.env.ANTHROPIC_API_KEY && process.env.GEMINI_API_KEY)) {
    return "gemini";
  }
  if (process.env.ABOULD_API_PROVIDER === "openai" || (!process.env.ANTHROPIC_API_KEY && process.env.OPENAI_API_KEY)) {
    return "openai";
  }
  return "anthropic";
}

/**
 * Direct HTTPS adapter for Anthropic, Gemini, and OpenAI-compatible endpoints.
 * Reads API keys strictly from environment variables and never writes them to disk.
 */
export async function runViaDirectApi(
  spec: AgentSpec,
  prompt: string,
  timeoutMs: number,
  preferredProvider?: DirectApiProvider,
): Promise<AgentRunResult> {
  const started = Date.now();
  const provider = preferredProvider ?? detectProvider();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    if (provider === "anthropic") {
      const key = process.env.ANTHROPIC_API_KEY;
      if (!key) throw new Error("ANTHROPIC_API_KEY is not set in environment");
      const model = spec.modelTier === "opus" ? "claude-opus-4-1" : spec.modelTier === "haiku" ? "claude-haiku-4-5" : "claude-sonnet-4-5";
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        signal: controller.signal,
        headers: {
          "content-type": "application/json",
          "x-api-key": key,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model,
          max_tokens: 4096,
          system: spec.systemPrompt,
          messages: [{ role: "user", content: prompt }],
        }),
      });
      if (!res.ok) throw new Error(`Anthropic API HTTP ${res.status}`);
      const data = (await res.json()) as {
        content?: Array<{ text?: string }>;
        usage?: { input_tokens?: number; output_tokens?: number };
      };
      const tokens = Number(data.usage?.input_tokens ?? 0) + Number(data.usage?.output_tokens ?? 0);
      return {
        ok: true,
        output: data.content?.map((c) => c.text ?? "").join("\n") ?? "",
        tokens,
        cost_usd: Number(((tokens / 1_000_000) * 6).toFixed(4)),
        duration_min: Number(((Date.now() - started) / 60000).toFixed(3)),
      };
    }

    if (provider === "gemini") {
      const key = process.env.GEMINI_API_KEY;
      if (!key) throw new Error("GEMINI_API_KEY is not set in environment");
      const model = spec.modelTier === "haiku" ? "gemini-2.5-flash" : "gemini-2.5-pro";
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: "POST",
          signal: controller.signal,
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: spec.systemPrompt }] },
            contents: [{ role: "user", parts: [{ text: prompt }] }],
          }),
        },
      );
      if (!res.ok) throw new Error(`Gemini API HTTP ${res.status}`);
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        usageMetadata?: { totalTokenCount?: number };
      };
      const tokens = Number(data.usageMetadata?.totalTokenCount ?? 0);
      const output = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("\n") ?? "";
      return {
        ok: true,
        output,
        tokens,
        cost_usd: Number(((tokens / 1_000_000) * 3).toFixed(4)),
        duration_min: Number(((Date.now() - started) / 60000).toFixed(3)),
      };
    }

    const key = process.env.OPENAI_API_KEY;
    if (!key) throw new Error("OPENAI_API_KEY is not set in environment");
    const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
    const model = process.env.OPENAI_MODEL || "gpt-4.1";
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: spec.systemPrompt },
          { role: "user", content: prompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`OpenAI-compatible API HTTP ${res.status}`);
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { total_tokens?: number };
    };
    const tokens = Number(data.usage?.total_tokens ?? 0);
    return {
      ok: true,
      output: data.choices?.[0]?.message?.content ?? "",
      tokens,
      cost_usd: Number(((tokens / 1_000_000) * 5).toFixed(4)),
      duration_min: Number(((Date.now() - started) / 60000).toFixed(3)),
    };
  } catch (err) {
    return {
      ok: false,
      output: "",
      tokens: 0,
      cost_usd: 0,
      duration_min: Number(((Date.now() - started) / 60000).toFixed(3)),
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timer);
  }
}
