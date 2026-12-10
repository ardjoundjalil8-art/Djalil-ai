import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Brain, Edit3, Pin, Plus, Search, Trash2 } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext.tsx';
import { t } from '../lib/i18n.ts';
import { createMemory, deleteOwnedDoc, updateMemory } from '../services/firestoreService.ts';
import type { MemoryCategory, MemoryImportance, MemoryItem } from '../types/index.ts';

export function MemoryPage() {
  const { user, lang, memories, projects, refreshAllData, setGlobalError } = usePlatform();

  const [queryText, setQueryText] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | MemoryCategory>('all');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<MemoryItem | null>(null);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [projectId, setProjectId] = useState('');
  const [category, setCategory] = useState<MemoryCategory>('project_context');
  const [importance, setImportance] = useState<MemoryImportance>('normal');

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setContent('');
    setProjectId('');
    setCategory('project_context');
    setImportance('normal');
    setShowForm(true);
  };

  const openEdit = (mem: MemoryItem) => {
    setEditing(mem);
    setTitle(mem.title);
    setContent(mem.content);
    setProjectId(mem.projectId);
    setCategory(mem.category);
    setImportance(mem.importance);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim() || !content.trim()) return;
    try {
      if (editing) {
        await updateMemory(editing.id, { title, content, category, importance });
      } else {
        await createMemory(user.uid, {
          projectId,
          title,
          content,
          category,
          importance,
        });
      }
      setShowForm(false);
      await refreshAllData();
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to save memory.');
    }
  };

  const filtered = memories.filter((m) => {
    if (catFilter !== 'all' && m.category !== catFilter) return false;
    if (queryText.trim()) {
      const q = queryText.toLowerCase();
      return m.title.toLowerCase().includes(q) || m.content.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">{t(lang, 'memoryTitle')}</h2>
          <p className="text-sm text-slate-400">{t(lang, 'memorySubtitle')}</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg self-start"
        >
          <Plus className="w-4 h-4" />
          <span>{t(lang, 'addMemory')}</span>
        </button>
      </div>

      {/* Search & Filter */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-500 absolute top-1/2 -translate-y-1/2 start-3.5" />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder={t(lang, 'search')}
            className="w-full bg-[#0B0F18] border border-white/[0.08] rounded-lg ps-10 pe-4 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0B0F18] border border-white/[0.08] rounded-lg w-fit">
          {(['all', 'project_context', 'decision', 'preference', 'technical', 'fact'] as const).map(
            (cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  catFilter === cat ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {cat === 'all' ? t(lang, 'all') : t(lang, `mcat_${cat}`)}
              </button>
            ),
          )}
        </div>
      </div>

      {/* Add/Edit Form */}
      {showForm && (
        <form
          onSubmit={(e) => void handleSave(e)}
          className="bg-[#0B0F18] border border-blue-500/35 rounded-xl p-6 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t(lang, 'memTitle')}
              className="bg-[#070A10] border border-white/[0.1] rounded-lg px-3.5 py-2.5 text-sm text-white"
            />
            <select
              value={projectId}
              disabled={Boolean(editing)}
              onChange={(e) => setProjectId(e.target.value)}
              className="bg-[#070A10] border border-white/[0.1] rounded-lg px-3.5 py-2.5 text-sm text-white disabled:opacity-50"
            >
              <option value="">{t(lang, 'globalContext')}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as MemoryCategory)}
              className="bg-[#070A10] border border-white/[0.1] rounded-lg px-3.5 py-2.5 text-sm text-white"
            >
              {(['project_context', 'decision', 'preference', 'technical', 'fact'] as MemoryCategory[]).map(
                (c) => (
                  <option key={c} value={c}>
                    {t(lang, `mcat_${c}`)}
                  </option>
                ),
              )}
            </select>
            <select
              value={importance}
              onChange={(e) => setImportance(e.target.value as MemoryImportance)}
              className="bg-[#070A10] border border-white/[0.1] rounded-lg px-3.5 py-2.5 text-sm text-white"
            >
              {(['normal', 'high', 'pinned'] as MemoryImportance[]).map((imp) => (
                <option key={imp} value={imp}>
                  {t(lang, `mimp_${imp}`)}
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={4}
            required
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={t(lang, 'memContent')}
            className="w-full bg-[#070A10] border border-white/[0.1] rounded-lg px-3.5 py-2.5 text-sm text-white"
          />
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

      {/* Memories List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.length === 0 ? (
          <div className="col-span-full bg-[#0B0F18] border border-white/[0.08] rounded-xl p-10 text-center text-sm text-slate-400">
            {t(lang, 'empty')}
          </div>
        ) : (
          filtered.map((mem) => {
            const proj = projects.find((p) => p.id === mem.projectId);
            return (
              <article
                key={mem.id}
                className="bg-[#0B0F18] border border-white/[0.08] rounded-xl p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <Brain className="w-4 h-4 text-blue-400 shrink-0" />
                      <h3 className="text-sm font-semibold text-white truncate">{mem.title}</h3>
                    </div>
                    <p className="text-xs text-slate-400">
                      {t(lang, `mcat_${mem.category}`)} · {t(lang, `mimp_${mem.importance}`)}
                      {proj ? ` · ${proj.name}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        void updateMemory(mem.id, {
                          importance: mem.importance === 'pinned' ? 'normal' : 'pinned',
                        }).then(refreshAllData)
                      }
                      className={`p-1.5 rounded-md ${
                        mem.importance === 'pinned' ? 'text-red-400' : 'text-slate-500 hover:text-white'
                      }`}
                      title={t(lang, 'mimp_pinned')}
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(mem)}
                      className="p-1.5 text-slate-400 hover:text-white"
                      title={t(lang, 'edit')}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteOwnedDoc('memories', mem.id).then(refreshAllData)}
                      className="p-1.5 text-slate-400 hover:text-red-400"
                      title={t(lang, 'delete')}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-sm text-slate-300 whitespace-pre-wrap leading-relaxed">
                  {mem.content}
                </p>
              </article>
            );
          })
        )}
      </div>
    </motion.div>
  );
}
