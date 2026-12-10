import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Bug, Code2, Download, Plus, Save, Sparkles, Trash2 } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { t } from '../lib/i18n.ts';
import {
  createDevWorkspace,
  deleteOwnedDoc,
  updateDevWorkspace,
} from '../services/firestoreService.ts';
import type { DevLanguage } from '../types/index.ts';

const STARTER_HTML = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #06080f; color: #f8fafc; font-family: system-ui, sans-serif; }
    .panel { padding: 32px; border: 1px solid rgba(59,130,246,0.35); border-radius: 16px; background: #0c1220; max-width: 460px; text-align: center; }
    h1 { margin: 0 0 8px; font-size: 24px; color: #60a5fa; }
    p { margin: 0; font-size: 14px; color: #cbd5e1; line-height: 1.6; }
  </style>
</head>
<body>
  <div class="panel">
    <h1>DJALIL AI Studio</h1>
    <p>اكتب الكود أو اطلب من المساعد البرمجي بناء أي واجهة ومشاهدتها هنا مباشرة.</p>
  </div>
</body>
</html>`;

export function DevCenterPage() {
  const { user, lang, workspaces, projects, refreshAllData, setGlobalError } = usePlatform();

  const [selectedId, setSelectedId] = useState<string | null>(workspaces[0]?.id ?? null);
  const activeWs = workspaces.find((w) => w.id === selectedId) ?? workspaces[0] ?? null;

  const [name, setName] = useState(activeWs?.name ?? 'Main Prototype');
  const [projectId, setProjectId] = useState(activeWs?.projectId ?? '');
  const [codeLang, setCodeLang] = useState<DevLanguage>(activeWs?.language ?? 'html');
  const [code, setCode] = useState(activeWs?.code ?? STARTER_HTML);
  const [previewHtml, setPreviewHtml] = useState(activeWs?.previewHtml ?? STARTER_HTML);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiExplanation, setAiExplanation] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!selectedId && workspaces.length > 0) {
      const first = workspaces[0];
      setSelectedId(first.id);
      setName(first.name);
      setProjectId(first.projectId);
      setCodeLang(first.language);
      setCode(first.code);
      setPreviewHtml(first.previewHtml);
    }
  }, [workspaces, selectedId]);

  const loadWorkspace = (wsId: string) => {
    const found = workspaces.find((w) => w.id === wsId);
    if (!found) return;
    setSelectedId(found.id);
    setName(found.name);
    setProjectId(found.projectId);
    setCodeLang(found.language);
    setCode(found.code);
    setPreviewHtml(found.previewHtml);
  };

  const handleNewWorkspace = async () => {
    if (!user) return;
    const newId = await createDevWorkspace(user.uid, {
      projectId: '',
      name: `Workspace ${workspaces.length + 1}`,
      language: 'html',
      code: STARTER_HTML,
      previewHtml: STARTER_HTML,
      notes: '',
    });
    await refreshAllData();
    setSelectedId(newId);
    setName(`Workspace ${workspaces.length + 1}`);
    setCodeLang('html');
    setCode(STARTER_HTML);
    setPreviewHtml(STARTER_HTML);
  };

  const handleSaveWorkspace = async () => {
    if (!user) return;
    try {
      const effectivePreview = codeLang === 'html' ? code : previewHtml;
      if (activeWs) {
        await updateDevWorkspace(activeWs.id, {
          name,
          language: codeLang,
          code,
          previewHtml: effectivePreview,
        });
      } else {
        const newId = await createDevWorkspace(user.uid, {
          projectId,
          name,
          language: codeLang,
          code,
          previewHtml: effectivePreview,
          notes: '',
        });
        setSelectedId(newId);
      }
      if (codeLang === 'html') setPreviewHtml(code);
      await refreshAllData();
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to save workspace.');
    }
  };

  const handleAiAssist = async (mode: 'generate' | 'debug') => {
    if (!aiPrompt.trim() && mode === 'generate') return;
    setBusy(true);
    try {
      const res = await authFetch('/api/ai/dev-assist', {
        method: 'POST',
        body: JSON.stringify({
          prompt:
            aiPrompt.trim() ||
            'Inspect this code for bugs, security issues, or improvements and return the fixed version.',
          currentCode: code,
          language: codeLang,
          mode,
          uiLanguage: lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Dev assistant failed.');

      if (data.updatedCode) setCode(String(data.updatedCode));
      if (data.previewHtml) setPreviewHtml(String(data.previewHtml));
      if (data.explanation) setAiExplanation(String(data.explanation));
      setAiPrompt('');
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'AI assist failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = () => {
    const extMap: Record<DevLanguage, string> = {
      html: 'html',
      typescript: 'ts',
      react: 'tsx',
      python: 'py',
      css: 'css',
    };
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name.replace(/\s+/g, '_').toLowerCase()}.${extMap[codeLang]}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">{t(lang, 'devTitle')}</h2>
          <p className="text-sm text-slate-400">{t(lang, 'devSubtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleNewWorkspace()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0E1422] border border-white/[0.1] text-white text-xs font-medium rounded-lg"
          >
            <Plus className="w-3.5 h-3.5 text-blue-400" />
            <span>{t(lang, 'newWorkspace')}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSaveWorkspace()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{t(lang, 'save')}</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0E1422] border border-white/[0.1] text-slate-200 text-xs font-medium rounded-lg"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t(lang, 'downloadCode')}</span>
          </button>
        </div>
      </div>

      {/* Workspace Selector & Controls */}
      <div className="bg-[#0B0F18] border border-white/[0.08] rounded-xl p-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-center">
        {workspaces.length > 0 && (
          <div className="flex items-center gap-2">
            <select
              value={activeWs?.id ?? ''}
              onChange={(e) => loadWorkspace(e.target.value)}
              className="flex-1 bg-[#070A10] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-white"
            >
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name}
                </option>
              ))}
            </select>
            {activeWs && (
              <button
                type="button"
                onClick={() => void deleteOwnedDoc('devWorkspaces', activeWs.id).then(refreshAllData)}
                className="p-2 text-slate-400 hover:text-red-400"
                title={t(lang, 'delete')}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t(lang, 'workspaceName')}
          className="bg-[#070A10] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-white"
        />
        <select
          value={codeLang}
          onChange={(e) => setCodeLang(e.target.value as DevLanguage)}
          className="bg-[#070A10] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-white"
        >
          <option value="html">HTML / CSS / JS</option>
          <option value="react">React (TSX)</option>
          <option value="typescript">TypeScript</option>
          <option value="python">Python</option>
          <option value="css">CSS</option>
        </select>
        <select
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
          className="bg-[#070A10] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-white"
        >
          <option value="">{t(lang, 'globalContext')}</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {/* AI Coding Prompt Bar */}
      <div className="bg-[#0B0F18] border border-white/[0.08] rounded-xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            placeholder={t(lang, 'devPromptPlaceholder')}
            className="flex-1 bg-[#070A10] border border-white/[0.1] rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
          />
          <button
            type="button"
            disabled={busy || !aiPrompt.trim()}
            onClick={() => void handleAiAssist('generate')}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{busy ? t(lang, 'loading') : t(lang, 'generateCode')}</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleAiAssist('debug')}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-red-600/20 hover:bg-red-600/30 border border-red-500/30 text-red-200 text-xs font-semibold rounded-lg whitespace-nowrap"
          >
            <Bug className="w-3.5 h-3.5" />
            <span>{t(lang, 'debugCode')}</span>
          </button>
        </div>
        {aiExplanation && (
          <p className="text-xs text-slate-300 leading-relaxed border-t border-white/[0.06] pt-2.5">
            {aiExplanation}
          </p>
        )}
      </div>

      {/* Editor + Sandboxed Live Preview Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 min-h-[460px]">
        <div className="bg-[#0B0F18] border border-white/[0.08] rounded-xl flex flex-col overflow-hidden">
          <div className="px-4 py-2.5 border-b border-white/[0.08] flex items-center justify-between text-xs text-slate-300">
            <span className="inline-flex items-center gap-2 font-medium">
              <Code2 className="w-3.5 h-3.5 text-blue-400" />
              {t(lang, 'codeEditor')}
            </span>
            <span className="font-mono-tabular text-slate-500">{codeLang}</span>
          </div>
          <textarea
            dir="ltr"
            value={code}
            onChange={(e) => {
              const val = e.target.value;
              setCode(val);
              if (codeLang === 'html') setPreviewHtml(val);
            }}
            spellCheck={false}
            className="flex-1 min-h-[420px] w-full bg-[#06080E] p-4 font-mono-tabular text-xs sm:text-sm text-slate-100 focus:outline-none resize-none leading-relaxed"
          />
        </div>

        <div className="bg-[#0B0F18] border border-white/[0.08] rounded-xl flex flex-col overflow-hidden">
          <div className="px-4 py-2.5 border-b border-white/[0.08] flex items-center justify-between text-xs text-slate-300">
            <span className="font-medium">{t(lang, 'livePreview')}</span>
            <span className="text-slate-500">Sandboxed</span>
          </div>
          <iframe
            title="DJALIL AI Live Preview"
            sandbox="allow-scripts"
            srcDoc={previewHtml}
            className="flex-1 min-h-[420px] w-full bg-white"
          />
        </div>
      </div>
    </motion.div>
  );
}
