'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Bell, CheckCheck, ChevronDown, FileText, LogOut, Menu, Search, Truck, Car, Cog, X } from 'lucide-react';
import type { NotificationType } from '@vtp/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cx, initials, relative } from '@/lib/format';
import { useApi } from '@/lib/hooks';
import { NAVIGATION, isActive } from '@/lib/navigation';

export function BrandMark({ inverted = false }: { inverted?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden>
        <rect width="32" height="32" rx="8" fill={inverted ? '#ffffff' : '#14213d'} />
        <path d="M8 22 L16 8 L24 22" fill="none" stroke="#5b8def" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="16" cy="19" r="2.5" fill={inverted ? '#14213d' : '#ffffff'} />
      </svg>
      <div className="leading-tight">
        <div className={cx('text-[15px] font-semibold tracking-tight', inverted ? 'text-white' : 'text-slate-900')}>VTP</div>
        <div className={cx('text-[10.5px] font-medium tracking-[0.14em] uppercase', inverted ? 'text-brand-200' : 'text-slate-400')}>Vehicle Transport Platform</div>
      </div>
    </div>
  );
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { user } = useAuth();
  if (!user) return null;
  const sections = NAVIGATION[user.role.name];
  return (
    <nav className="flex h-full flex-col" aria-label="Main navigation">
      <div className="flex h-16 items-center px-5">
        <Link href={user.home} onClick={onNavigate}>
          <BrandMark />
        </Link>
      </div>
      <div className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
        {sections.map((section) => (
          <div key={section.title}>
            <p className="mb-1.5 px-2.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">{section.title}</p>
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const active = isActive(pathname, item);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? 'page' : undefined}
                      className={cx(
                        'group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors',
                        active ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                      )}
                    >
                      <Icon className={cx('size-[18px]', active ? 'text-brand-600' : 'text-slate-400 group-hover:text-slate-500')} aria-hidden />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-slate-200 p-4">
        <div className="rounded-lg bg-slate-50 px-3 py-2.5 text-[12px] text-slate-500">
          <p className="font-medium text-slate-700">{user.warehouse ? user.warehouse.name : 'All terminals'}</p>
          <p>{user.role.label}</p>
        </div>
      </div>
    </nav>
  );
}

interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

const NOTIFICATION_ICONS: Record<NotificationType, typeof Car> = { VEHICLE_STATUS: Car, DISPATCH: Truck, INVOICE: FileText, SYSTEM: Cog };

function Notifications() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { data, reload } = useApi<{ items: NotificationItem[]; unread: number }>('/notifications?limit=25', { refreshMs: 15_000 });

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const openItem = async (n: NotificationItem) => {
    setOpen(false);
    if (!n.readAt) await api(`/notifications/${n.id}/read`, { method: 'POST' }).catch(() => undefined);
    void reload();
    if (n.link) router.push(n.link);
  };
  const markAll = async () => {
    await api('/notifications/read-all', { method: 'POST' }).catch(() => undefined);
    void reload();
  };
  const unread = data?.unread ?? 0;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
      >
        <Bell className="size-[18px]" />
        {unread > 0 && (
          <span className="absolute top-1 right-1 grid h-4 min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white tabular">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="animate-slide-up absolute right-0 z-40 mt-2 w-[380px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl bg-white shadow-pop ring-1 ring-slate-200">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-slate-900">Notifications</p>
              <p className="text-xs text-slate-500">Delivered by the background worker</p>
            </div>
            {unread > 0 && (
              <button type="button" onClick={markAll} className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700">
                <CheckCheck className="size-3.5" /> Mark all read
              </button>
            )}
          </div>
          <ul className="max-h-[420px] divide-y divide-slate-100 overflow-y-auto">
            {!data?.items.length && <li className="px-4 py-10 text-center text-sm text-slate-500">You’re all caught up.</li>}
            {data?.items.map((n) => {
              const Icon = NOTIFICATION_ICONS[n.type];
              return (
                <li key={n.id}>
                  <button type="button" onClick={() => void openItem(n)} className={cx('flex w-full gap-3 px-4 py-3 text-left hover:bg-slate-50', !n.readAt && 'bg-brand-50/40')}>
                    <span className={cx('mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg', n.readAt ? 'bg-slate-100 text-slate-500' : 'bg-brand-100 text-brand-700')}>
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-2">
                        <span className={cx('text-[13px] text-slate-900', !n.readAt && 'font-semibold')}>{n.title}</span>
                        <span className="shrink-0 text-[11px] text-slate-400">{relative(n.createdAt)}</span>
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-[12.5px] text-slate-500">{n.body}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

function ProfileMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);
  if (!user) return null;
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex items-center gap-2.5 rounded-lg py-1 pr-2 pl-1 hover:bg-slate-100" aria-expanded={open}>
        <span className="grid size-8 place-items-center rounded-full bg-brand-900 text-xs font-semibold text-white">{initials(user.firstName, user.lastName)}</span>
        <span className="hidden text-left leading-tight sm:block">
          <span className="block text-[13px] font-semibold text-slate-900">
            {user.firstName} {user.lastName}
          </span>
          <span className="block text-[11.5px] text-slate-500">{user.role.label}</span>
        </span>
        <ChevronDown className="hidden size-4 text-slate-400 sm:block" />
      </button>
      {open && (
        <div className="animate-slide-up absolute right-0 z-40 mt-2 w-64 rounded-xl bg-white p-1.5 shadow-pop ring-1 ring-slate-200">
          <div className="px-3 py-2.5">
            <p className="text-sm font-semibold text-slate-900">
              {user.firstName} {user.lastName}
            </p>
            <p className="truncate text-xs text-slate-500">{user.email}</p>
            {user.title && <p className="mt-1 text-xs text-slate-500">{user.title}</p>}
          </div>
          <div className="my-1 h-px bg-slate-100" />
          <button type="button" onClick={logout} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-100">
            <LogOut className="size-4 text-slate-400" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

function GlobalSearch() {
  const router = useRouter();
  const { hasRole } = useAuth();
  const [q, setQ] = useState('');
  if (!hasRole('WAREHOUSE_MANAGER')) return <div className="flex-1" />;
  return (
    <form
      className="relative max-w-md flex-1"
      onSubmit={(e) => {
        e.preventDefault();
        if (q.trim()) router.push(`/warehouse/inventory?search=${encodeURIComponent(q.trim())}`);
      }}
    >
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search VIN, stock #, order or customer…"
        aria-label="Search vehicles"
        className="h-9 w-full rounded-lg border-0 bg-slate-100 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
      />
    </form>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => setMobileOpen(false), [pathname]);

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-slate-200 bg-white lg:block">
        <Sidebar />
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="animate-fade-in absolute inset-0 bg-slate-900/40" onClick={() => setMobileOpen(false)} aria-hidden />
          <aside className="animate-slide-up absolute inset-y-0 left-0 w-72 bg-white shadow-pop">
            <button type="button" onClick={() => setMobileOpen(false)} className="absolute top-4 right-3 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100" aria-label="Close menu">
              <X className="size-5" />
            </button>
            <Sidebar onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}
      <div className="lg:pl-64">
        <header className="no-print sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/85 px-4 backdrop-blur sm:px-6">
          <button type="button" onClick={() => setMobileOpen(true)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden" aria-label="Open menu">
            <Menu className="size-5" />
          </button>
          <GlobalSearch />
          <div className="ml-auto flex items-center gap-1.5">
            <Notifications />
            <div className="mx-1 h-6 w-px bg-slate-200" />
            <ProfileMenu />
          </div>
        </header>
        <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
