type AIRequest = { model?: string; contents: unknown; config?: { systemInstruction?: string; responseMimeType?: string; tools?: unknown[] } };

export function isAIConfigured(): boolean {
  return Boolean(process.env.OPENROUTER_API_KEY?.trim());
}

export function getAIClient() {
  return {
    models: {
      generateContent: async ({ contents, config }: AIRequest) => {
        const key = process.env.OPENROUTER_API_KEY?.trim();
        if (!key) throw new Error('FREE_AI_PROVIDER_NOT_CONFIGURED: Add OPENROUTER_API_KEY in Vercel Environment Variables. No payment is required by this app, but provider free limits apply.');
        const conversation = Array.isArray(contents)
          ? contents.map((item: any) => {
              const role = item?.role === 'model' ? 'assistant' : 'user';
              const text = Array.isArray(item?.parts) ? item.parts.map((p: any) => String(p?.text ?? '')).join('\n') : '';
              return { role, content: text };
            })
          : [{ role: 'user', content: String(contents ?? '') }];
        const system = String(config?.systemInstruction ?? '');
        const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': process.env.APP_URL || 'https://djalil-ai-platform.vercel.app',
            'X-Title': 'DJALIL AI',
          },
          body: JSON.stringify({
            model: 'openrouter/free',
            messages: [...(system ? [{ role: 'system', content: system }] : []), ...conversation],
            ...(config?.responseMimeType === 'application/json' ? { response_format: { type: 'json_object' } } : {}),
            temperature: 0.4,
          }),
          signal: AbortSignal.timeout(60000),
        });
        const payload: any = await response.json().catch(() => ({}));
        if (!response.ok) {
          const detail = payload?.error?.message || `OpenRouter request failed (${response.status}).`;
          throw new Error(detail);
        }
        const output = payload?.choices?.[0]?.message?.content;
        const text = typeof output === 'string' ? output : Array.isArray(output) ? output.map((part: any) => part?.text ?? '').join('') : '';
        if (!text.trim()) throw new Error('The free AI provider returned an empty response. Try again later.');
        return { text, candidates: [], modelUsed: payload?.model || 'openrouter/free' };
      },
    },
  };
}
