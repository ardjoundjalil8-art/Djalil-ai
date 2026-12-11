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
app.get('/api/ai/status', requireAuth, async (_req: AuthRequest, res) => {
  const baseUrl = (process.env.OLLAMA_HOST || 'http://127.0.0.1:11434').replace(/\/$/, '');
  const selectedModel = process.env.OLLAMA_MODEL || 'qwen2.5:3b';
  let status: 'connected' | 'needs_key' | 'disconnected' = 'disconnected';
  let notes = 'Ollama is not reachable. Start the Ollama app and retry.';
  try {
    const probe = await fetch(`${baseUrl}/api/tags`, { signal: AbortSignal.timeout(4000) });
    if (probe.ok) {
      const payload = await probe.json() as { models?: Array<{ name?: string }> };
      const models = payload.models ?? [];
      if (models.some((item) => item.name === selectedModel || item.name?.startsWith(`${selectedModel}:`))) {
        status = 'connected';
        notes = `Local model ready at ${baseUrl}`;
      } else {
        status = 'needs_key';
        notes = `Ollama is running, but ${selectedModel} is not installed. Run: ollama pull ${selectedModel}`;
      }
    }
  } catch {
    // Keep the disconnected state; do not expose internal network errors.
  }
  res.json({
    localModelConnected: status === 'connected',
    defaultModel: selectedModel,
    providers: [{
      id: 'ollama-local',
      name: 'Ollama Local Engine',
      provider: 'Local Ollama',
      status,
      notes,
    }],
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
4. Select the most appropriate specialized bot specialty for each task. For complex tasks that benefit from independent review, set collaborate: true so complementary agents work sequentially; otherwise false:
   - "coding": Web/app code, APIs, architecture, TypeScript, React, backend
   - "design": UI/UX systems, layouts, color palettes, wireframes, SVG concepts
   - "research": Web research, market/tech comparison, documentation lookup
   - "image": Visual concept direction, image generation prompts & composition
   - "video": Video storyboards, motion scripts, scene planning
   - "project_manager": Roadmaps, milestones, sprint planning, task coordination
   - "debugger": Bug root-cause analysis, security checks, performance fixes
5. Explicitly inform the user what you analyzed, which bots you recommend, and ask for approval before executing important/external actions (set requiresApproval: ${Boolean(requireApproval)} when action modifies projects or executes significant work).
6. If the user explicitly asks to create a new bot/agent, populate suggestedBots with up to 3 useful bot definitions. Otherwise return an empty suggestedBots array. Never create duplicate bots already present in the workspace. Each bot must have name, role, specialty, description, and systemPrompt.\n7. If the user states important project facts, decisions, or preferences worth remembering long-term, populate suggestedMemory with shouldSave: true.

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
      model: 'ollama-local',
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
            suggestedBots: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  role: { type: Type.STRING },
                  specialty: { type: Type.STRING, description: 'One of: coding, design, research, image, video, project_manager, debugger, custom' },
                  description: { type: Type.STRING },
                  systemPrompt: { type: Type.STRING },
                },
                required: ['name', 'role', 'specialty', 'description', 'systemPrompt'],
              },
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
                  collaborate: { type: Type.BOOLEAN, description: 'True when multiple specialist agents should review the work sequentially.' },
                },
                required: ['title', 'description', 'botSpecialty', 'priority', 'requiresApproval', 'collaborate'],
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

// Lightweight public-web search for the Research bot (DuckDuckGo HTML endpoint).
// Search is optional; if the provider is unavailable, the bot clearly says so.
function decodeHtml(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\\s+/g, ' ')
    .trim();
}

async function searchPublicWeb(query: string): Promise<Array<{ title: string; uri: string; snippet: string }>> {
  const endpoint = new URL('https://html.duckduckgo.com/html/');
  endpoint.searchParams.set('q', query.slice(0, 300));
  const response = await fetch(endpoint, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; DJALIL-AI/1.0)' },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Web search provider returned HTTP ${response.status}`);
  const html = await response.text();
  const results: Array<{ title: string; uri: string; snippet: string }> = [];
  const links = [...html.matchAll(/<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\\s\\S]*?)<\\/a>/gi)];
  const snippets = [...html.matchAll(/<a[^>]*class="result__snippet"[^>]*>([\\s\\S]*?)<\\/a>/gi)];
  for (let index = 0; index < links.length && results.length < 6; index += 1) {
    const link = links[index];
    let uri = decodeHtml(link[1]);
    try {
      const parsed = new URL(uri, 'https://duckduckgo.com');
      const redirected = parsed.searchParams.get('uddg');
      uri = redirected ? decodeURIComponent(redirected) : parsed.toString();
      if (!['http:', 'https:'].includes(new URL(uri).protocol)) continue;
    } catch { continue; }
    results.push({
      title: decodeHtml(link[2]),
      uri,
      snippet: snippets[index] ? decodeHtml(snippets[index][1]) : '',
    });
  }
  return results;
}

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
      collaborators = [],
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

    const basePrompt = `Task: ${taskTitle.trim()}
Details: ${String(taskDescription).slice(0, 4000)}
${projectContext ? `Project Context:\n${String(projectContext).slice(0, 1500)}` : ''}
${memoryBlock ? `Relevant Memories:\n${memoryBlock}` : ''}`;

    const safeCollaborators = Array.isArray(collaborators)
      ? collaborators.slice(0, 2).filter((agent: Record<string, unknown>) =>
          typeof agent?.name === 'string' && typeof agent?.specialty === 'string')
      : [];
    const agents = [
      { name: String(botName), specialty: String(botSpecialty), systemPrompt: String(botSystemPrompt || '') },
      ...safeCollaborators.map((agent: Record<string, unknown>) => ({
        name: String(agent.name).slice(0, 100),
        specialty: String(agent.specialty).slice(0, 40),
        systemPrompt: String(agent.systemPrompt || '').slice(0, 4000),
      })),
    ];

    const useSearch = agents.some((agent) => agent.specialty === 'research');
    let searchResults: Array<{ title: string; uri: string; snippet: string }> = [];
    let searchNotice = '';
    if (useSearch) {
      try {
        searchResults = await searchPublicWeb(`${taskTitle.trim()} ${String(taskDescription).slice(0, 180)}`);
      } catch (searchError) {
        searchNotice = searchError instanceof Error ? searchError.message : 'Web search is temporarily unavailable.';
      }
    }
    const researchContext = searchResults.length
      ? `\n\nWeb search results (cite only these sources):\n${searchResults.map((item, index) => `[${index + 1}] ${item.title}\nURL: ${item.uri}\nSummary: ${item.snippet}`).join('\n\n')}`
      : useSearch
        ? `\n\nLive web search was unavailable (${searchNotice}). Do not invent sources or claim that a search was completed.`
        : '';

    let previousOutput = '';
    for (let index = 0; index < agents.length; index += 1) {
      const agent = agents[index];
      const systemInstruction = `You are "${agent.name}" (specialty: ${agent.specialty}) inside DJALIL AI.
${agent.systemPrompt}
${langDirective}
Be practical, accurate, and thorough. Never claim external actions happened unless they actually did.
${index > 0 ? 'Review the previous specialist output, find errors or gaps, and improve it. Do not merely agree.' : 'Produce the initial specialist deliverable.'}`;
      const agentPrompt = index === 0
        ? `${basePrompt}${researchContext}`
        : `Original task:\n${basePrompt}\n\nPrevious specialist output:\n${previousOutput.slice(0, 9000)}\n\nReview and return the corrected final deliverable.${researchContext}`;
      const response = await ai.models.generateContent({
        model: 'ollama-local',
        contents: agentPrompt,
        config: { systemInstruction },
      });
      previousOutput = String(response.text ?? '').trim();
      if (!previousOutput) throw new Error(`${agent.name} returned an empty response.`);
    }

    const output = agents.length > 1
      ? `${previousOutput}\n\n---\nCollaborative review: ${agents.map((agent) => agent.name).join(' → ')}`
      : previousOutput;
    res.json({
      output,
      sources: searchResults.map(({ title, uri }) => ({ title, uri })),
      modelUsed: process.env.OLLAMA_MODEL || 'qwen2.5:3b',
      searchPerformed: useSearch && searchResults.length > 0,
      searchNotice,
      agentsUsed: agents.map((agent) => agent.name),
    });
  } catch (error: unknown) {
    console.error('Bot execution error:', error);
    const msg = error instanceof Error ? error.message : 'Bot execution failed.';
    res.status(500).json({ error: msg });
  }
});

// 4. Dev Center AI Assistant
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
      model: 'ollama-local',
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

// 5. Real System & Server Metrics
app.get('/api/system/metrics', requireAuth, async (_req: AuthRequest, res) => {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;
  const procMem = process.memoryUsage();
  const cpus = os.cpus();

  let ollamaStatus: 'connected' | 'needs_key' | 'disconnected' = 'disconnected';
  try {
    const ollamaProbe = await fetch((process.env.OLLAMA_HOST || 'http://127.0.0.1:11434').replace(/\\/$/, '') + '/api/tags', { signal: AbortSignal.timeout(2500) });
    if (ollamaProbe.ok) ollamaStatus = 'connected';
  } catch { /* Ollama may be stopped while the API server remains online. */ }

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
      ollamaApi: ollamaStatus,
    },
    sampledAt: new Date().toISOString(),
  });
});

// 6. Real External Node Health Ping (SSRF protected)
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

async function startServer() {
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

startServer();
