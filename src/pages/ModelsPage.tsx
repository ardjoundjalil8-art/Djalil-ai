import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Activity, Cpu, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { t } from '../lib/i18n.ts';
import { createAiTool, deleteOwnedDoc, updateAiTool } from '../services/firestoreService.ts';

export function ModelsPage() {
  const { user, lang, aiStatus, aiTools, refreshAllData, setGlobalError } = usePlatform();

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [provider, setProvider] = useState('');
  const [category, setCategory] = useState<'model' | 'tool' | 'integration'>('model');
  const [endpointOrModelId, setEndpointOrModelId] = useState('');
  const [description, setDescription] = useState('');

  const handleTestLiveConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await authFetch('/api/ai/execute-bot', {
        method: 'POST',
        body: JSON.stringify({
          botName: 'Connectivity Probe',
          botSpecialty: 'coding',
          taskTitle: 'Confirm operational readiness in one concise sentence.',
          language: lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Connection test failed');
      setTestResult(`${t(lang, 'connected')} — ${data.modelUsed}: ${String(data.output).slice(0, 140)}`);
    } catch (err) {
      setTestResult(err instanceof Error ? err.message : 'Test failed');
    } finally {
      setTesting(false);
    }
  };

  const handleAddTool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !name.trim()) return;
    try {
      await createAiTool(user.uid, {
        name,
        provider: provider || 'Custom',
        category,
        endpointOrModelId,
        description,
        enabled: false,
        configStatus: 'needs_key',
      });
      setShowAdd(false);
      setName('');
      setProvider('');
      setEndpointOrModelId('');
      setDescription('');
      await refreshAllData();
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to save tool.');
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">{t(lang, 'modelsTitle')}</h2>
          <p className="text-sm text-slate-400">{t(lang, 'modelsSubtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={testing}
            onClick={() => void handleTestLiveConnection()}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0E1422] hover:bg-[#141D30] border border-white/[0.1] text-white text-xs font-semibold rounded-lg"
          >
            <Activity className="w-4 h-4 text-blue-400" />
            <span>{testing ? t(lang, 'loading') : t(lang, 'testConnectionBtn')}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAdd(!showAdd)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg"
          >
            <Plus className="w-4 h-4" />
            <span>{t(lang, 'addTool')}</span>
          </button>
        </div>
      </div>

      {/* Security Notice */}
      <div className="bg-[#0B0F18] border border-white/[0.08] rounded-xl p-4 flex items-center gap-3 text-xs text-slate-300">
        <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0" />
        <span>{t(lang, 'apiKeyNotice')}</span>
      </div>

      {testResult && (
        <div className="bg-[#0B0F18] border border-blue-500/35 rounded-xl p-4 text-sm text-slate-200">
          {testResult}
        </div>
      )}

      {showAdd && (
        <form
          onSubmit={(e) => void handleAddTool(e)}
          className="bg-[#0B0F18] border border-blue-500/35 rounded-xl p-6 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t(lang, 'toolName')}
              className="bg-[#070A10] border border-white/[0.1] rounded-lg px-3.5 py-2.5 text-sm text-white"
            />
            <input
              type="text"
              required
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              placeholder={t(lang, 'toolProvider')}
              className="bg-[#070A10] border border-white/[0.1] rounded-lg px-3.5 py-2.5 text-sm text-white"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as 'model' | 'tool' | 'integration')}
              className="bg-[#070A10] border border-white/[0.1] rounded-lg px-3.5 py-2.5 text-sm text-white"
            >
              <option value="model">Model</option>
              <option value="tool">Tool</option>
              <option value="integration">External Integration</option>
            </select>
            <input
              type="text"
              required
              value={endpointOrModelId}
              onChange={(e) => setEndpointOrModelId(e.target.value)}
              placeholder={t(lang, 'toolEndpoint')}
              className="bg-[#070A10] border border-white/[0.1] rounded-lg px-3.5 py-2.5 text-sm text-white font-mono-tabular"
            />
          </div>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t(lang, 'projectDesc')}
            className="w-full bg-[#070A10] border border-white/[0.1] rounded-lg px-3.5 py-2.5 text-sm text-white"
          />
          <div className="flex items-center gap-3">
            <button type="submit" className="px-4 py-2 bg-blue-600 text-white text-xs font-semibold rounded-lg">
              {t(lang, 'save')}
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-4 py-2 bg-white/[0.04] text-slate-300 text-xs rounded-lg"
            >
              {t(lang, 'cancel')}
            </button>
          </div>
        </form>
      )}

      {/* Server-Verified Models */}
      <section className="bg-[#0B0F18] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-base font-semibold text-white">
          <Cpu className="w-4 h-4 text-blue-400" />
          <span>Core Engine Registry</span>
        </div>
        <div className="divide-y divide-white/[0.06]">
          {(aiStatus?.providers ?? []).map((prov) => (
            <div key={prov.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium text-white">
                  {prov.name} <span className="text-xs text-slate-500 font-mono-tabular">({prov.id})</span>
                </p>
                <p className="text-xs text-slate-400">
                  {prov.provider} · {prov.notes}
                </p>
              </div>
              <span
                className={`text-xs font-semibold shrink-0 ${
                  prov.status === 'connected' ? 'text-blue-400' : 'text-red-400'
                }`}
              >
                {prov.status === 'connected' ? t(lang, 'connected') : t(lang, 'needsKey')}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* User Extensible Registry */}
      <section className="bg-[#0B0F18] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <h3 className="text-base font-semibold text-white">{t(lang, 'addTool')}</h3>
        {aiTools.length === 0 ? (
          <p className="text-sm text-slate-400">{t(lang, 'empty')}</p>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {aiTools.map((tool) => (
              <div key={tool.id} className="py-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white truncate">
                    {tool.name} · <span className="text-xs text-slate-400">{tool.provider}</span>
                  </p>
                  <p className="text-xs text-slate-400 font-mono-tabular truncate">
                    {tool.endpointOrModelId} · {tool.configStatus === 'connected' ? t(lang, 'connected') : t(lang, 'needsKey')}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      void updateAiTool(tool.id, { enabled: !tool.enabled }).then(refreshAllData)
                    }
                    className={`px-3 py-1 text-xs rounded-md border ${
                      tool.enabled
                        ? 'border-blue-500/40 text-blue-300 bg-blue-600/15'
                        : 'border-white/[0.08] text-slate-400 bg-white/[0.02]'
                    }`}
                  >
                    {tool.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteOwnedDoc('aiTools', tool.id).then(refreshAllData)}
                    className="p-1.5 text-slate-400 hover:text-red-400"
                    title={t(lang, 'delete')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </motion.div>
  );
}
