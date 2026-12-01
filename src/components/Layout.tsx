import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  BookOpenText,
  CalendarRange,
  ClipboardList,
  LayoutDashboard,
  Library,
  Lock,
  LogOut,
  Menu,
  Moon,
  Settings as SettingsIcon,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { Lantern } from './Lantern';
import { Avatar } from './ui';
import type { Role } from '../types/models';

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  end?: boolean;
}

function navFor(role: Role): NavItem[] {
  const repository: NavItem = { to: '/theses', label: 'Repository', icon: <Library size={17} /> };
  const settings: NavItem = { to: '/settings', label: 'Settings', icon: <SettingsIcon size={17} /> };
  const assignments: NavItem = {
    to: '/assignments',
    label: 'Assignments',
    icon: <ClipboardList size={17} />,
  };
  if (role === 'student') {
    return [
      { to: '/dashboard', label: 'Dashboard', icon: <LayoutDashboard size={17} /> },
      { to: '/journal', label: 'Journal', icon: <BookOpenText size={17} />, end: true },
      { to: '/journal/week', label: 'Weekly summary', icon: <CalendarRange size={17} /> },
      repository,
      assignments,
      settings,
    ];
  }
  if (role === 'faculty') {
    return [
      { to: '/dashboard', label: 'Dashboard', icon: <LayoutDashboard size={17} /> },
      repository,
      { to: '/review', label: 'Review queue', icon: <ShieldCheck size={17} /> },
      assignments,
      settings,
    ];
  }
  return [
    { to: '/dashboard', label: 'Dashboard', icon: <LayoutDashboard size={17} /> },
    repository,
    { to: '/review', label: 'Review queue', icon: <ShieldCheck size={17} /> },
    assignments,
    { to: '/admin', label: 'Admin panel', icon: <ShieldCheck size={17} /> },
    settings,
  ];
}

function roleLabel(role: Role): string {
  if (role === 'faculty') return 'Faculty / Adviser';
  if (role === 'admin') return 'Department Admin';
  return 'Student';
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user, settings, updateSettings, signOut, streak } = useApp();
  if (!user) return null;
  const items = navFor(user.role);
  const nextTheme = settings.theme === 'dark' ? 'light' : 'dark';

  return (
    <div className="flex h-full flex-col gap-6 overflow-y-auto p-5 scroll-thin">
      <NavLink
        to="/dashboard"
        onClick={onNavigate}
        className="flex items-center gap-3"
        aria-label="LANTERN dashboard"
      >
        <Lantern streak={streak} size={40} reduceGlow={settings.reduceGlow} />
        <span className="flex flex-col">
          <span className="font-display text-lg tracking-[0.2em]">LANTERN</span>
          <span className="text-[10px] uppercase tracking-[0.14em] muted">MSU-IIT Philosophy</span>
        </span>
      </NavLink>

      <nav aria-label="Primary" className="flex flex-col gap-1">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}
          >
            {item.icon}
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="mt-auto space-y-3">
        <button
          type="button"
          onClick={() => void updateSettings({ theme: nextTheme })}
          className="btn btn-outline w-full justify-start"
          aria-label={`Switch to ${nextTheme} mode`}
        >
          {settings.theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          {settings.theme === 'dark' ? 'Light mode' : 'Dark mode'}
        </button>
        <NavLink
          to="/account"
          onClick={onNavigate}
          className="card-quiet flex items-center gap-3 p-3"
          aria-label="Account and security settings"
        >
          <Avatar name={user.name} size={36} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{user.name}</p>
            <p className="truncate text-[11px] muted">{roleLabel(user.role)}</p>
          </div>
          <Lock size={14} className="muted" aria-hidden="true" />
        </NavLink>
        <button type="button" onClick={() => void signOut()} className="btn btn-quiet w-full justify-start">
          <LogOut size={16} />
          Sign out
        </button>
        <p className="px-1 text-[10px] leading-relaxed muted">
          Your journal stays in this browser. Account and community posts use the department server.
        </p>
      </div>
    </div>
  );
}

export function Layout() {
  const { settings, updateSettings, user, streak } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const nextTheme = settings.theme === 'dark' ? 'light' : 'dark';

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  return (
    <div className="min-h-screen">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <div className="relative z-10 lg:grid lg:min-h-screen lg:grid-cols-[268px_1fr]">
        <aside className="glass-bar hidden border-r lg:sticky lg:top-0 lg:block lg:h-screen">
          <SidebarContent />
        </aside>

        <div className="flex min-h-screen flex-col">
          <header className="glass-bar sticky top-0 z-30 flex items-center justify-between gap-3 border-b px-4 py-3 lg:hidden">
            <button
              type="button"
              className="btn btn-quiet btn-sm"
              aria-label="Open navigation menu"
              aria-expanded={menuOpen}
              aria-controls="mobile-nav"
              onClick={() => setMenuOpen(true)}
            >
              <Menu size={20} />
            </button>
            <span className="flex items-center gap-2">
              <Lantern streak={streak} size={22} reduceGlow={settings.reduceGlow} />
              <span className="font-display text-sm tracking-[0.22em]">LANTERN</span>
            </span>
            <button
              type="button"
              className="btn btn-quiet btn-sm"
              onClick={() => void updateSettings({ theme: nextTheme })}
              aria-label={`Switch to ${nextTheme} mode`}
            >
              {settings.theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
            </button>
          </header>

          <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 px-4 pb-20 pt-6 sm:px-6 lg:px-10 lg:pt-10">
            <div key={location.pathname} className="page-enter">
              <Outlet />
            </div>
          </main>

          <footer
            className="border-t px-4 py-5 text-center text-[11px] leading-relaxed muted sm:px-6 lg:px-10"
            style={{ borderColor: 'var(--border)' }}
          >
            LANTERN · Philosophy Department, MSU-IIT · Private journal, departmental repository
            {user ? ` · signed in as ${user.name}` : ''}
          </footer>
        </div>
      </div>

      {menuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
            id="mobile-nav"
            className="glass-panel absolute inset-y-0 left-0 w-[86%] max-w-xs border-r"
          >
            <button
              type="button"
              className="absolute right-3 top-3 z-10 rounded-lg p-2 muted hover:opacity-80"
              onClick={() => setMenuOpen(false)}
              aria-label="Close navigation menu"
            >
              <X size={20} />
            </button>
            <SidebarContent onNavigate={() => setMenuOpen(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
