import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight, Bot, Brain, Check, CheckSquare, Code2, FolderKanban, MessageSquare, Server, X } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { t } from '../lib/i18n.ts';
import { executeTaskWithBot } from '../lib/taskExecutor.ts';
import { updateTaskStatusResult } from '../services/firestoreService.ts';
import type { SystemMetrics, Task } from '../types/index.ts';

export function DashboardPage() {
  const {
    lang,
    projects,
    tasks,
    bots,
    memories,
    aiStatus,
    setActivePage,
    refreshAllData,
    setGlobalError,
  } = usePlatform();

  const [metrics, setMetrics] = useState<SystemMetrics | null>(null);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);

  useEffect(() => {
    authFetch('/api/system/metrics')
      .then((r) => (r.ok ? (r.json() as Promise<SystemMetrics>) : null))
      .then((data) => {
        if (data) setMetrics(data);
      })
      .catch(() => undefined);
  }, []);

  const completedTasks = tasks.filter((item) => item.status === 'completed').length;
  const activeBotsCount = bots.filter((b) => b.status === 'active').length;
  const pendingApprovals = tasks.filter((item) => item.status === 'pending' && item.requiresApproval);

  const handleApproveTask = async (task: Task) => {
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
      await refreshAllData();
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Execution failed.');
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleRejectTask = async (taskId: string) => {
    setBusyTaskId(taskId);
    try {
      await updateTaskStatusResult(taskId, { status: 'rejected' });
      await refreshAllData();
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Reject failed.');
    } finally {
      setBusyTaskId(null);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-8"
    >
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/[0.08] pb-6">
        <div className="space-y-1.5">
          <h2 className="font-display text-2xl lg:text-3xl font-bold text-white [text-wrap:balance]">
            {t(lang, 'dashTitle')}
          </h2>
          <p className="text-sm text-slate-400 max-w-2xl">{t(lang, 'dashSubtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setActivePage('chat')}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
          >
            <MessageSquare className="w-4 h-4" />
            <span>{t(lang, 'openBrainChat')}</span>
          </button>
          <button
            type="button"
            onClick={() => setActivePage('projects')}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0E1422] hover:bg-[#151E32] border border-white/[0.1] text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
          >
            <FolderKanban className="w-4 h-4 text-blue-400" />
            <span>{t(lang, 'newProject')}</span>
          </button>
          <button
            type="button"
            onClick={() => setActivePage('devcenter')}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0E1422] hover:bg-[#151E32] border border-white/[0.1] text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
          >
            <Code2 className="w-4 h-4 text-red-400" />
            <span>{t(lang, 'openDevCenter')}</span>
          </button>
        </div>
      </div>

      {/* Real KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setActivePage('projects')}
          className="text-start bg-[#0B0F18] hover:bg-[#101624] border border-white/[0.08] rounded-xl p-5 transition-colors space-y-2"
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{t(lang, 'kpiProjects')}</span>
            <FolderKanban className="w-4 h-4 text-blue-400" />
          </div>
          <div className="font-mono-tabular text-3xl font-bold text-white">{projects.length}</div>
        </button>

        <button
          type="button"
          onClick={() => setActivePage('tasks')}
          className="text-start bg-[#0B0F18] hover:bg-[#101624] border border-white/[0.08] rounded-xl p-5 transition-colors space-y-2"
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{t(lang, 'kpiTasks')}</span>
            <CheckSquare className="w-4 h-4 text-blue-400" />
          </div>
          <div className="font-mono-tabular text-3xl font-bold text-white">
            {completedTasks} <span className="text-slate-500 text-lg">/ {tasks.length}</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActivePage('bots')}
          className="text-start bg-[#0B0F18] hover:bg-[#101624] border border-white/[0.08] rounded-xl p-5 transition-colors space-y-2"
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{t(lang, 'kpiBots')}</span>
            <Bot className="w-4 h-4 text-red-400" />
          </div>
          <div className="font-mono-tabular text-3xl font-bold text-white">
            {activeBotsCount} <span className="text-slate-500 text-lg">/ {bots.length}</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActivePage('memory')}
          className="text-start bg-[#0B0F18] hover:bg-[#101624] border border-white/[0.08] rounded-xl p-5 transition-colors space-y-2"
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{t(lang, 'kpiMemories')}</span>
            <Brain className="w-4 h-4 text-blue-400" />
          </div>
          <div className="font-mono-tabular text-3xl font-bold text-white">{memories.length}</div>
        </button>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Projects */}
        <section className="lg:col-span-7 bg-[#0B0F18] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-white">{t(lang, 'recentProjects')}</h3>
            <button
              type="button"
              onClick={() => setActivePage('projects')}
              className="inline-flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300"
            >
              <span>{t(lang, 'nav_projects')}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {projects.length === 0 ? (
            <div className="py-8 text-center space-y-3">
              <p className="text-sm text-slate-400">{t(lang, 'empty')}</p>
              <button
                type="button"
                onClick={() => setActivePage('projects')}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium rounded-lg"
              >
                {t(lang, 'newProject')}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {projects.slice(0, 5).map((project) => (
                <div key={project.id} className="py-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">{project.name}</p>
                      <p className="text-xs text-slate-400 truncate">
                        {t(lang, `status_${project.status}`)} · {project.description || '—'}
                      </p>
                    </div>
                    <span className="font-mono-tabular text-xs font-semibold text-blue-400 shrink-0">
                      {project.progress}%
                    </span>
                  </div>
                  <div className="h-1.5 bg-white/[0.06] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-blue-600 to-red-500 rounded-full transition-all duration-300"
                      style={{ width: `${project.progress}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Pending Approvals + Real Server Health */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-[#0B0F18] border border-white/[0.08] rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">{t(lang, 'pendingApprovals')}</h3>
              <span className="font-mono-tabular text-xs text-red-400">{pendingApprovals.length}</span>
            </div>

            {pendingApprovals.length === 0 ? (
              <p className="text-sm text-slate-400 py-4">{t(lang, 'noPendingApprovals')}</p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {pendingApprovals.slice(0, 4).map((task) => {
                  const busy = busyTaskId === task.id;
                  return (
                    <div key={task.id} className="py-3 space-y-2.5">
                      <div>
                        <p className="text-sm font-medium text-white">{task.title}</p>
                        <p className="text-xs text-slate-400 line-clamp-2">{task.description}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleApproveTask(task)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-medium rounded-md"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{busy ? t(lang, 'loading') : t(lang, 'approve')}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRejectTask(task.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-600/20 hover:bg-red-600/30 text-red-300 text-xs font-medium rounded-md"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>{t(lang, 'reject')}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Real Server & AI Health */}
          <section className="bg-[#0B0F18] border border-white/[0.08] rounded-xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">{t(lang, 'serverHealth')}</h3>
              <button
                type="button"
                onClick={() => setActivePage('servers')}
                className="text-xs text-blue-400 hover:text-blue-300 inline-flex items-center gap-1"
              >
                <Server className="w-3.5 h-3.5" />
                <span>{t(lang, 'nav_servers')}</span>
              </button>
            </div>
            <div className="divide-y divide-white/[0.06] text-xs">
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-400">Ollama Local AI Engine</span>
                <span className={aiStatus?.localModelConnected ? 'text-blue-400 font-medium' : 'text-red-400 font-medium'}>
                  {aiStatus?.localModelConnected ? t(lang, 'connected') : t(lang, 'needsKey')}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-400">{t(lang, 'ramLabel')}</span>
                <span className="font-mono-tabular text-slate-200">
                  {metrics ? `${metrics.memory.usedPercent}%` : '—'}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-400">{t(lang, 'cpuLabel')}</span>
                <span className="font-mono-tabular text-slate-200">
                  {metrics ? `${metrics.cpuCount} cores` : '—'}
                </span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </motion.div>
  );
}
