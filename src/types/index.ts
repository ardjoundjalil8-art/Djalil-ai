export type Language = 'ar' | 'fr' | 'en';

export type NavPage =
  | 'dashboard'
  | 'chat'
  | 'projects'
  | 'bots'
  | 'models'
  | 'tasks'
  | 'memory'
  | 'servers'
  | 'devcenter'
  | 'settings';

export type ProjectStatus = 'active' | 'paused' | 'completed' | 'archived';
export type TaskStatus = 'pending' | 'approved' | 'in_progress' | 'completed' | 'failed' | 'rejected';
export type TaskPriority = 'low' | 'medium' | 'high' | 'critical';
export type BotSpecialty =
  | 'coding'
  | 'design'
  | 'research'
  | 'image'
  | 'video'
  | 'project_manager'
  | 'debugger'
  | 'custom';
export type BotStatus = 'active' | 'standby' | 'disabled';
export type MemoryCategory = 'project_context' | 'decision' | 'preference' | 'technical' | 'fact';
export type MemoryImportance = 'normal' | 'high' | 'pinned';
export type DevLanguage = 'html' | 'typescript' | 'react' | 'python' | 'css';

export const LIMITS = {
  NAME_MAX: 120,
  TITLE_MAX: 160,
  DESC_MAX: 2000,
  TASK_DESC_MAX: 4000,
  RESULT_MAX: 20000,
  PROMPT_MAX: 4000,
  MEMORY_MAX: 8000,
  MESSAGE_MAX: 25000,
  CODE_MAX: 100000,
  TAGS_MAX: 10,
} as const;

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  preferredLang: Language;
  glowEnabled: boolean;
  particlesEnabled: boolean;
  autoSaveMemories: boolean;
  requireApproval: boolean;
  botsInitialized: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Project {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  status: ProjectStatus;
  progress: number;
  tags: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Task {
  id: string;
  ownerId: string;
  projectId: string;
  botId: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  requiresApproval: boolean;
  result: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Bot {
  id: string;
  ownerId: string;
  name: string;
  role: string;
  specialty: BotSpecialty;
  description: string;
  systemPrompt: string;
  status: BotStatus;
  model: string;
  tasksCompleted: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MemoryItem {
  id: string;
  ownerId: string;
  projectId: string;
  title: string;
  content: string;
  category: MemoryCategory;
  importance: MemoryImportance;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProposedAction {
  id: string;
  title: string;
  description: string;
  botSpecialty: BotSpecialty;
  priority: TaskPriority;
  requiresApproval: boolean;
  collaborate?: boolean;
  status: 'pending' | 'approved' | 'rejected' | 'completed';
  taskId?: string;
  result?: string;
}

export interface ChatMessage {
  id: string;
  ownerId: string;
  projectId: string;
  role: 'user' | 'assistant' | 'bot';
  botName: string;
  content: string;
  analysis: string;
  proposedActions: ProposedAction[];
  suggestedMemoryTitle: string;
  suggestedMemoryContent: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AiTool {
  id: string;
  ownerId: string;
  name: string;
  provider: string;
  category: 'model' | 'tool' | 'integration';
  endpointOrModelId: string;
  description: string;
  enabled: boolean;
  configStatus: 'connected' | 'needs_key' | 'disconnected';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DevWorkspace {
  id: string;
  ownerId: string;
  projectId: string;
  name: string;
  language: DevLanguage;
  code: string;
  previewHtml: string;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExternalNode {
  id: string;
  ownerId: string;
  name: string;
  url: string;
  kind: 'api' | 'webhook' | 'compute';
  lastStatus: string;
  lastLatencyMs: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SystemMetrics {
  hostname: string;
  platform: string;
  arch: string;
  nodeVersion: string;
  uptimeSeconds: number;
  processUptimeSeconds: number;
  cpuCount: number;
  cpuModel: string;
  loadAvg: number[];
  memory: {
    totalBytes: number;
    usedBytes: number;
    freeBytes: number;
    usedPercent: number;
    processRssBytes: number;
    processHeapUsedBytes: number;
  };
  services: {
    apiServer: string;
    ollamaApi: 'connected' | 'needs_key' | 'disconnected';
  };
  sampledAt: string;
}

export interface AiStatusResponse {
  localModelConnected: boolean;
  defaultModel: string;
  providers: Array<{
    id: string;
    name: string;
    provider: string;
    status: 'connected' | 'needs_key' | 'disconnected';
    notes: string;
  }>;
}
