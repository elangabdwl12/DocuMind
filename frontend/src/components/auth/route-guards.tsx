import { t } from '@/lib/i18n';
import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '@/context/auth';
import { useWorkspace } from '@/context/workspace';
import { Skeleton } from '@/components/ui/skeleton';

function FullPageLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center" aria-busy="true" aria-label={t('Loading')}>
      <div className="flex w-64 flex-col gap-3">
        <Skeleton className="h-10 w-10 rounded-xl" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    </div>
  );
}

/** Halaman yang wajib login. Belum login → /login, lalu kembali ke halaman semula. */
export function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageLoading />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <Outlet />;
}

/** Halaman yang butuh workspace aktif. Belum punya workspace → onboarding. */
export function RequireWorkspace() {
  const { current, loading } = useWorkspace();
  if (loading) return <FullPageLoading />;
  if (!current) return <Navigate to="/onboarding" replace />;
  return <Outlet />;
}

/** Halaman login/daftar: user yang sudah login diarahkan ke aplikasi. */
export function GuestOnly() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageLoading />;
  if (user) return <Navigate to={(location.state as { from?: string } | null)?.from ?? '/'} replace />;
  return <Outlet />;
}
