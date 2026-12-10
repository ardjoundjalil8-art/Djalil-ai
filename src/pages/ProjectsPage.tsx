import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Edit3, FolderPlus, Plus, Trash2 } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext.tsx';
import { t } from '../lib/i18n.ts';
import {
  createProject,
  createTask,
  deleteOwnedDoc,
  updateProject,
} from '../services/firestoreService.ts';
import type { Project, ProjectStatus, TaskPriority } from '../types/index.ts';

export function ProjectsPage() {
  const { user, lang, projects, tasks, bots, refreshAllData, setGlobalError } = usePlatform();

  const [filter, setFilter] = useState<'all' | ProjectStatus>('all');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('active');
  const [tagsRaw, setTagsRaw] = useState('');
  const [saving, setSaving] = useState(false);

  // Quick add task inside project
  const [taskProjectTarget, setTaskProjectTarget] = useState<string | null>(null);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskBotId, setTaskBotId] = useState('');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('medium');

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setStatus('active');
    setTagsRaw('');
    setShowForm(true);
  };

  const openEdit = (p: Project) => {
    setEditing(p);
    setName(p.name);
    setDescription(p.description);
    setStatus(p.status);
    setTagsRaw(p.tags.join(', '));
    setShowForm(true);
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !name.trim()) return;
    setSaving(true);
    try {
      const tags = tagsRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (editing) {
        await updateProject(editing.id, { name, description, status, tags });
      } else {
        await createProject(user.uid, { name, description, status, tags });
      }
      setShowForm(false);
      await refreshAllData();
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to save project.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    try {
      await deleteOwnedDoc('projects', projectId);
      await refreshAllData();
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to delete project.');
    }
  };

  const handleCreateTaskInProject = async (e: React.FormEvent, projectId: string) => {
    e.preventDefault();
    if (!user || !taskTitle.trim()) return;
    try {
      await createTask(user.uid, {
        projectId,
        botId: taskBotId || bots[0]?.id || '',
        title: taskTitle,
        description: taskDesc,
        status: 'pending',
        priority: taskPriority,
        requiresApproval: true,
        result: '',
      });
      setTaskProjectTarget(null);
      setTaskTitle('');
      setTaskDesc('');
      await refreshAllData();
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to create task.');
    }
  };

  const visibleProjects = filter === 'all' ? projects : projects.filter((p) => p.status === filter);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">{t(lang, 'projectsTitle')}</h2>
          <p className="text-sm text-slate-400">{t(lang, 'projectsSubtitle')}</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg whitespace-nowrap self-start"
        >
          <FolderPlus className="w-4 h-4" />
          <span>{t(lang, 'newProject')}</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0B0F18] border border-white/[0.08] rounded-lg w-fit">
        {(['all', 'active', 'paused', 'completed', 'archived'] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilter(st)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              filter === st ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            {st === 'all' ? t(lang, 'all') : t(lang, `status_${st}`)}
          </button>
        ))}
      </div>

      {/* Create/Edit Form */}
      {showForm && (
        <form
          onSubmit={(e) => void handleSaveProject(e)}
          className="bg-[#0B0F18] border border-blue-500/35 rounded-xl p-6 space-y-4"
        >
          <h3 className="text-base font-semibold text-white">
            {editing ? t(lang, 'edit') : t(lang, 'newProject')}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs text-slate-300">{t(lang, 'projectName')}</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-[#070A10] border border-white/[0.1] rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-300">{t(lang, 'projectStatus')}</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                className="w-full bg-[#070A10] border border-white/[0.1] rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
              >
                <option value="active">{t(lang, 'status_active')}</option>
                <option value="paused">{t(lang, 'status_paused')}</option>
                <option value="completed">{t(lang, 'status_completed')}</option>
                <option value="archived">{t(lang, 'status_archived')}</option>
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs text-slate-300">{t(lang, 'projectDesc')}</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-[#070A10] border border-white/[0.1] rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs text-slate-300">{t(lang, 'projectTags')}</label>
            <input
              type="text"
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              placeholder="Web, API, Automation"
              className="w-full bg-[#070A10] border border-white/[0.1] rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </div>
          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg"
            >
              {saving ? t(lang, 'loading') : t(lang, 'save')}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 text-xs font-medium rounded-lg"
            >
              {t(lang, 'cancel')}
            </button>
          </div>
        </form>
      )}

      {/* Projects Grid */}
      {visibleProjects.length === 0 ? (
        <div className="bg-[#0B0F18] border border-white/[0.08] rounded-xl p-12 text-center space-y-3">
          <p className="text-sm text-slate-400">{t(lang, 'empty')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {visibleProjects.map((proj) => {
            const projTasks = tasks.filter((item) => item.projectId === proj.id);
            const doneCount = projTasks.filter((item) => item.status === 'completed').length;
            const computedProgress =
              projTasks.length > 0 ? Math.round((doneCount / projTasks.length) * 100) : proj.progress;

            return (
              <article
                key={proj.id}
                className="bg-[#0B0F18] border border-white/[0.08] rounded-xl p-5 space-y-4 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-semibold text-white">{proj.name}</h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {t(lang, `status_${proj.status}`)}
                        {proj.tags.length > 0 ? ` · ${proj.tags.join(' · ')}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(proj)}
                        className="p-2 text-slate-400 hover:text-white bg-white/[0.03] rounded-lg"
                        title={t(lang, 'edit')}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteProject(proj.id)}
                        className="p-2 text-slate-400 hover:text-red-400 bg-white/[0.03] rounded-lg"
                        title={t(lang, 'delete')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <p className="text-sm text-slate-300 leading-relaxed">
                    {proj.description || '—'}
                  </p>

                  {/* Progress */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">
                        {t(lang, 'progressLabel')} ({doneCount}/{projTasks.length})
                      </span>
                      <span className="font-mono-tabular text-blue-400 font-semibold">
                        {computedProgress}%
                      </span>
                    </div>
                    <div className="h-1.5 bg-white/[0.06] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-blue-600 to-red-500 rounded-full"
                        style={{ width: `${computedProgress}%` }}
                      />
                    </div>
                  </div>

                  {/* Project Tasks List */}
                  {projTasks.length > 0 && (
                    <div className="pt-2 border-t border-white/[0.06] divide-y divide-white/[0.05]">
                      {projTasks.slice(0, 4).map((pt) => (
                        <div key={pt.id} className="py-1.5 flex items-center justify-between text-xs">
                          <span className="text-slate-300 truncate">{pt.title}</span>
                          <span className="text-slate-400 shrink-0 ms-2">
                            {t(lang, `tstatus_${pt.status}`)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Inline Add Task */}
                <div className="pt-2 border-t border-white/[0.06]">
                  {taskProjectTarget === proj.id ? (
                    <form
                      onSubmit={(e) => void handleCreateTaskInProject(e, proj.id)}
                      className="space-y-2.5 pt-2"
                    >
                      <input
                        type="text"
                        required
                        value={taskTitle}
                        onChange={(e) => setTaskTitle(e.target.value)}
                        placeholder={t(lang, 'taskTitle')}
                        className="w-full bg-[#070A10] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-white"
                      />
                      <input
                        type="text"
                        value={taskDesc}
                        onChange={(e) => setTaskDesc(e.target.value)}
                        placeholder={t(lang, 'taskDesc')}
                        className="w-full bg-[#070A10] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-white"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={taskBotId}
                          onChange={(e) => setTaskBotId(e.target.value)}
                          className="bg-[#070A10] border border-white/[0.1] rounded-lg px-2.5 py-2 text-xs text-white"
                        >
                          {bots.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name}
                            </option>
                          ))}
                        </select>
                        <select
                          value={taskPriority}
                          onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}
                          className="bg-[#070A10] border border-white/[0.1] rounded-lg px-2.5 py-2 text-xs text-white"
                        >
                          <option value="low">{t(lang, 'priority_low')}</option>
                          <option value="medium">{t(lang, 'priority_medium')}</option>
                          <option value="high">{t(lang, 'priority_high')}</option>
                          <option value="critical">{t(lang, 'priority_critical')}</option>
                        </select>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          className="px-3 py-1.5 bg-blue-600 text-white text-xs font-medium rounded-md"
                        >
                          {t(lang, 'create')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setTaskProjectTarget(null)}
                          className="px-3 py-1.5 bg-white/[0.04] text-slate-300 text-xs rounded-md"
                        >
                          {t(lang, 'cancel')}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setTaskProjectTarget(proj.id);
                        setTaskBotId(bots[0]?.id || '');
                      }}
                      className="inline-flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 font-medium"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t(lang, 'addTaskToProject')}</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}
