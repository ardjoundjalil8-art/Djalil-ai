import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { BookmarkPlus, Bot, Check, Send, Trash2, X } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { t } from '../lib/i18n.ts';
import { executeTaskWithBot } from '../lib/taskExecutor.ts';
import {
  createBot,
  createChatMessage,
  createMemory,
  createTask,
  deleteOwnedDoc,
  updateChatProposedActions,
} from '../services/firestoreService.ts';
import type { ChatMessage, ProposedAction } from '../types/index.ts';


function makeLocalMessage(
  ownerId: string,
  data: Omit<ChatMessage, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
): ChatMessage {
  const timestamp = { seconds: Math.floor(Date.now() / 1000) };
  return {
    id,
    ownerId,
    ...data,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function ChatPage() {
  const {
    user,
    lang,
    profile,
    projects,
    bots,
    memories,
    messages,
    tasks,
    refreshAllData,
    setGlobalError,
  } = usePlatform();

  const [input, setInput] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [sending, setSending] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [savedMemIds, setSavedMemIds] = useState<Record<string, boolean>>({});
  const [localMessages, setLocalMessages] = useState<ChatMessage[]>([]);
  const [localMessagesOwner, setLocalMessagesOwner] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // Keep chat usable if Firestore temporarily rejects chatMessages writes.
  // These fallback messages are private to this browser and this signed-in user.
  useEffect(() => {
    if (!user) return;
    setLocalMessagesOwner(null);
    try {
      const raw = window.localStorage.getItem(`djalil-ai-chat-${user.uid}`);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      setLocalMessages(Array.isArray(parsed) ? (parsed as ChatMessage[]) : []);
    } catch {
      setLocalMessages([]);
    }
    setLocalMessagesOwner(user.uid);
  }, [user?.uid]);

  useEffect(() => {
    if (!user || localMessagesOwner !== user.uid) return;
    try {
      window.localStorage.setItem(`djalil-ai-chat-${user.uid}`, JSON.stringify(localMessages));
    } catch (error) {
      console.warn('Could not persist local chat history in this browser.', error);
    }
  }, [localMessages, localMessagesOwner, user?.uid]);

  const sortedMessages = useMemo(() => {
    const merged = [
      ...messages,
      ...localMessages.filter((local) => !messages.some((remote) => remote.id === local.id)),
    ];
    const filtered = selectedProjectId
      ? merged.filter((m) => m.projectId === selectedProjectId || m.projectId === '')
      : merged;
    return [...filtered].sort((a, b) => {
      const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
      const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
      return ta - tb;
    });
  }, [messages, localMessages, selectedProjectId]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !input.trim() || sending) return;

    const userText = input.trim();
    setInput('');
    setSending(true);

    try {
      const userMessage = {
        projectId: selectedProjectId,
        role: 'user' as const,
        botName: '',
        content: userText,
        analysis: '',
        proposedActions: [],
        suggestedMemoryTitle: '',
        suggestedMemoryContent: '',
      };
      try {
        await createChatMessage(user.uid, userMessage);
      } catch (storageError) {
        console.warn('Firestore could not save the user message; keeping it in this browser.', storageError);
        setLocalMessages((prev) => [...prev, makeLocalMessage(user.uid, userMessage)]);
      }

      const relevantMemories = memories.filter(
        (m) => !selectedProjectId || m.projectId === '' || m.projectId === selectedProjectId || m.importance === 'pinned',
      );

      const historyPayload = sortedMessages.slice(-8).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const res = await authFetch('/api/ai/brain', {
        method: 'POST',
        body: JSON.stringify({
          message: userText,
          language: lang,
          history: historyPayload,
          projects,
          bots,
          memories: relevantMemories,
          activeProjectId: selectedProjectId,
          requireApproval: profile?.requireApproval ?? true,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Central Brain request failed.');
      }

      const suggestedBots = Array.isArray(data.suggestedBots) ? data.suggestedBots.slice(0, 3) : [];
      const validSpecialties = ['coding', 'design', 'research', 'image', 'video', 'project_manager', 'debugger', 'custom'];
      let createdBotCount = 0;
      for (const item of suggestedBots) {
        const specialty = validSpecialties.includes(String(item.specialty))
          ? (String(item.specialty) as import('../types/index.ts').BotSpecialty)
          : 'custom';
        const botName = String(item.name || '').trim().slice(0, 100);
        if (!botName || bots.some((existing) => existing.name.toLowerCase() === botName.toLowerCase())) continue;
        try {
          await createBot(user.uid, {
            name: botName,
            role: String(item.role || 'Specialist').slice(0, 100),
            specialty,
            description: String(item.description || '').slice(0, 1000),
            systemPrompt: String(item.systemPrompt || '').slice(0, 4000),
            status: 'active',
            model: 'qwen2.5:3b',
          });
          createdBotCount += 1;
        } catch (storageError) {
          console.warn(`Could not save suggested bot "${botName}".`, storageError);
        }
      }

      const actions: ProposedAction[] = Array.isArray(data.proposedActions)
        ? data.proposedActions.slice(0, 8).map((a: Record<string, unknown>, idx: number) => ({
            id: `act_${Date.now()}_${idx}`,
            title: String(a.title || 'Task'),
            description: String(a.description || '') + (a.collaborate ? '\n🤝 تنفيذ تعاوني بين عدة بوتات.' : ''),
            botSpecialty: (a.botSpecialty as ProposedAction['botSpecialty']) || 'coding',
            priority: (a.priority as ProposedAction['priority']) || 'medium',
            requiresApproval: Boolean(a.requiresApproval),
            collaborate: Boolean(a.collaborate),
            status: 'pending',
          }))
        : [];

      const sugMem = data.suggestedMemory || {};
      const shouldSuggest = Boolean(sugMem.shouldSave && sugMem.title && sugMem.content);

      const replyText = String(data.reply ?? data.response ?? data.text ?? '').trim();
      if (!replyText) {
        console.error('Central Brain returned no visible reply. Response payload:', data);
        throw new Error('وصل رد فارغ من العقل المركزي. راجع سجل السيرفر لمعرفة سبب ذلك.');
      }
      const assistantMessage = {
        projectId: selectedProjectId,
        role: 'assistant' as const,
        botName: t(lang, 'chatTitle'),
        content: replyText + (createdBotCount > 0 ? `\\n\\n✅ تم إنشاء ${createdBotCount} بوت جديد وإضافته إلى قائمة البوتات.` : ''),
        analysis: String(data.analysis || ''),
        proposedActions: actions,
        suggestedMemoryTitle: shouldSuggest ? String(sugMem.title || '') : '',
        suggestedMemoryContent: shouldSuggest ? String(sugMem.content || '') : '',
      };
      let assistantMsgId = '';
      try {
        assistantMsgId = await createChatMessage(user.uid, assistantMessage);
      } catch (storageError) {
        console.warn('Firestore could not save the assistant reply; keeping it in this browser.', storageError);
      }
      // Always render the reply immediately in this browser. Reuse the Firestore
      // document ID when available so the live Firestore copy is de-duplicated.
      const visibleAssistant = makeLocalMessage(user.uid, assistantMessage, assistantMsgId || undefined);
      assistantMsgId = visibleAssistant.id;
      setLocalMessages((prev) => [
        ...prev.filter((item) => item.id !== visibleAssistant.id),
        visibleAssistant,
      ]);

      if (shouldSuggest && profile?.autoSaveMemories) {
        const validCat = ['project_context', 'decision', 'preference', 'technical', 'fact'].includes(
          String(sugMem.category),
        )
          ? (String(sugMem.category) as 'project_context' | 'decision' | 'preference' | 'technical' | 'fact')
          : 'project_context';
        try {
          await createMemory(user.uid, {
            projectId: selectedProjectId,
            title: String(sugMem.title),
            content: String(sugMem.content),
            category: validCat,
            importance: 'high',
          });
          setSavedMemIds((prev) => ({ ...prev, [assistantMsgId]: true }));
        } catch (storageError) {
          console.warn('Could not save the suggested memory.', storageError);
        }
      }

      await refreshAllData();
      setTimeout(() => {
        scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
      }, 80);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Central Brain failed.');
    } finally {
      setSending(false);
    }
  };

  const handleApproveAction = async (msg: ChatMessage, action: ProposedAction) => {
    if (!user) return;
    setActionBusyId(action.id);
    try {
      const targetBot =
        bots.find((b) => b.specialty === action.botSpecialty && b.status === 'active') ||
        bots.find((b) => b.specialty === action.botSpecialty) ||
        bots[0];

      const taskId = await createTask(user.uid, {
        projectId: msg.projectId || selectedProjectId || '',
        botId: targetBot?.id || '',
        title: action.title,
        description: action.description,
        status: 'approved',
        priority: action.priority,
        requiresApproval: action.requiresApproval,
        result: '',
      });

      const createdTask = {
        id: taskId,
        ownerId: user.uid,
        projectId: msg.projectId || selectedProjectId || '',
        botId: targetBot?.id || '',
        title: action.title,
        description: action.description,
        status: 'approved' as const,
        priority: action.priority,
        requiresApproval: action.requiresApproval,
        result: '',
      };

      const project = projects.find((p) => p.id === createdTask.projectId);

      const { output } = await executeTaskWithBot({
        task: createdTask,
        bot: targetBot,
        project,
        memories,
        allTasks: [...tasks, createdTask],
        lang,
        collaborators: action.collaborate ? bots.filter((candidate) => candidate.status === 'active' && candidate.id !== targetBot?.id).slice(0, 2) : [],
      });

      const updatedActions: ProposedAction[] = msg.proposedActions.map((item) =>
        item.id === action.id
          ? { ...item, status: 'completed', taskId, result: output.slice(0, 600) }
          : item,
      );
      await updateChatProposedActions(msg.id, updatedActions);

      await createChatMessage(user.uid, {
        projectId: msg.projectId || selectedProjectId || '',
        role: 'bot',
        botName: targetBot?.name || action.botSpecialty,
        content: output,
        analysis: `${action.title}`,
        proposedActions: [],
        suggestedMemoryTitle: '',
        suggestedMemoryContent: '',
      });

      await refreshAllData();
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Bot execution failed.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRejectAction = async (msg: ChatMessage, actionId: string) => {
    const updatedActions: ProposedAction[] = msg.proposedActions.map((item) =>
      item.id === actionId ? { ...item, status: 'rejected' } : item,
    );
    await updateChatProposedActions(msg.id, updatedActions);
    await refreshAllData();
  };

  const handleSaveSuggestedMemory = async (msg: ChatMessage) => {
    if (!user || !msg.suggestedMemoryTitle || !msg.suggestedMemoryContent) return;
    try {
      await createMemory(user.uid, {
        projectId: msg.projectId || selectedProjectId || '',
        title: msg.suggestedMemoryTitle,
        content: msg.suggestedMemoryContent,
        category: 'project_context',
        importance: 'high',
      });
      setSavedMemIds((prev) => ({ ...prev, [msg.id]: true }));
      await refreshAllData();
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to save memory.');
    }
  };

  const handleClearChat = async () => {
    for (const msg of sortedMessages.filter((item) => !item.id.startsWith('local-'))) {
      await deleteOwnedDoc('chatMessages', msg.id);
    }
    setLocalMessages([]);
    await refreshAllData();
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="flex flex-col h-[calc(100dvh-9rem)] bg-[#0B0F18] border border-white/[0.08] rounded-xl overflow-hidden"
    >
      {/* Top Workspace Toolbar */}
      <div className="p-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3 bg-[#080B12]">
        <div>
          <h2 className="text-base font-semibold text-white">{t(lang, 'chatTitle')}</h2>
          <p className="text-xs text-slate-400">{t(lang, 'chatSubtitle')}</p>
        </div>

        <div className="flex items-center gap-2.5">
          <label className="text-xs text-slate-400 hidden sm:inline">{t(lang, 'selectProjectContext')}</label>
          <select
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            className="bg-[#0D1320] border border-white/[0.1] text-xs text-white rounded-lg px-3 py-2 focus:outline-none focus:border-blue-500"
          >
            <option value="">{t(lang, 'globalContext')}</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          {sortedMessages.length > 0 && (
            <button
              type="button"
              onClick={() => void handleClearChat()}
              className="p-2 text-slate-400 hover:text-red-400 bg-white/[0.03] border border-white/[0.08] rounded-lg"
              title={t(lang, 'clearChat')}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Messages Feed */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 lg:p-6 space-y-5">
        {sortedMessages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-3 py-12">
            <Bot className="w-10 h-10 text-blue-400" />
            <h3 className="text-lg font-semibold text-white">{t(lang, 'chatTitle')}</h3>
            <p className="text-sm text-slate-400 leading-relaxed">{t(lang, 'chatSubtitle')}</p>
          </div>
        )}

        {sortedMessages.map((msg) => {
          const isUser = msg.role === 'user';
          const isBot = msg.role === 'bot';
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} space-y-2`}
            >
              <div
                className={`max-w-3xl w-full sm:w-auto rounded-xl p-4 border ${
                  isUser
                    ? 'bg-blue-600/15 border-blue-500/35 text-white'
                    : isBot
                      ? 'bg-[#101626] border-red-500/30 text-slate-100'
                      : 'bg-[#0E131F] border-white/[0.1] text-slate-100'
                }`}
              >
                {!isUser && (
                  <div className="flex items-center justify-between gap-3 text-xs text-blue-400 font-medium mb-2 pb-2 border-b border-white/[0.06]">
                    <span>{msg.botName || t(lang, 'chatTitle')}</span>
                    {msg.analysis && <span className="text-slate-400 truncate max-w-xs">{msg.analysis}</span>}
                  </div>
                )}

                <div className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                  {msg.content}
                </div>

                {/* Suggested Memory Action */}
                {msg.suggestedMemoryTitle && msg.suggestedMemoryContent && (
                  <div className="mt-4 pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-slate-300">
                      <span className="font-semibold text-blue-400">{msg.suggestedMemoryTitle}</span>
                      {' · '}
                      <span className="text-slate-400">{msg.suggestedMemoryContent.slice(0, 120)}</span>
                    </div>
                    <button
                      type="button"
                      disabled={savedMemIds[msg.id]}
                      onClick={() => void handleSaveSuggestedMemory(msg)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 rounded-md disabled:opacity-60"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      <span>{savedMemIds[msg.id] ? t(lang, 'memorySaved') : t(lang, 'saveSuggestedMemory')}</span>
                    </button>
                  </div>
                )}

                {/* Proposed Tasks & Approval Flow */}
                {msg.proposedActions && msg.proposedActions.length > 0 && (
                  <div className="mt-4 pt-3 border-t border-white/[0.08] space-y-2.5">
                    <p className="text-xs font-semibold text-slate-300">
                      {t(lang, 'proposedActionsTitle')}
                    </p>
                    <div className="divide-y divide-white/[0.06]">
                      {msg.proposedActions.map((act) => {
                        const busy = actionBusyId === act.id;
                        return (
                          <div key={act.id} className="py-2.5 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-sm font-medium text-white">{act.title}</span>
                              <span className="text-xs text-slate-400">
                                {t(lang, `spec_${act.botSpecialty}`)} · {t(lang, `priority_${act.priority}`)}
                              </span>
                            </div>
                            <p className="text-xs text-slate-400">{act.description}</p>
                            {act.status === 'pending' ? (
                              <div className="flex items-center gap-2 pt-1">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleApproveAction(msg, act)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-medium rounded-md"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>{busy ? t(lang, 'loading') : t(lang, 'approve')}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleRejectAction(msg, act.id)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-600/20 hover:bg-red-600/30 text-red-300 text-xs font-medium rounded-md"
                                >
                                  <X className="w-3.5 h-3.5" />
                                  <span>{t(lang, 'reject')}</span>
                                </button>
                              </div>
                            ) : (
                              <p className="text-xs font-medium text-blue-400">
                                {act.status === 'completed' ? t(lang, 'tstatus_completed') : t(lang, 'tstatus_rejected')}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {sending && (
          <div className="text-xs text-blue-400 font-medium py-2">{t(lang, 'thinking')}</div>
        )}
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => void handleSend(e)}
        className="p-3 lg:p-4 border-t border-white/[0.08] bg-[#080B12] flex items-center gap-3"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t(lang, 'chatPlaceholder')}
          className="flex-1 bg-[#0E131F] border border-white/[0.1] rounded-lg px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="inline-flex items-center gap-2 px-5 py-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">{t(lang, 'send')}</span>
        </button>
      </form>
    </motion.div>
  );
}
