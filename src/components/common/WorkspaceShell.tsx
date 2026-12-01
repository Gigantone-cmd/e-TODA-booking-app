import type { ReactNode } from 'react';
import { Bell, LogOut, Menu, RefreshCw, X } from 'lucide-react';
import { useState } from 'react';
import type { PublicUser } from '../../types/etoda';
import { formatRoleLabel } from './StatusText';

export interface NavItem {
  id: string;
  label: string;
  icon: ReactNode;
  badgeCount?: number;
}

interface WorkspaceShellProps {
  user: PublicUser;
  portalTitle: string;
  navItems: NavItem[];
  activeNav: string;
  onSelectNav: (id: string) => void;
  unreadNotifications: number;
  onOpenNotifications: () => void;
  onRefresh: () => Promise<void>;
  refreshing: boolean;
  onLogout: () => Promise<void>;
  children: ReactNode;
}

export function WorkspaceShell({
  user,
  portalTitle,
  navItems,
  activeNav,
  onSelectNav,
  unreadNotifications,
  onOpenNotifications,
  onRefresh,
  refreshing,
  onLogout,
  children,
}: WorkspaceShellProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const activeItemLabel =
    navItems.find((item) => item.id === activeNav)?.label || portalTitle;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-zinc-200">
      <div className="px-6 py-5 border-b border-zinc-200 flex items-center gap-3">
        <img
          src="/assets/aistudio/ssu-logo_770acbe2.webp"
          alt="Sorsogon State University seal"
          className="w-9 h-9 object-contain shrink-0"
        />
        <div className="min-w-0">
          <div className="text-lg font-bold tracking-tight text-zinc-900 whitespace-nowrap">
            e-TODA Bulan
          </div>
          <div className="text-xs text-zinc-500 mt-0.5 truncate">
            SorSU Bulan Campus Dispatch
          </div>
        </div>
      </div>

      <nav
        className="flex-1 px-3 py-4 space-y-1 overflow-y-auto"
        aria-label="Workspace navigation"
      >
        {navItems.map((item) => {
          const isActive = item.id === activeNav;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectNav(item.id);
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors text-left ${
                isActive
                  ? 'bg-ssu-maroon-700 text-white'
                  : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className="shrink-0">{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                <span
                  className={`text-xs font-mono tabular-nums shrink-0 ${
                    isActive ? 'text-ssu-gold-300 font-semibold' : 'text-zinc-500'
                  }`}
                >
                  {item.badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-zinc-200">
        <button
          type="button"
          onClick={() => {
            onSelectNav('profile');
            setMobileNavOpen(false);
          }}
          className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors flex items-center gap-2.5 ${
            activeNav === 'profile'
              ? 'bg-ssu-maroon-50 ring-1 ring-ssu-maroon-200'
              : 'hover:bg-zinc-100'
          }`}
        >
          <div className="w-9 h-9 rounded-full bg-ssu-maroon-50 border border-ssu-maroon-200 flex items-center justify-center text-xs font-bold text-ssu-maroon-700 overflow-hidden shrink-0">
            {user.profilePictureUrl ? (
              <img
                src={user.profilePictureUrl}
                alt={user.fullName}
                className="w-full h-full object-cover"
              />
            ) : (
              <span>
                {user.fullName
                  .split(' ')
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((p) => p[0]?.toUpperCase() || '')
                  .join('') || 'U'}
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-zinc-900 truncate">
              {user.fullName}
            </div>
            <div className="text-xs text-zinc-500 truncate mt-0.5">
              {formatRoleLabel(user.role)}
            </div>
            <div className="text-xs text-zinc-400 truncate mt-0.5">
              {user.email}
            </div>
          </div>
        </button>
        <button
          type="button"
          onClick={onLogout}
          className="mt-3 w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-zinc-50 text-zinc-900 overflow-x-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-zinc-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative w-64 max-w-[80vw] h-full z-10">
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="absolute top-4 right-3 p-1.5 text-zinc-500 hover:text-zinc-900"
              aria-label="Close navigation menu"
            >
              <X className="w-4 h-4" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Workspace Top Header */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-zinc-200 px-3.5 sm:px-6 lg:px-8 py-3 sm:py-3.5 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-1 text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 rounded-lg shrink-0"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-zinc-500 whitespace-nowrap hidden md:inline">
                {portalTitle}
              </span>
              <span className="text-zinc-300 hidden md:inline" aria-hidden="true">
                /
              </span>
              <h1 className="text-sm sm:text-base font-semibold text-zinc-900 truncate">
                {activeItemLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              aria-label="Refresh workspace data"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-200 hover:bg-zinc-50 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label={`Open notifications (${unreadNotifications} unread)`}
              className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-200 hover:bg-zinc-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Bell className="w-3.5 h-3.5 text-zinc-600" aria-hidden="true" />
              <span className="hidden sm:inline">Notifications</span>
              {unreadNotifications > 0 && (
                <span className="font-mono tabular-nums text-ssu-maroon-700 font-semibold">
                  {unreadNotifications}
                </span>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 p-3.5 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
