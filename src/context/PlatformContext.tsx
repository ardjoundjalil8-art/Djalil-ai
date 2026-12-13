import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInAnonymously, type User } from 'firebase/auth';
import { auth, authFetch, logOut, signInWithGoogle, testConnection } from '../lib/firebase.ts';
import {
  ensureUserProfile,
  listOwnedDocs,
  seedCoreBotsOnce,
  updateUserProfile,
} from '../services/firestoreService.ts';
import type {
  AiStatusResponse,
  AiTool,
  Bot,
  ChatMessage,
  DevWorkspace,
  ExternalNode,
  Language,
  MemoryItem,
  NavPage,
  Project,
  Task,
  UserProfile,
} from '../types/index.ts';

interface PlatformContextValue {
  user: User | null;
  authReady: boolean;
  profile: UserProfile | null;
  lang: Language;
  activePage: NavPage;
  setActivePage: (page: NavPage) => void;
  setLang: (lang: Language) => Promise<void>;
  updatePreferences: (
    updates: Partial<Pick<UserProfile, 'glowEnabled' | 'particlesEnabled' | 'autoSaveMemories' | 'requireApproval' | 'displayName'>>,
  ) => Promise<void>;
  projects: Project[];
  tasks: Task[];
  bots: Bot[];
  memories: MemoryItem[];
  messages: ChatMessage[];
  aiTools: AiTool[];
  workspaces: DevWorkspace[];
  externalNodes: ExternalNode[];
  aiStatus: AiStatusResponse | null;
  dataLoading: boolean;
  refreshAllData: () => Promise<void>;
  handleSignIn: () => Promise<void>;
  handleSignOut: () => Promise<void>;
  restoreDefaultBots: () => Promise<void>;
  globalError: string | null;
  setGlobalError: (err: string | null) => void;
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

export function PlatformProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [lang, setLangState] = useState<Language>('ar');
  const [activePage, setActivePage] = useState<NavPage>('dashboard');

  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [bots, setBots] = useState<Bot[]>([]);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [aiTools, setAiTools] = useState<AiTool[]>([]);
  const [workspaces, setWorkspaces] = useState<DevWorkspace[]>([]);
  const [externalNodes, setExternalNodes] = useState<ExternalNode[]>([]);
  const [aiStatus, setAiStatus] = useState<AiStatusResponse | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);

  // Apply RTL/LTR and lang attribute dynamically
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  // Startup Firestore connectivity probe
  useEffect(() => {
    void testConnection();
  }, []);

  const refreshAllData = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) return;
    setDataLoading(true);
    try {
      const [
        projList,
        taskList,
        botList,
        memList,
        msgList,
        toolList,
        wsList,
        nodeList,
        statusRes,
      ] = await Promise.all([
        listOwnedDocs<Project>('projects', current.uid, 100),
        listOwnedDocs<Task>('tasks', current.uid, 200),
        listOwnedDocs<Bot>('bots', current.uid, 50),
        listOwnedDocs<MemoryItem>('memories', current.uid, 150),
        listOwnedDocs<ChatMessage>('chatMessages', current.uid, 100),
        listOwnedDocs<AiTool>('aiTools', current.uid, 50),
        listOwnedDocs<DevWorkspace>('devWorkspaces', current.uid, 50),
        listOwnedDocs<ExternalNode>('externalNodes', current.uid, 50),
        authFetch('/api/ai/status').then((r) => (r.ok ? (r.json() as Promise<AiStatusResponse>) : null)),
      ]);

      setProjects(projList);
      setTasks(taskList);
      setBots(botList);
      setMemories(memList);
      setMessages(msgList);
      setAiTools(toolList);
      setWorkspaces(wsList);
      setExternalNodes(nodeList);
      if (statusRes) setAiStatus(statusRes);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to load workspace data.');
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        // Start a private guest session automatically; no Google/Gmail prompt.
        try {
          await signInAnonymously(auth);
        } catch (err) {
          setGlobalError(err instanceof Error ? err.message : 'Could not start a guest session.');
          setAuthReady(true);
        }
        return;
      }

      setUser(firebaseUser);
      {
        try {
          const userProf = await ensureUserProfile(
            firebaseUser.uid,
            firebaseUser.email || '',
            firebaseUser.displayName || 'DJALIL Operator',
            'ar',
          );
          setProfile(userProf);
          setLangState(userProf.preferredLang || 'ar');
          if (!userProf.botsInitialized) {
            await seedCoreBotsOnce(firebaseUser.uid, userProf.preferredLang || 'ar');
          }
          await refreshAllData();
        } catch (err) {
          setGlobalError(err instanceof Error ? err.message : 'Initialization error.');
        }
      }
      setAuthReady(true);
    });
    return unsub;
  }, [refreshAllData]);

  const setLang = async (nextLang: Language) => {
    setLangState(nextLang);
    if (user && profile) {
      setProfile({ ...profile, preferredLang: nextLang });
      await updateUserProfile(user.uid, { preferredLang: nextLang });
    }
  };

  const updatePreferences = async (
    updates: Partial<
      Pick<UserProfile, 'glowEnabled' | 'particlesEnabled' | 'autoSaveMemories' | 'requireApproval' | 'displayName'>
    >,
  ) => {
    if (!user || !profile) return;
    setProfile({ ...profile, ...updates });
    await updateUserProfile(user.uid, updates);
  };

  const handleSignIn = async () => {
    setGlobalError(null);
    await signInWithGoogle();
  };

  const handleSignOut = async () => {
    await logOut();
  };

  const restoreDefaultBots = async () => {
    if (!user) return;
    await seedCoreBotsOnce(user.uid, lang);
    await refreshAllData();
  };

  return (
    <PlatformContext.Provider
      value={{
        user,
        authReady,
        profile,
        lang,
        activePage,
        setActivePage,
        setLang,
        updatePreferences,
        projects,
        tasks,
        bots,
        memories,
        messages,
        aiTools,
        workspaces,
        externalNodes,
        aiStatus,
        dataLoading,
        refreshAllData,
        handleSignIn,
        handleSignOut,
        restoreDefaultBots,
        globalError,
        setGlobalError,
      }}
    >
      {children}
    </PlatformContext.Provider>
  );
}

export function usePlatform(): PlatformContextValue {
  const ctx = useContext(PlatformContext);
  if (!ctx) throw new Error('usePlatform must be used within PlatformProvider');
  return ctx;
}
