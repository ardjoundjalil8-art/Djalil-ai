import {
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { CORE_SPECIALIZED_BOTS } from '../lib/defaultBots.ts';
import {
  LIMITS,
  type AiTool,
  type Bot,
  type ChatMessage,
  type DevWorkspace,
  type ExternalNode,
  type Language,
  type MemoryItem,
  type Project,
  type Task,
  type UserProfile,
} from '../types/index.ts';

function clip(value: string, max: number): string {
  return value.slice(0, max);
}

export async function ensureUserProfile(
  uid: string,
  email: string,
  displayName: string,
  defaultLang: Language = 'ar',
): Promise<UserProfile> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const profile: UserProfile = {
      uid,
      email: clip(email || '', 256),
      displayName: clip(displayName || 'DJALIL Operator', LIMITS.NAME_MAX),
      preferredLang: defaultLang,
      glowEnabled: true,
      particlesEnabled: true,
      autoSaveMemories: true,
      requireApproval: true,
      botsInitialized: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profile);
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      | 'displayName'
      | 'preferredLang'
      | 'glowEnabled'
      | 'particlesEnabled'
      | 'autoSaveMemories'
      | 'requireApproval'
      | 'botsInitialized'
    >
  >,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...updates,
      ...(updates.displayName !== undefined ? { displayName: clip(updates.displayName, LIMITS.NAME_MAX) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function seedCoreBotsOnce(uid: string, lang: Language): Promise<Bot[]> {
  const existing = await listOwnedDocs<Bot>('bots', uid);
  if (existing.length > 0) {
    return existing;
  }

  const created: Bot[] = [];
  for (const seed of CORE_SPECIALIZED_BOTS) {
    const id = await createBot(uid, {
      name: seed.name[lang],
      role: seed.role[lang],
      specialty: seed.specialty,
      description: seed.description[lang],
      systemPrompt: seed.systemPrompt,
      status: 'active',
      model: seed.model,
    });
    created.push({
      id,
      ownerId: uid,
      name: seed.name[lang],
      role: seed.role[lang],
      specialty: seed.specialty,
      description: seed.description[lang],
      systemPrompt: seed.systemPrompt,
      status: 'active',
      model: seed.model,
      tasksCompleted: 0,
    });
  }
  await updateUserProfile(uid, { botsInitialized: true });
  return created;
}

export async function listOwnedDocs<T extends { id: string }>(
  collectionName: string,
  uid: string,
  maxItems = 100,
): Promise<T[]> {
  try {
    const q = query(collection(db, collectionName), where('ownerId', '==', uid), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, collectionName);
  }
}

// Projects
export async function createProject(
  uid: string,
  data: Pick<Project, 'name' | 'description' | 'status' | 'tags'>,
): Promise<string> {
  try {
    const ref = await addDoc(collection(db, 'projects'), {
      ownerId: uid,
      name: clip(data.name.trim(), LIMITS.NAME_MAX),
      description: clip(data.description.trim(), LIMITS.DESC_MAX),
      status: data.status,
      progress: 0,
      tags: data.tags.slice(0, LIMITS.TAGS_MAX).map((t) => clip(t.trim(), 40)).filter(Boolean),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'projects');
  }
}

export async function updateProject(
  projectId: string,
  updates: Partial<Pick<Project, 'name' | 'description' | 'status' | 'progress' | 'tags'>>,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      ...(updates.name !== undefined ? { name: clip(updates.name.trim(), LIMITS.NAME_MAX) } : {}),
      ...(updates.description !== undefined ? { description: clip(updates.description.trim(), LIMITS.DESC_MAX) } : {}),
      ...(updates.status !== undefined ? { status: updates.status } : {}),
      ...(updates.progress !== undefined ? { progress: Math.max(0, Math.min(100, Math.round(updates.progress))) } : {}),
      ...(updates.tags !== undefined
        ? { tags: updates.tags.slice(0, LIMITS.TAGS_MAX).map((t) => clip(t.trim(), 40)).filter(Boolean) }
        : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `projects/${projectId}`);
  }
}

export async function deleteOwnedDoc(collectionName: string, docId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, collectionName, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${collectionName}/${docId}`);
  }
}

// Tasks
export async function createTask(
  uid: string,
  data: Omit<Task, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  try {
    const ref = await addDoc(collection(db, 'tasks'), {
      ownerId: uid,
      projectId: clip(data.projectId || '', 128),
      botId: clip(data.botId || '', 128),
      title: clip(data.title.trim(), LIMITS.TITLE_MAX),
      description: clip(data.description.trim(), LIMITS.TASK_DESC_MAX),
      status: data.status,
      priority: data.priority,
      requiresApproval: Boolean(data.requiresApproval),
      result: clip(data.result || '', LIMITS.RESULT_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'tasks');
  }
}

export async function updateTaskStatusResult(
  taskId: string,
  updates: Partial<Pick<Task, 'status' | 'result' | 'botId'>>,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'tasks', taskId), {
      ...(updates.status !== undefined ? { status: updates.status } : {}),
      ...(updates.result !== undefined ? { result: clip(updates.result, LIMITS.RESULT_MAX) } : {}),
      ...(updates.botId !== undefined ? { botId: clip(updates.botId, 128) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tasks/${taskId}`);
  }
}

export async function updateTaskDetails(
  taskId: string,
  updates: Partial<Pick<Task, 'title' | 'description' | 'botId' | 'priority' | 'requiresApproval'>>,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'tasks', taskId), {
      ...(updates.title !== undefined ? { title: clip(updates.title.trim(), LIMITS.TITLE_MAX) } : {}),
      ...(updates.description !== undefined ? { description: clip(updates.description.trim(), LIMITS.TASK_DESC_MAX) } : {}),
      ...(updates.botId !== undefined ? { botId: clip(updates.botId, 128) } : {}),
      ...(updates.priority !== undefined ? { priority: updates.priority } : {}),
      ...(updates.requiresApproval !== undefined ? { requiresApproval: Boolean(updates.requiresApproval) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tasks/${taskId}`);
  }
}

// Bots
export async function createBot(
  uid: string,
  data: Omit<Bot, 'id' | 'ownerId' | 'tasksCompleted' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  try {
    const ref = await addDoc(collection(db, 'bots'), {
      ownerId: uid,
      name: clip(data.name.trim(), 100),
      role: clip(data.role.trim(), 100),
      specialty: data.specialty,
      description: clip(data.description.trim(), 1000),
      systemPrompt: clip(data.systemPrompt.trim(), LIMITS.PROMPT_MAX),
      status: data.status,
      model: clip(data.model.trim() || 'gemini-4-hydrogen', 100),
      tasksCompleted: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'bots');
  }
}

export async function updateBot(
  botId: string,
  updates: Partial<Pick<Bot, 'name' | 'role' | 'specialty' | 'description' | 'systemPrompt' | 'status' | 'model'>>,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'bots', botId), {
      ...(updates.name !== undefined ? { name: clip(updates.name.trim(), 100) } : {}),
      ...(updates.role !== undefined ? { role: clip(updates.role.trim(), 100) } : {}),
      ...(updates.specialty !== undefined ? { specialty: updates.specialty } : {}),
      ...(updates.description !== undefined ? { description: clip(updates.description.trim(), 1000) } : {}),
      ...(updates.systemPrompt !== undefined ? { systemPrompt: clip(updates.systemPrompt.trim(), LIMITS.PROMPT_MAX) } : {}),
      ...(updates.status !== undefined ? { status: updates.status } : {}),
      ...(updates.model !== undefined ? { model: clip(updates.model.trim(), 100) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bots/${botId}`);
  }
}

export async function incrementBotCount(botId: string, nextCount: number): Promise<void> {
  try {
    await updateDoc(doc(db, 'bots', botId), {
      tasksCompleted: Math.max(0, nextCount),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bots/${botId}`);
  }
}

// Memories
export async function createMemory(
  uid: string,
  data: Omit<MemoryItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  try {
    const ref = await addDoc(collection(db, 'memories'), {
      ownerId: uid,
      projectId: clip(data.projectId || '', 128),
      title: clip(data.title.trim(), LIMITS.TITLE_MAX),
      content: clip(data.content.trim(), LIMITS.MEMORY_MAX),
      category: data.category,
      importance: data.importance,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'memories');
  }
}

export async function updateMemory(
  memoryId: string,
  updates: Partial<Pick<MemoryItem, 'title' | 'content' | 'category' | 'importance'>>,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'memories', memoryId), {
      ...(updates.title !== undefined ? { title: clip(updates.title.trim(), LIMITS.TITLE_MAX) } : {}),
      ...(updates.content !== undefined ? { content: clip(updates.content.trim(), LIMITS.MEMORY_MAX) } : {}),
      ...(updates.category !== undefined ? { category: updates.category } : {}),
      ...(updates.importance !== undefined ? { importance: updates.importance } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `memories/${memoryId}`);
  }
}

// Chat Messages
export async function createChatMessage(
  uid: string,
  data: Omit<ChatMessage, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  try {
    const ref = await addDoc(collection(db, 'chatMessages'), {
      ownerId: uid,
      projectId: clip(data.projectId || '', 128),
      role: data.role,
      botName: clip(data.botName || '', 100),
      content: clip(data.content, LIMITS.MESSAGE_MAX),
      analysis: clip(data.analysis || '', 4000),
      proposedActions: (data.proposedActions || []).slice(0, 8),
      suggestedMemoryTitle: clip(data.suggestedMemoryTitle || '', LIMITS.TITLE_MAX),
      suggestedMemoryContent: clip(data.suggestedMemoryContent || '', 4000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'chatMessages');
  }
}

export async function updateChatProposedActions(
  messageId: string,
  proposedActions: ChatMessage['proposedActions'],
): Promise<void> {
  try {
    await updateDoc(doc(db, 'chatMessages', messageId), {
      proposedActions: proposedActions.slice(0, 8),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chatMessages/${messageId}`);
  }
}

// AI Tools
export async function createAiTool(
  uid: string,
  data: Omit<AiTool, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  try {
    const ref = await addDoc(collection(db, 'aiTools'), {
      ownerId: uid,
      name: clip(data.name.trim(), 100),
      provider: clip(data.provider.trim(), 80),
      category: data.category,
      endpointOrModelId: clip(data.endpointOrModelId.trim(), 160),
      description: clip(data.description.trim(), 1000),
      enabled: Boolean(data.enabled),
      configStatus: data.configStatus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'aiTools');
  }
}

export async function updateAiTool(
  toolId: string,
  updates: Partial<Pick<AiTool, 'name' | 'provider' | 'category' | 'endpointOrModelId' | 'description' | 'enabled' | 'configStatus'>>,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'aiTools', toolId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `aiTools/${toolId}`);
  }
}

// Dev Workspaces
export async function createDevWorkspace(
  uid: string,
  data: Omit<DevWorkspace, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  try {
    const ref = await addDoc(collection(db, 'devWorkspaces'), {
      ownerId: uid,
      projectId: clip(data.projectId || '', 128),
      name: clip(data.name.trim(), LIMITS.NAME_MAX),
      language: data.language,
      code: clip(data.code, LIMITS.CODE_MAX),
      previewHtml: clip(data.previewHtml, LIMITS.CODE_MAX),
      notes: clip(data.notes || '', 4000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'devWorkspaces');
  }
}

export async function updateDevWorkspace(
  workspaceId: string,
  updates: Partial<Pick<DevWorkspace, 'name' | 'language' | 'code' | 'previewHtml' | 'notes'>>,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'devWorkspaces', workspaceId), {
      ...(updates.name !== undefined ? { name: clip(updates.name.trim(), LIMITS.NAME_MAX) } : {}),
      ...(updates.language !== undefined ? { language: updates.language } : {}),
      ...(updates.code !== undefined ? { code: clip(updates.code, LIMITS.CODE_MAX) } : {}),
      ...(updates.previewHtml !== undefined ? { previewHtml: clip(updates.previewHtml, LIMITS.CODE_MAX) } : {}),
      ...(updates.notes !== undefined ? { notes: clip(updates.notes, 4000) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `devWorkspaces/${workspaceId}`);
  }
}

// External Nodes
export async function createExternalNode(
  uid: string,
  data: Omit<ExternalNode, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  try {
    const ref = await addDoc(collection(db, 'externalNodes'), {
      ownerId: uid,
      name: clip(data.name.trim(), 100),
      url: clip(data.url.trim(), 500),
      kind: data.kind,
      lastStatus: clip(data.lastStatus || 'unchecked', 40),
      lastLatencyMs: Math.max(0, data.lastLatencyMs || 0),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'externalNodes');
  }
}

export async function updateExternalNode(
  nodeId: string,
  updates: Partial<Pick<ExternalNode, 'name' | 'url' | 'kind' | 'lastStatus' | 'lastLatencyMs'>>,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'externalNodes', nodeId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `externalNodes/${nodeId}`);
  }
}
