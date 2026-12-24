import { LanguageMenu } from '@/components/language-menu';
import { t } from '@/lib/i18n';
import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronsUpDown, LogOut, Menu, Moon, Plus, Settings, Sun, X } from 'lucide-react';
import { useAuth } from '@/context/auth';
import { useTheme } from '@/context/theme';
import { useCurrentWorkspace, useWorkspace } from '@/context/workspace';
import { ROLE_LABEL } from '@/lib/roles';
import { NAV } from '@/lib/navigation';
import { isDemo } from '@/lib/demo';
import { cn } from '@/lib/utils';
import { PageTransition } from '@/components/motion';
import { NotificationBell } from '@/features/notifications/notification-bell';
import { UploadsProvider } from '@/features/uploads/uploads';
import { QuickSearch } from '@/features/search/quick-search';
import { Logo } from '@/components/logo';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

/**
 * Kerangka halaman: sidebar kiri + topbar + konten.
 * Di layar kecil sidebar menjadi panel geser yang dibuka dari tombol menu.
 */
export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <UploadsProvider>
      <div className="min-h-screen lg:pl-64">
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              className="fixed inset-0 z-30 bg-black/40 backdrop-blur-sm lg:hidden"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            />
          )}
        </AnimatePresence>
        <Sidebar open={mobileOpen} onClose={() => setMobileOpen(false)} />
        <Topbar onMenu={() => setMobileOpen(true)} />
        {isDemo && <DemoNotice />}
        <main className="mx-auto w-full max-w-[1320px] p-4 sm:p-6 lg:p-8">
          <PageTransition>
            <Outlet />
          </PageTransition>
        </main>
      </div>
    </UploadsProvider>
  );
}

/** Pengunjung perlu tahu ini sebelum mengetik pertanyaan. */
function DemoNotice() {
  return (
    <p className="border-b border-border/60 bg-primary-soft px-4 py-2.5 text-center text-[13px] sm:px-6">
      {t('Online demo with sample documents. Questions go to Google Gemini, so do not type private information.')}
    </p>
  );
}

function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <aside
      data-lenis-prevent
      className={cn(
        'fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-border bg-card transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] lg:translate-x-0',
        open ? 'translate-x-0' : '-translate-x-full',
      )}
      aria-label={t('Sidebar')}
    >
      <div className="flex h-[72px] items-center justify-between px-6">
        <Logo />
        <Button variant="ghost" size="icon-sm" className="lg:hidden" onClick={onClose} aria-label={t('Close menu')}>
          <X />
        </Button>
      </div>

      <div className="px-3 pb-5">
        <WorkspaceSwitcher onNavigate={onClose} />
      </div>
      <nav aria-label={t('Main')} className="flex flex-col gap-1 px-3">
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            onClick={onClose}
            className={({ isActive }) =>
              cn(
                'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ring',
                isActive ? 'text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )
            }
          >
            {({ isActive }) => (
              <>
                {/* layoutId: penanda menu aktif "meluncur" ke menu yang baru dipilih */}
                {isActive && (
                  <motion.span
                    layoutId="nav-active"
                    className="absolute inset-0 rounded-xl bg-primary-soft"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  />
                )}
                <Icon className="relative size-[18px] transition-transform duration-200 group-hover:scale-110" />
                <span className="relative">{t(label)}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}

function Topbar({ onMenu }: { onMenu: () => void }) {
  const { theme, toggle } = useTheme();
  const { user, logout } = useAuth();
  const workspace = useCurrentWorkspace();
  const navigate = useNavigate();
  const userName = user?.name ?? '';

  return (
    <header className="sticky top-0 z-20 flex h-[72px] items-center gap-2 border-b border-border/60 sm:gap-3 bg-background/80 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
      <Button variant="ghost" size="icon" className="lg:hidden" onClick={onMenu} aria-label={t('Open menu')}>
        <Menu />
      </Button>

      <QuickSearch />

      <div className="ml-auto flex shrink-0 items-center sm:gap-1">
        <NotificationBell />
        <LanguageMenu className="px-2.5 max-sm:[&_svg]:hidden" />
        <Button
          variant="ghost"
          size="icon"
          onClick={toggle}
          aria-label={theme === 'dark' ? t('Light mode') : t('Dark mode')}
        >
          {theme === 'dark' ? <Sun /> : <Moon />}
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="ml-1 flex items-center gap-2.5 rounded-xl border border-transparent p-1.5 pr-2.5 transition-colors duration-200 hover:border-border hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={t('Profile menu')}
            >
              <Avatar name={userName} className="size-9 bg-primary text-primary-foreground" />
              <span className="hidden whitespace-nowrap text-left text-sm leading-tight md:block">
                <span className="block font-semibold">{userName}</span>
                <span className="block text-xs text-muted-foreground">{t(ROLE_LABEL[workspace.role])}</span>
              </span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuLabel>
              <span className="block font-semibold">{userName}</span>
              <span className="block text-xs font-normal text-muted-foreground">{user?.email}</span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => navigate('/settings')}>
              <Settings /> {t('Settings')}
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                void logout().then(() => navigate('/login', { replace: true }));
              }}
            >
              <LogOut /> {t('Sign out')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

/** Pemilih workspace: menampilkan workspace aktif dan berpindah ke workspace lain. */
function WorkspaceSwitcher({ onNavigate }: { onNavigate: () => void }) {
  const { workspaces, select } = useWorkspace();
  const current = useCurrentWorkspace();
  const navigate = useNavigate();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex w-full items-center gap-3 rounded-xl border border-border bg-background p-2.5 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={t('Active workspace: {name}. Switch workspace', { name: current.name })}
        >
          <Avatar name={current.name} className="size-9 rounded-lg text-xs" />
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-sm font-semibold">{current.name}</span>
            <span className="block text-xs text-muted-foreground">
              {t(ROLE_LABEL[current.role])} ·{' '}
              {current.memberCount === 1 ? t('1 member') : t('{n} members', { n: current.memberCount })}
            </span>
          </span>
          <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-[232px]">
        <DropdownMenuLabel className="text-xs font-semibold text-muted-foreground">
          {t('Your workspaces')}
        </DropdownMenuLabel>
        {workspaces.map((w) => (
          <DropdownMenuItem
            key={w.id}
            onSelect={() => {
              select(w.id);
              onNavigate();
              navigate('/');
            }}
          >
            <Avatar name={w.name} className="size-6 rounded-md text-[10px]" />
            <span className="min-w-0 flex-1 truncate">{w.name}</span>
            {w.id === current.id && <Check className="text-primary" aria-label={t('active')} />}
          </DropdownMenuItem>
        ))}
        {!isDemo && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link to="/onboarding" onClick={onNavigate}>
                <Plus /> {t('Create a workspace')}
              </Link>
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
