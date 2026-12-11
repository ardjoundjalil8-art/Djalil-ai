/**
 * Local-first model adapter.
 *
 * Keeps the existing server call shape while routing requests to Ollama.
 * No cloud API key is required. Start Ollama before starting DJALIL AI.
 */
type GenerateContentInput = {
  model?: string;
  contents: unknown;
  config?: {
    systemInstruction?: string;
    responseMimeType?: string;
    responseSchema?: unknown;
    tools?: unknown[];
    [key: string]: unknown;
  };
};

type OllamaMessage = { role: 'system' | 'user' | 'assistant'; content: string };

function toMessages(input: GenerateContentInput): OllamaMessage[] {
  const messages: OllamaMessage[] = [];
  const system = input.config?.systemInstruction;
  if (typeof system === 'string' && system.trim()) {
    messages.push({ role: 'system', content: system });
  }

  const contents = Array.isArray(input.contents) ? input.contents : [input.contents];
  for (const item of contents) {
    if (!item || typeof item !== 'object') continue;
    const value = item as { role?: string; parts?: Array<{ text?: unknown }> };
    const content = Array.isArray(value.parts)
      ? value.parts.map((part) => String(part?.text ?? '')).join('\n')
      : '';
    if (!content.trim()) continue;
    messages.push({
      role: value.role === 'model' || value.role === 'assistant' ? 'assistant' : 'user',
      content,
    });
  }
  return messages;
}

export function isGeminiConfigured(): boolean {
  // Kept under the old name to avoid breaking existing UI/server imports.
  return true;
}

export function getGeminiClient() {
  return {
    models: {
      generateContent: async (input: GenerateContentInput) => {
        const baseUrl = (process.env.OLLAMA_HOST || 'http://127.0.0.1:11434').replace(/\/$/, '');
        const model = process.env.OLLAMA_MODEL || input.model || 'qwen2.5:3b';
        const response = await fetch(`${baseUrl}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model,
            messages: toMessages(input),
            stream: false,
            ...(input.config?.responseMimeType === 'application/json' ? { format: 'json' } : {}),
            options: { temperature: 0.35, num_ctx: Number(process.env.OLLAMA_NUM_CTX) || 8192 },
          }),
          signal: AbortSignal.timeout(Number(process.env.OLLAMA_TIMEOUT_MS) || 120000),
        });

        if (!response.ok) {
          const detail = await response.text();
          throw new Error(`Ollama request failed (${response.status}): ${detail.slice(0, 500)}`);
        }

        const payload = await response.json() as {
          message?: { content?: string };
          model?: string;
        };
        const text = String(payload.message?.content ?? '').trim();
        if (!text) throw new Error('Ollama returned an empty response.');

        return {
          text,
          candidates: [{ groundingMetadata: { groundingChunks: [] } }],
          modelVersion: payload.model || model,
        };
      },
    },
  };
}
