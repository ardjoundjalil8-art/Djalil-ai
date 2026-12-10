import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Check, Play, Plus, Trash2, X } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext.tsx';
import { t } from '../lib/i18n.ts';
import { executeTaskWithBot, recalculateProjectProgress } from '../lib/taskExecutor.ts';
import { createTask, deleteOwnedDoc, updateTaskStatusResult } from '../services/firestoreService.ts';
import type { Task, TaskPriority, TaskStatus } from '../types/index.ts';

export function TasksPage() {
  const { user, lang, tasks, projects, bots, memories, refreshAllData, setGlobalError } = usePlatform();

  const [filter, setFilter] = useState<'all' | TaskStatus>('all');
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState('');
  const [botId, setBotId] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [requiresApproval, setRequiresApproval] = useState(true);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim()) return;
    try {
      await createTask(user.uid, {
        projectId,
        botId: botId || bots[0]?.id || '',
        title,
        description,
        status: requiresApproval ? 'pending' : 'approved',
        priority,
        requiresApproval,
        result: '',
      });
      setShowCreate(false);
      setTitle('');
      setDescription('');
      await refreshAllData();
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to create task.');
    }
  };

  const handleExecute = async (task: Task) => {
    setBusyTaskId(task.id);
    try {
      const assignedBot = bots.find((b) => b.id === task.botId) || bots[0];
      const project = projects.find((p) => p.id === task.projectId);
      await executeTaskWithBot({
        task,
        bot: assignedBot,
        project,
        memories,
        allTasks: tasks,
        lang,
      });
      setExpandedTaskId(task.id);
      await refreshAllData();
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Execution failed.');
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleReject = async (task: Task) => {
    setBusyTaskId(task.id);
    try {
      await updateTaskStatusResult(task.id, { status: 'rejected' });
      if (task.projectId) {
        const nextTasks = tasks.map((item) =>
          item.id === task.id ? { ...item, status: 'rejected' as const } : item,
        );
        await recalculateProjectProgress(task.projectId, nextTasks);
      }
      await refreshAllData();
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to reject task.');
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleDelete = async (task: Task) => {
    try {
      await deleteOwnedDoc('tasks', task.id);
      if (task.projectId) {
        await recalculateProjectProgress(
          task.projectId,
          tasks.filter((item) => item.id !== task.id),
        );
      }
      await refreshAllData();
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to delete task.');
    }
  };

  const visibleTasks = filter === 'all' ? tasks : tasks.filter((item) => item.status === filter);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">{t(lang, 'tasksTitle')}</h2>
          <p className="text-sm text-slate-400">{t(lang, 'tasksSubtitle')}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setBotId(bots[0]?.id || '');
            setShowCreate(!showCreate);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg self-start"
        >
          <Plus className="w-4 h-4" />
          <span>{t(lang, 'addTask')}</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0B0F18] border border-white/[0.08] rounded-lg w-fit">
        {(['all', 'pending', 'approved', 'in_progress', 'completed', 'failed', 'rejected'] as const).map(
          (st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                filter === st ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {st === 'all' ? t(lang, 'all') : t(lang, `tstatus_${st}`)}
            </button>
          ),
        )}
      </div>

      {/* Create Form */}
      {showCreate && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="bg-[#0B0F18] border border-blue-500/35 rounded-xl p-6 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t(lang, 'taskTitle')}
              className="bg-[#070A10] border border-white/[0.1] rounded-lg px-3.5 py-2.5 text-sm text-white"
            />
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className="bg-[#070A10] border border-white/[0.1] rounded-lg px-3.5 py-2.5 text-sm text-white"
            >
              <option value="low">{t(lang, 'priority_low')}</option>
              <option value="medium">{t(lang, 'priority_medium')}</option>
              <option value="high">{t(lang, 'priority_high')}</option>
              <option value="critical">{t(lang, 'priority_critical')}</option>
            </select>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="bg-[#070A10] border border-white/[0.1] rounded-lg px-3.5 py-2.5 text-sm text-white"
            >
              <option value="">{t(lang, 'globalContext')}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select
              value={botId}
              onChange={(e) => setBotId(e.target.value)}
              className="bg-[#070A10] border border-white/[0.1] rounded-lg px-3.5 py-2.5 text-sm text-white"
            >
              {bots.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t(lang, 'taskDesc')}
            className="w-full bg-[#070A10] border border-white/[0.1] rounded-lg px-3.5 py-2.5 text-sm text-white"
          />
          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={requiresApproval}
              onChange={(e) => setRequiresApproval(e.target.checked)}
              className="accent-blue-600"
            />
            <span>{t(lang, 'requiresApproval')}</span>
          </label>
          <div className="flex items-center gap-3">
            <button type="submit" className="px-4 py-2 bg-blue-600 text-white text-xs font-semibold rounded-lg">
              {t(lang, 'create')}
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-4 py-2 bg-white/[0.04] text-slate-300 text-xs rounded-lg"
            >
              {t(lang, 'cancel')}
            </button>
          </div>
        </form>
      )}

      {/* Task List */}
      <div className="bg-[#0B0F18] border border-white/[0.08] rounded-xl divide-y divide-white/[0.06]">
        {visibleTasks.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">{t(lang, 'empty')}</div>
        ) : (
          visibleTasks.map((task) => {
            const proj = projects.find((p) => p.id === task.projectId);
            const bot = bots.find((b) => b.id === task.botId);
            const busy = busyTaskId === task.id;
            const canRun = task.status === 'pending' || task.status === 'approved' || task.status === 'failed';
            const expanded = expandedTaskId === task.id;

            return (
              <div key={task.id} className="p-5 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <h3 className="text-sm font-semibold text-white">{task.title}</h3>
                    <p className="text-xs text-slate-400">
                      {t(lang, `tstatus_${task.status}`)} · {t(lang, `priority_${task.priority}`)}
                      {proj ? ` · ${proj.name}` : ''}
                      {bot ? ` · ${bot.name}` : ''}
                    </p>
                    {task.description && (
                      <p className="text-xs text-slate-300 leading-relaxed pt-1">{task.description}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {canRun && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleExecute(task)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-medium rounded-md"
                      >
                        {task.status === 'pending' ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {busy
                            ? t(lang, 'loading')
                            : task.status === 'pending'
                              ? t(lang, 'approve')
                              : t(lang, 'execute')}
                        </span>
                      </button>
                    )}
                    {task.status === 'pending' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleReject(task)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-red-600/20 hover:bg-red-600/30 text-red-300 text-xs rounded-md"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>{t(lang, 'reject')}</span>
                      </button>
                    )}
                    {task.result && (
                      <button
                        type="button"
                        onClick={() => setExpandedTaskId(expanded ? null : task.id)}
                        className="px-3 py-1.5 bg-white/[0.04] hover:bg-white/[0.08] text-slate-200 text-xs rounded-md"
                      >
                        {t(lang, 'taskResult')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDelete(task)}
                      className="p-1.5 text-slate-400 hover:text-red-400"
                      title={t(lang, 'delete')}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {expanded && task.result && (
                  <div className="p-4 bg-[#070A10] border border-white/[0.08] rounded-lg text-xs sm:text-sm text-slate-200 whitespace-pre-wrap max-h-96 overflow-y-auto leading-relaxed">
                    {task.result}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </motion.div>
  );
}
