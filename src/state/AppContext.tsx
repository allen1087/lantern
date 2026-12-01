import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFAULT_SETTINGS, SETTINGS_KEY, saveSettings } from '../lib/db';
import type { AppSettings, Entry, SettingRow, User } from '../types/models';
import { computeStreak, isoDate } from '../lib/utils';
import { verifyPin } from '../lib/pin';
import { type PendingProfile, type ServerUser, sessionApi } from '../lib/api';

interface AppContextValue {
  users: User[];
  user: User | null;
  serverUser: ServerUser | null;
  pendingProfile: PendingProfile | null;
  settings: AppSettings;
  ready: boolean;
  refresh: () => Promise<ServerUser | null>;
  signOut: () => Promise<void>;
  signOutAll: () => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  journalUnlocked: boolean;
  unlockJournal: (pin: string) => Promise<boolean>;
  lockJournal: () => void;
  streak: number;
  todayEntry: Entry | undefined;
}

const AppContext = createContext<AppContextValue | null>(null);

function toLocalUser(server: ServerUser): User {
  return {
    id: server.id,
    name: server.name,
    email: server.email,
    role: server.role,
    program: server.program ?? undefined,
    department: server.department || 'Philosophy',
    adviserId: server.adviserId ?? undefined,
    active: server.status === 'active',
    createdAt: server.createdAt,
    bio: server.bio,
    status: server.status,
    requestedRole: server.requestedRole ?? undefined,
    emailVerified: server.emailVerified,
    mustChangePassword: server.mustChangePassword,
    yearLevel: server.yearLevel ?? undefined,
  };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [serverUser, setServerUser] = useState<ServerUser | null>(null);
  const [pendingProfile, setPendingProfile] = useState<PendingProfile | null>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [unlocked, setUnlocked] = useState(false);

  const usersResult = useLiveQuery(() => db.users.toArray(), [], null as User[] | null);
  const settingsResult = useLiveQuery(
    () => db.settings.get(SETTINGS_KEY),
    [],
    null as SettingRow | null,
  );

  const users = usersResult ?? [];
  const settings: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...((settingsResult?.value as Partial<AppSettings> | undefined) ?? {}),
  };
  const ready = sessionLoaded && usersResult !== null && settingsResult !== null;
  const user = useMemo(() => (serverUser ? toLocalUser(serverUser) : null), [serverUser]);

  const refresh = useCallback(async () => {
    try {
      const session = await sessionApi.get();
      setServerUser(session.user);
      setPendingProfile(session.pendingProfile ?? null);
      return session.user;
    } catch {
      setServerUser(null);
      setPendingProfile(null);
      return null;
    } finally {
      setSessionLoaded(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const onUnauthorized = () => {
      setServerUser(null);
      setPendingProfile(null);
    };
    window.addEventListener('lantern:unauthorized', onUnauthorized);
    return () => window.removeEventListener('lantern:unauthorized', onUnauthorized);
  }, []);

  useEffect(() => {
    if (!serverUser) return;
    const local = toLocalUser(serverUser);
    void db.users
      .get(local.id)
      .then((existing) =>
        db.users.put({
          ...existing,
          ...local,
          active: local.status === 'active',
        }),
      )
      .catch(() => undefined);
  }, [serverUser]);

  const dateRows = useLiveQuery(
    async () => {
      if (!user) return [] as string[];
      const rows = await db.entries.where('studentId').equals(user.id).toArray();
      return rows.map((row) => row.date);
    },
    [user?.id],
    [] as string[],
  );

  const todayEntry = useLiveQuery(
    async () => {
      if (!user) return undefined;
      return db.entries.where('[studentId+date]').equals([user.id, isoDate()]).first();
    },
    [user?.id],
    undefined as Entry | undefined,
  );

  const streak = useMemo(() => computeStreak(dateRows ?? []), [dateRows]);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'light') {
      root.classList.add('theme-light');
      root.classList.remove('theme-dark');
    } else {
      root.classList.add('theme-dark');
      root.classList.remove('theme-light');
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', settings.theme === 'light' ? '#F7F5F0' : '#0B1B3A');
  }, [settings.theme]);

  useEffect(() => {
    setUnlocked(false);
  }, [user?.id]);

  const signOut = useCallback(async () => {
    try {
      await sessionApi.logout();
    } catch {
      /* the local session is cleared even if the network is unavailable */
    }
    setServerUser(null);
    setPendingProfile(null);
    setUnlocked(false);
  }, []);

  const signOutAll = useCallback(async () => {
    await sessionApi.logoutAll();
    setServerUser(null);
    setPendingProfile(null);
    setUnlocked(false);
  }, []);

  const updateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    await saveSettings(patch);
  }, []);

  const unlockJournal = useCallback(
    async (pin: string) => {
      const ok = await verifyPin(pin, settings.pinHash);
      if (ok) setUnlocked(true);
      return ok;
    },
    [settings.pinHash],
  );

  const lockJournal = useCallback(() => setUnlocked(false), []);

  const value: AppContextValue = {
    users,
    user,
    serverUser,
    pendingProfile,
    settings,
    ready,
    refresh,
    signOut,
    signOutAll,
    updateSettings,
    journalUnlocked: !settings.pinHash || unlocked,
    unlockJournal,
    lockJournal,
    streak,
    todayEntry,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside AppProvider');
  return context;
}
