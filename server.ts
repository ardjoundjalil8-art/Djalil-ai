import express from 'express';
import dotenv from 'dotenv';
import os from 'os';
import dns from 'dns/promises';
import net from 'net';
import path from 'path';
import fs from 'fs';
import { Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { getGeminiClient, isGeminiConfigured } from './src/lib/gemini.ts';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '2mb' }));

// Helper to check if IP is private/loopback/link-local for SSRF prevention
function isRestrictedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const normalized = ip.toLowerCase();
    if (normalized === '::1' || normalized === '::') return true;
    if (normalized.startsWith('fe80:') || normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
    if (normalized.startsWith('::ffff:')) {
      return isRestrictedIp(normalized.slice('::ffff:'.length));
    }
    return false;
  }
  return true;
}

async function validateExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS protocols are supported.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    throw new Error('Target host is restricted.');
  }
  if (net.isIP(host)) {
    if (isRestrictedIp(host)) {
      throw new Error('Target IP address is restricted.');
    }
    return parsed;
  }
  const records = await dns.lookup(host, { all: true });
  if (!records.length || records.some((r) => isRestrictedIp(r.address))) {
    throw new Error('Target host resolves to a restricted network address.');
  }
  return parsed;
}

// 1. AI Connection Status (Never leaks keys)
app.get('/api/ai/status', requireAuth, (_req: AuthRequest, res) => {
  const configured = isGeminiConfigured();
  res.json({
    geminiConfigured: configured,
    defaultModel: 'gemini-4-hydrogen',
    providers: [
      {
        id: 'gemini-4-hydrogen',
        name: 'Gemini 4 Hydrogen',
        provider: 'Google Gemini API',
        status: configured ? 'connected' : 'needs_key',
        notes: configured
          ? 'Active server-side reasoning, code, planning, and search grounding.'
          : 'GEMINI_API_KEY is missing in Settings > Secrets.',
      },
      {
        id: 'gemini-4-neon',
        name: 'Gemini 4 Neon',
        provider: 'Google Gemini API (Paid Tier)',
        status: 'needs_key',
        notes: 'Requires a billing-enabled Gemini API key.',
      },
      {
        id: 'gemini-3.1-flash-lite-image',
        name: 'Gemini Flash Image',
        provider: 'Google Gemini API (Paid Tier)',
        status: 'needs_key',
        notes: 'Raster image generation requires a paid Gemini API key.',
      },
      {
        id: 'gemini-omni-1.2-flash',
        name: 'Gemini Omni Flash (Video)',
        provider: 'Google Gemini Interactions API (Paid Tier)',
        status: 'needs_key',
        notes: 'Video generation requires a paid Gemini API key.',
      },
    ],
  });
});

// 2. Central Brain Orchestrator
app.post('/api/ai/brain', requireAuth, async (req: AuthRequest, res) => {
  try {
    const {
      message,
      language = 'ar',
      history = [],
      projects = [],
      bots = [],
      memories = [],
      activeProjectId = '',
      requireApproval = true,
    } = req.body ?? {};

    if (typeof message !== 'string' || !message.trim() || message.length > 10000) {
      res.status(400).json({ error: 'Invalid message payload.' });
      return;
    }

    const ai = getGeminiClient();

    const langInstruction =
      language === 'fr'
        ? 'Respond naturally in French.'
        : language === 'en'
          ? 'Respond naturally in English.'
          : 'Respond naturally in fluent, professional Arabic (العربية).';

    const safeProjects = Array.isArray(projects) ? projects.slice(0, 20) : [];
    const safeBots = Array.isArray(bots) ? bots.slice(0, 20) : [];
    const safeMemories = Array.isArray(memories) ? memories.slice(0, 25) : [];
    const safeHistory = Array.isArray(history) ? history.slice(-10) : [];

    const contextSummary = JSON.stringify({
      activeProjectId,
      projects: safeProjects.map((p: Record<string, unknown>) => ({
        id: p.id,
        name: p.name,
        status: p.status,
        progress: p.progress,
        description: String(p.description ?? '').slice(0, 300),
      })),
      bots: safeBots.map((b: Record<string, unknown>) => ({
        id: b.id,
        name: b.name,
        specialty: b.specialty,
        status: b.status,
        role: b.role,
      })),
      memories: safeMemories.map((m: Record<string, unknown>) => ({
        title: m.title,
        category: m.category,
        importance: m.importance,
        content: String(m.content ?? '').slice(0, 400),
      })),
    });

    const systemInstruction = `You are the Central Brain of DJALIL AI — an autonomous, intelligent orchestration core.
${langInstruction}
Your responsibilities:
1. Understand natural commands and analyze complex requests.
2. Reference the user's saved memories and active projects when relevant.
3. Break down work into clear, actionable tasks when the user asks to build, plan, research, design, debug, or execute something.
4. Select the most appropriate specialized bot specialty for each task:
   - "coding": Web/app code, APIs, architecture, TypeScript, React, backend
   - "design": UI/UX systems, layouts, color palettes, wireframes, SVG concepts
   - "research": Web research, market/tech comparison, documentation lookup
   - "image": Visual concept direction, image generation prompts & composition
   - "video": Video storyboards, motion scripts, scene planning
   - "project_manager": Roadmaps, milestones, sprint planning, task coordination
   - "debugger": Bug root-cause analysis, security checks, performance fixes
5. Explicitly inform the user what you analyzed, which bots you recommend, and ask for approval before executing important/external actions (set requiresApproval: ${Boolean(requireApproval)} when action modifies projects or executes significant work).
6. If the user states important project facts, decisions, or preferences worth remembering long-term, populate suggestedMemory with shouldSave: true.

Current Workspace Context:
${contextSummary}`;

    const conversationParts = [
      ...safeHistory.map((h: Record<string, unknown>) => ({
        role: h.role === 'user' ? ('user' as const) : ('model' as const),
        parts: [{ text: String(h.content ?? '').slice(0, 3000) }],
      })),
      {
        role: 'user' as const,
        parts: [{ text: message.trim() }],
      },
    ];

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: conversationParts,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: {
              type: Type.STRING,
              description: 'Natural conversational response explaining your analysis and next steps.',
            },
            analysis: {
              type: Type.STRING,
              description: 'Concise structured breakdown of intent, complexity, and strategy.',
            },
            suggestedMemory: {
              type: Type.OBJECT,
              properties: {
                shouldSave: { type: Type.BOOLEAN },
                title: { type: Type.STRING },
                content: { type: Type.STRING },
                category: {
                  type: Type.STRING,
                  description: 'One of: project_context, decision, preference, technical, fact',
                },
              },
              required: ['shouldSave', 'title', 'content', 'category'],
            },
            proposedActions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  botSpecialty: {
                    type: Type.STRING,
                    description: 'One of: coding, design, research, image, video, project_manager, debugger',
                  },
                  priority: {
                    type: Type.STRING,
                    description: 'One of: low, medium, high, critical',
                  },
                  requiresApproval: { type: Type.BOOLEAN },
                },
                required: ['title', 'description', 'botSpecialty', 'priority', 'requiresApproval'],
              },
            },
          },
          required: ['reply', 'analysis', 'suggestedMemory', 'proposedActions'],
        },
      },
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      res.status(502).json({ error: 'Empty response from Gemini model.' });
      return;
    }

    const parsed = JSON.parse(rawText);
    res.json(parsed);
  } catch (error: unknown) {
    console.error('Central Brain error:', error);
    const msg = error instanceof Error ? error.message : 'Central Brain execution failed.';
    res.status(500).json({ error: msg });
  }
});

// 3. Execute Task with Specialized Bot
app.post('/api/ai/execute-bot', requireAuth, async (req: AuthRequest, res) => {
  try {
    const {
      botName = 'Specialized Bot',
      botSpecialty = 'coding',
      botSystemPrompt = '',
      taskTitle,
      taskDescription = '',
      projectContext = '',
      memories = [],
      language = 'ar',
    } = req.body ?? {};

    if (typeof taskTitle !== 'string' || !taskTitle.trim()) {
      res.status(400).json({ error: 'Task title is required.' });
      return;
    }

    const ai = getGeminiClient();

    const langDirective =
      language === 'fr'
        ? 'Write your deliverable in French.'
        : language === 'en'
          ? 'Write your deliverable in English.'
          : 'Write your deliverable in clear Arabic (with technical terms/code in English where standard).';

    const memoryBlock = Array.isArray(memories)
      ? memories
          .slice(0, 10)
          .map((m: Record<string, unknown>) => `- ${String(m.title ?? '')}: ${String(m.content ?? '').slice(0, 300)}`)
          .join('\n')
      : '';

    const systemInstruction = `You are "${String(botName)}" (specialty: ${String(botSpecialty)}) inside the DJALIL AI platform.
${String(botSystemPrompt || '')}
${langDirective}
Be practical, thorough, and produce real, immediately usable output (working code, architecture, research findings, structured plans, or detailed visual/storyboard specifications). Never pretend an external action occurred if you only produced a specification.`;

    const prompt = `Task: ${taskTitle.trim()}
Details: ${String(taskDescription).slice(0, 4000)}
${projectContext ? `Project Context:\n${String(projectContext).slice(0, 1500)}` : ''}
${memoryBlock ? `Relevant Memories:\n${memoryBlock}` : ''}`;

    const useSearch = botSpecialty === 'research';

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction,
        ...(useSearch ? { tools: [{ googleSearch: {} }] } : {}),
      },
    });

    const output = (response.text ?? '').trim();
    const groundingChunks =
      response.candidates?.[0]?.groundingMetadata?.groundingChunks
        ?.map((chunk) => chunk.web)
        .filter((w): w is { uri?: string; title?: string } => Boolean(w?.uri)) ?? [];

    res.json({
      output,
      sources: groundingChunks,
      modelUsed: 'gemini-4-hydrogen',
    });
  } catch (error: unknown) {
    console.error('Bot execution error:', error);
    const msg = error instanceof Error ? error.message : 'Bot execution failed.';
    res.status(500).json({ error: msg });
  }
});


// 4. Public-web prospect discovery and personalized outreach drafts.
// This endpoint searches indexed public sources only; it does not scrape Instagram or send messages.
app.post('/api/prospects/search', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { keyword, country = '', maxResults = 6, language = 'ar' } = req.body ?? {};
    if (typeof keyword !== 'string' || !keyword.trim() || keyword.length > 240) {
      res.status(400).json({ error: 'Enter a valid business category or search phrase.' });
      return;
    }
    const count = Math.min(8, Math.max(1, Number(maxResults) || 6));
    const market = typeof country === 'string' ? country.trim().slice(0, 100) : '';
    const languageInstruction = language === 'fr'
      ? 'Write the outreach drafts in natural French.'
      : language === 'en'
        ? 'Write the outreach drafts in natural English.'
        : 'Write the outreach drafts in natural Arabic.';
    const ai = getGeminiClient();
    const prompt = 'Find up to ' + count + ' real, publicly discoverable independent clothing stores, streetwear shops, fashion boutiques, or apparel sellers worldwide matching: "' + keyword.trim() + '". '
      + (market ? 'Prioritize this country/market: ' + market + '. ' : 'Search across different countries worldwide. ')
      + 'Use Google Search grounding to locate public business/Instagram profile pages. Do not claim to browse Instagram Reels or private content. '
      + 'Do not invent business names, Instagram handles, profile URLs, countries, facts, or evidence. Only include an Instagram account when a matching public Instagram profile URL is present in the retrieved search sources. '
      + 'Prefer small independent businesses whose public profiles show they sell clothing. '
      + 'For website status, use "not_found_in_public_search" only when your public search did not surface an official website; this is not proof that no website exists. If uncertain, use "unknown". '
      + 'Never state that a business definitely has no website unless a source proves it. '
      + 'For each lead, return businessName, handle (without @), profileUrl (full public Instagram URL), country, category, websiteStatus ("not_found_in_public_search" or "unknown"), '
      + 'evidence (one concise factual reason grounded in sources), confidence ("high", "medium", or "low"), personalizedMessage (short, respectful, non-deceptive first-contact draft offering website design; do not imply prior contact). '
      + languageInstruction + ' Return ONLY valid JSON in this exact shape: '
      + '{"summary":"short summary","leads":[{"businessName":"","handle":"","profileUrl":"","country":"","category":"","websiteStatus":"not_found_in_public_search","evidence":"","confidence":"medium","personalizedMessage":""}]}';
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: { tools: [{ googleSearch: {} }] },
    });
    const raw = (response.text ?? '').trim();
    const jsonText = raw.match(/\{[\s\S]*\}/)?.[0];
    if (!jsonText) {
      res.status(502).json({ error: 'The research model did not return a usable lead list. Try a more specific search.' });
      return;
    }
    const parsed = JSON.parse(jsonText) as { summary?: string; leads?: Array<Record<string, unknown>> };
    const grounding = response.candidates?.[0]?.groundingMetadata?.groundingChunks
      ?.map((chunk) => chunk.web)
      .filter((web): web is { uri?: string; title?: string } => Boolean(web?.uri))
      .map((web) => ({ uri: String(web.uri), title: String(web.title ?? 'Public source') })) ?? [];
    const instagramSources = grounding.filter((source) => {
      try { return new URL(source.uri).hostname.toLowerCase().endsWith('instagram.com'); } catch { return false; }
    });
    const leads = (Array.isArray(parsed.leads) ? parsed.leads : [])
      .slice(0, count)
      .filter((lead) => {
        if (typeof lead.handle !== 'string' || typeof lead.profileUrl !== 'string') return false;
        try {
          const url = new URL(lead.profileUrl);
          return (url.hostname === 'instagram.com' || url.hostname === 'www.instagram.com')
            && instagramSources.some((source) => source.uri.toLowerCase().includes(String(lead.handle).toLowerCase()));
        } catch { return false; }
      })
      .map((lead) => ({
        businessName: String(lead.businessName ?? 'Clothing store').slice(0, 120),
        handle: String(lead.handle ?? '').replace(/^@/, '').slice(0, 80),
        profileUrl: String(lead.profileUrl),
        country: String(lead.country ?? 'Not verified').slice(0, 80),
        category: String(lead.category ?? 'Clothing').slice(0, 80),
        websiteStatus: lead.websiteStatus === 'not_found_in_public_search' ? 'not_found_in_public_search' : 'unknown',
        evidence: String(lead.evidence ?? 'Public profile requires manual review.').slice(0, 500),
        confidence: lead.confidence === 'high' || lead.confidence === 'low' ? lead.confidence : 'medium',
        personalizedMessage: String(lead.personalizedMessage ?? '').slice(0, 1200),
      }));
    res.json({ summary: String(parsed.summary ?? ''), leads, sources: grounding.slice(0, 16) });
  } catch (error: unknown) {
    console.error('Prospect discovery error:', error);
    const msg = error instanceof Error ? error.message : 'Prospect discovery failed.';
    res.status(500).json({ error: msg });
  }
});

// 5. Dev Center AI Assistant
app.post('/api/ai/dev-assist', requireAuth, async (req: AuthRequest, res) => {
  try {
    const {
      prompt,
      currentCode = '',
      language = 'html',
      mode = 'generate',
      uiLanguage = 'ar',
    } = req.body ?? {};

    if (typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    const ai = getGeminiClient();

    const langDirective =
      uiLanguage === 'fr'
        ? 'Explain in French.'
        : uiLanguage === 'en'
          ? 'Explain in English.'
          : 'Explain clearly in Arabic.';

    const systemInstruction = `You are the DJALIL AI Dev Center Senior Engineer.
${langDirective}
Mode: ${String(mode)}. Target language: ${String(language)}.
Return clean, production-grade, well-structured code in "updatedCode".
Also provide a complete self-contained HTML5 document (including inline <style> and <script> if helpful) in "previewHtml" when the user is building a web UI or HTML/CSS/React prototype so it renders cleanly inside a sandboxed preview iframe. If the target language is Python or backend TypeScript without UI, build a clean visual documentation/output preview HTML card representing the module.`;

    const fullPrompt = `User Instruction: ${prompt.trim()}

Current Code (${String(language)}):
\`\`\`
${String(currentCode).slice(0, 30000)}
\`\`\``;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: fullPrompt,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            explanation: { type: Type.STRING },
            updatedCode: { type: Type.STRING },
            previewHtml: { type: Type.STRING },
          },
          required: ['explanation', 'updatedCode', 'previewHtml'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json(parsed);
  } catch (error: unknown) {
    console.error('Dev Assist error:', error);
    const msg = error instanceof Error ? error.message : 'Dev Assist failed.';
    res.status(500).json({ error: msg });
  }
});

// 6. Real System & Server Metrics
app.get('/api/system/metrics', requireAuth, (_req: AuthRequest, res) => {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;
  const procMem = process.memoryUsage();
  const cpus = os.cpus();

  res.json({
    hostname: os.hostname(),
    platform: os.platform(),
    arch: os.arch(),
    nodeVersion: process.version,
    uptimeSeconds: Math.floor(os.uptime()),
    processUptimeSeconds: Math.floor(process.uptime()),
    cpuCount: cpus.length,
    cpuModel: cpus[0]?.model ?? 'Unknown CPU',
    loadAvg: os.loadavg(),
    memory: {
      totalBytes: totalMem,
      usedBytes: usedMem,
      freeBytes: freeMem,
      usedPercent: Math.round((usedMem / totalMem) * 1000) / 10,
      processRssBytes: procMem.rss,
      processHeapUsedBytes: procMem.heapUsed,
    },
    services: {
      apiServer: 'online',
      geminiApi: isGeminiConfigured() ? 'connected' : 'needs_key',
    },
    sampledAt: new Date().toISOString(),
  });
});

// 7. Real External Node Health Ping (SSRF protected)
app.post('/api/system/ping-node', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { url } = req.body ?? {};
    if (typeof url !== 'string' || !url.trim()) {
      res.status(400).json({ error: 'URL is required.' });
      return;
    }

    const validatedUrl = await validateExternalUrl(url.trim());
    const start = performance.now();
    const response = await fetch(validatedUrl.toString(), {
      method: 'HEAD',
      redirect: 'manual',
      signal: AbortSignal.timeout(5000),
    });
    const latencyMs = Math.round(performance.now() - start);

    res.json({
      ok: response.status >= 200 && response.status < 400,
      statusCode: response.status,
      latencyMs,
      checkedAt: new Date().toISOString(),
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Health check failed.';
    res.status(400).json({ ok: false, error: msg });
  }
});

async function startLocalServer() {
  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.join(distDir, 'index.html'));

  if (isProd) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DJALIL AI server running on http://0.0.0.0:${PORT}`);
  });
}

// Vercel invokes the exported Express app as a serverless function.
// Do not call listen() inside a Vercel function; local development still
// starts the standalone server as before.
if (!process.env.VERCEL) {
  void startLocalServer();
}

export default app;
