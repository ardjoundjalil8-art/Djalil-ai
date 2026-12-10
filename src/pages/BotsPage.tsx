import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Bot as BotIcon, Edit3, Play, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext.tsx';
import { t } from '../lib/i18n.ts';
import { executeTaskWithBot } from '../lib/taskExecutor.ts';
import { createBot, createTask, deleteOwnedDoc, updateBot } from '../services/firestoreService.ts';
import type { Bot, BotSpecialty, BotStatus } from '../types/index.ts';

export function BotsPage() {
  const {
    user,
    lang,
    bots,
    projects,
    memories,
    tasks,
    refreshAllData,
    restoreDefaultBots,
    setGlobalError,
  } = usePlatform();

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Bot | null>(null);
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [specialty, setSpecialty] = useState<BotSpecialty>('custom');
  const [description, setDescription] = useState('');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [status, setStatus] = useState<BotStatus>('active');
  const [model, setModel] = useState('gemini-4-hydrogen');

  // Direct Run Bot modal state
  const [runningBot, setRunningBot] = useState<Bot | null>(null);
  const [runTitle, setRunTitle] = useState('');
  const [runDesc, setRunDesc] = useState('');
  const [runProjectId, setRunProjectId] = useState('');
  const [executing, setExecuting] = useState(false);
  const [lastOutput, setLastOutput] = useState<string | null>(null);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setRole('');
    setSpecialty('custom');
    setDescription('');
    setSystemPrompt('');
    setStatus('active');
    setModel('gemini-4-hydrogen');
    setShowForm(true);
  };

  const openEdit = (bot: Bot) => {
    setEditing(bot);
    setName(bot.name);
    setRole(bot.role);
    setSpecialty(bot.specialty);
    setDescription(bot.description);
    setSystemPrompt(bot.systemPrompt);
    setStatus(bot.status);
    setModel(bot.model);
    setShowForm(true);
  };

  const handleSaveBot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !name.trim()) return;
    try {
      if (editing) {
        await updateBot(editing.id, {
          name,
          role,
          specialty,
          description,
          systemPrompt,
          status,
          model,
        });
      } else {
        await createBot(user.uid, {
          name,
          role: role || 'Specialist',
          specialty,
          description,
          systemPrompt,
          status,
          model,
        });
      }
      setShowForm(false);
      await refreshAllData();
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to save bot.');
    }
  };

  const handleRunBot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !runningBot || !runTitle.trim()) return;
    setExecuting(true);
    setLastOutput(null);
    try {
      const taskId = await createTask(user.uid, {
        projectId: runProjectId,
        botId: runningBot.id,
        title: runTitle,
        description: runDesc,
        status: 'approved',
        priority: 'medium',
        requiresApproval: false,
        result: '',
      });

      const taskObj = {
        id: taskId,
        ownerId: user.uid,
        projectId: runProjectId,
        botId: runningBot.id,
        title: runTitle,
        description: runDesc,
        status: 'approved' as const,
        priority: 'medium' as const,
        requiresApproval: false,
        result: '',
      };

      const project = projects.find((p) => p.id === runProjectId);
      const { output } = await executeTaskWithBot({
        task: taskObj,
        bot: runningBot,
        project,
        memories,
        allTasks: [...tasks, taskObj],
        lang,
      });

      setLastOutput(output);
      await refreshAllData();
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Bot execution failed.');
    } finally {
      setExecuting(false);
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
          <h2 className="font-display text-2xl font-bold text-white">{t(lang, 'botsTitle')}</h2>
          <p className="text-sm text-slate-400">{t(lang, 'botsSubtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {bots.length === 0 && (
            <button
              type="button"
              onClick={() => void restoreDefaultBots()}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0E1422] border border-white/[0.1] text-white text-xs font-semibold rounded-lg"
            >
              <RotateCcw className="w-4 h-4 text-blue-400" />
              <span>{t(lang, 'restoreDefaultBots')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg"
          >
            <Plus className="w-4 h-4" />
            <span>{t(lang, 'addBot')}</span>
          </button>
        </div>
      </div>

      {/* Add/Edit Bot Form */}
      {showForm && (
        <form
          onSubmit={(e) => void handleSaveBot(e)}
          className="bg-[#0B0F18] border border-blue-500/35 rounded-xl p-6 space-y-4"
        >
          <h3 className="text-base font-semibold text-white">
            {editing ? t(lang, 'edit') : t(lang, 'addBot')}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs text-slate-300">{t(lang, 'botName')}</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-[#070A10] border border-white/[0.1] rounded-lg px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-300">{t(lang, 'botRole')}</label>
              <input
                type="text"
                required
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full bg-[#070A10] border border-white/[0.1] rounded-lg px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-300">{t(lang, 'botSpecialty')}</label>
              <select
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value as BotSpecialty)}
                className="w-full bg-[#070A10] border border-white/[0.1] rounded-lg px-3 py-2 text-sm text-white"
              >
                {(['coding', 'design', 'research', 'image', 'video', 'project_manager', 'debugger', 'custom'] as BotSpecialty[]).map(
                  (sp) => (
                    <option key={sp} value={sp}>
                      {t(lang, `spec_${sp}`)}
                    </option>
                  ),
                )}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs text-slate-300">{t(lang, 'projectStatus')}</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as BotStatus)}
                className="w-full bg-[#070A10] border border-white/[0.1] rounded-lg px-3 py-2 text-sm text-white"
              >
                <option value="active">Active</option>
                <option value="standby">Standby</option>
                <option value="disabled">Disabled</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-300">{t(lang, 'botModel')}</label>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="w-full bg-[#070A10] border border-white/[0.1] rounded-lg px-3 py-2 text-sm text-white font-mono-tabular"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs text-slate-300">{t(lang, 'projectDesc')}</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-[#070A10] border border-white/[0.1] rounded-lg px-3 py-2 text-sm text-white"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs text-slate-300">{t(lang, 'botSystemPrompt')}</label>
            <textarea
              rows={3}
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              className="w-full bg-[#070A10] border border-white/[0.1] rounded-lg px-3 py-2 text-sm text-white"
            />
          </div>
          <div className="flex items-center gap-3">
            <button type="submit" className="px-4 py-2 bg-blue-600 text-white text-xs font-semibold rounded-lg">
              {t(lang, 'save')}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 bg-white/[0.04] text-slate-300 text-xs rounded-lg"
            >
              {t(lang, 'cancel')}
            </button>
          </div>
        </form>
      )}

      {/* Direct Run Modal */}
      {runningBot && (
        <form
          onSubmit={(e) => void handleRunBot(e)}
          className="bg-[#0B0F18] border border-red-500/35 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-white">
              {runningBot.name} — {t(lang, 'runBotNow')}
            </h3>
            <button
              type="button"
              onClick={() => {
                setRunningBot(null);
                setLastOutput(null);
              }}
              className="text-xs text-slate-400 hover:text-white"
            >
              {t(lang, 'cancel')}
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input
              type="text"
              required
              value={runTitle}
              onChange={(e) => setRunTitle(e.target.value)}
              placeholder={t(lang, 'taskTitle')}
              className="bg-[#070A10] border border-white/[0.1] rounded-lg px-3.5 py-2.5 text-sm text-white"
            />
            <select
              value={runProjectId}
              onChange={(e) => setRunProjectId(e.target.value)}
              className="bg-[#070A10] border border-white/[0.1] rounded-lg px-3.5 py-2.5 text-sm text-white"
            >
              <option value="">{t(lang, 'globalContext')}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={3}
            value={runDesc}
            onChange={(e) => setRunDesc(e.target.value)}
            placeholder={t(lang, 'taskDesc')}
            className="w-full bg-[#070A10] border border-white/[0.1] rounded-lg px-3.5 py-2.5 text-sm text-white"
          />
          <button
            type="submit"
            disabled={executing}
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{executing ? t(lang, 'loading') : t(lang, 'execute')}</span>
          </button>

          {lastOutput && (
            <div className="mt-4 p-4 bg-[#070A10] border border-white/[0.08] rounded-lg text-sm text-slate-200 whitespace-pre-wrap max-h-96 overflow-y-auto">
              {lastOutput}
            </div>
          )}
        </form>
      )}

      {/* Bots Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {bots.map((bot) => (
          <article
            key={bot.id}
            className="bg-[#0B0F18] border border-white/[0.08] rounded-xl p-5 flex flex-col justify-between space-y-4"
          >
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <BotIcon className="w-5 h-5 text-blue-400 shrink-0" />
                  <h3 className="text-base font-semibold text-white truncate">{bot.name}</h3>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(bot)}
                    className="p-1.5 text-slate-400 hover:text-white rounded-md"
                    title={t(lang, 'edit')}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteOwnedDoc('bots', bot.id).then(refreshAllData)}
                    className="p-1.5 text-slate-400 hover:text-red-400 rounded-md"
                    title={t(lang, 'delete')}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <p className="text-xs text-slate-400">
                {bot.role} · {t(lang, `spec_${bot.specialty}`)} ·{' '}
                <span className={bot.status === 'active' ? 'text-blue-400' : 'text-slate-500'}>
                  {bot.status}
                </span>
              </p>

              <p className="text-sm text-slate-300 leading-relaxed">{bot.description}</p>
            </div>

            <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-2">
              <span className="font-mono-tabular text-xs text-slate-400">
                {bot.tasksCompleted} {t(lang, 'tasksDone')}
              </span>
              <button
                type="button"
                disabled={bot.status === 'disabled'}
                onClick={() => {
                  setRunningBot(bot);
                  setLastOutput(null);
                  setRunTitle('');
                  setRunDesc('');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600/20 hover:bg-blue-600/30 disabled:opacity-40 text-blue-300 text-xs font-medium rounded-md"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{t(lang, 'runBotNow')}</span>
              </button>
            </div>
          </article>
        ))}
      </div>
    </motion.div>
  );
}
