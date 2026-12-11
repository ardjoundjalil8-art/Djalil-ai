import { authFetch } from './firebase.ts';
import {
  incrementBotCount,
  updateProject,
  updateTaskStatusResult,
} from '../services/firestoreService.ts';
import type { Bot, Language, MemoryItem, Project, Task } from '../types/index.ts';

export async function recalculateProjectProgress(
  projectId: string,
  allTasks: Task[],
): Promise<void> {
  if (!projectId) return;
  const projectTasks = allTasks.filter((t) => t.projectId === projectId && t.status !== 'rejected');
  if (projectTasks.length === 0) {
    await updateProject(projectId, { progress: 0 });
    return;
  }
  const completedCount = projectTasks.filter((t) => t.status === 'completed').length;
  const progress = Math.round((completedCount / projectTasks.length) * 100);
  await updateProject(projectId, { progress });
}

export async function executeTaskWithBot(params: {
  task: Task;
  bot?: Bot;
  project?: Project;
  memories: MemoryItem[];
  allTasks: Task[];
  lang: Language;
  collaborators?: Bot[];
}): Promise<{ output: string; sources: Array<{ uri?: string; title?: string }> }> {
  const { task, bot, project, memories, allTasks, lang, collaborators = [] } = params;

  await updateTaskStatusResult(task.id, { status: 'in_progress' });

  const relevantMemories = memories.filter(
    (m) => !m.projectId || m.projectId === task.projectId || m.importance === 'pinned',
  );

  const projectContext = project
    ? `${project.name} (${project.status}): ${project.description}`
    : '';

  try {
    const res = await authFetch('/api/ai/execute-bot', {
      method: 'POST',
      body: JSON.stringify({
        botName: bot?.name ?? 'DJALIL Specialized Bot',
        botSpecialty: bot?.specialty ?? 'coding',
        botSystemPrompt: bot?.systemPrompt ?? '',
        taskTitle: task.title,
        taskDescription: task.description,
        projectContext,
        memories: relevantMemories.slice(0, 10),
        language: lang,
        collaborators: collaborators.slice(0, 2).map((agent) => ({ name: agent.name, specialty: agent.specialty, systemPrompt: agent.systemPrompt })),
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Bot execution failed.');
    }

    const sources: Array<{ uri?: string; title?: string }> = Array.isArray(data.sources)
      ? data.sources
      : [];

    const sourceBlock =
      sources.length > 0
        ? `\n\n---\nSources:\n${sources
            .map((s) => `- ${s.title || s.uri}: ${s.uri}`)
            .join('\n')}`
        : '';

    const finalOutput = `${String(data.output || '').trim()}${sourceBlock}`;

    await updateTaskStatusResult(task.id, {
      status: 'completed',
      result: finalOutput,
      botId: bot?.id || task.botId,
    });

    if (bot) {
      await incrementBotCount(bot.id, (bot.tasksCompleted || 0) + 1);
    }

    if (task.projectId) {
      const updatedTaskList = allTasks.map((t) =>
        t.id === task.id ? { ...t, status: 'completed' as const } : t,
      );
      await recalculateProjectProgress(task.projectId, updatedTaskList);
    }

    return { output: finalOutput, sources };
  } catch (err) {
    await updateTaskStatusResult(task.id, {
      status: 'failed',
      result: err instanceof Error ? err.message : 'Execution failed',
    });
    throw err;
  }
}
