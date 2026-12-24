import { LanguageMenu } from '@/components/language-menu';
import { t } from '@/lib/i18n';
import { useNavigate, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { CalendarClock, LinkIcon, Users } from 'lucide-react';
import { toast } from 'sonner';
import { EASE } from '@/components/motion';
import { Button, ButtonLink } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/context/auth';
import { useWorkspace, workspacesKey } from '@/context/workspace';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { InvitePreview } from '@/lib/types';

/**
 * /join/:token — terbuka tanpa login agar penerima bisa melihat workspace tujuan.
 * Belum login → diarahkan masuk/daftar lalu kembali ke halaman ini.
 */
export function JoinPage() {
  const { token = '' } = useParams();
  const { user, loading: authLoading, logout } = useAuth();
  const { select } = useWorkspace();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const here = `/join/${token}`;

  const preview = useQuery({
    queryKey: ['invite', token, user?.id ?? 'anon'],
    queryFn: () => api.get<InvitePreview>(`/invites/${token}`),
    enabled: !authLoading,
    retry: false,
  });

  const accept = useMutation({
    mutationFn: () => api.post<{ workspaceId: string; joined: boolean }>(`/invites/${token}/accept`),
    onSuccess: async ({ workspaceId, joined }) => {
      await queryClient.invalidateQueries({ queryKey: workspacesKey });
      select(workspaceId);
      if (joined) toast.success(t('You joined {name}', { name: preview.data?.workspace.name ?? '' }));
      navigate('/', { replace: true });
    },
  });

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-background p-6">
      <LanguageMenu className="absolute right-4 top-4" />
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: EASE }}
        className="w-full max-w-md rounded-2xl border border-border/70 bg-card p-7 text-center shadow-card"
      >
        <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-primary-soft text-primary">
          <LinkIcon className="size-6" />
        </span>

        {preview.isPending ? (
          <div className="mt-5 flex flex-col items-center gap-3" aria-busy="true">
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="mt-3 h-11 w-full" />
          </div>
        ) : preview.isError ? (
          <>
            <h1 className="mt-5 text-xl font-extrabold tracking-tight">{t('This invite cannot be used')}</h1>
            <p role="alert" className="mt-2 text-sm text-muted-foreground">
              {preview.error.message}
            </p>
            <ButtonLink to={user ? '/' : '/login'} className="mt-6 w-full">
              {user ? t('Go to dashboard') : t('Go to sign in')}
            </ButtonLink>
          </>
        ) : (
          <>
            <p className="mt-5 text-sm text-muted-foreground">
              {preview.data.invitedBy
                ? t('{name} invited you to', { name: preview.data.invitedBy })
                : t('You are invited to')}
            </p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight">{preview.data.workspace.name}</h1>
            <div className="mt-3 flex items-center justify-center gap-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Users className="size-3.5" />{' '}
                {preview.data.workspace.memberCount === 1
                  ? t('1 member')
                  : t('{n} members', { n: preview.data.workspace.memberCount })}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CalendarClock className="size-3.5" />{' '}
                {t('Valid until {date}', { date: formatDate(preview.data.expiresAt) })}
              </span>
            </div>

            {accept.isError && (
              <p role="alert" className="mt-4 rounded-xl bg-danger-soft px-3 py-2.5 text-sm text-danger">
                {accept.error.message}
              </p>
            )}

            {!user ? (
              <div className="mt-6 flex flex-col gap-2">
                <ButtonLink to="/login" state={{ from: here }} className="h-11">
                  {t('Sign in to join')}
                </ButtonLink>
                <ButtonLink to="/register" state={{ from: here }} variant="outline" className="h-11">
                  {t('Create an account')}
                </ButtonLink>
              </div>
            ) : preview.data.alreadyMember ? (
              <>
                <p className="mt-5 text-sm text-muted-foreground">{t('You are already a member of this workspace.')}</p>
                <Button className="mt-4 h-11 w-full" onClick={() => accept.mutate()} loading={accept.isPending}>
                  {t('Open workspace')}
                </Button>
              </>
            ) : (
              <>
                <Button className="mt-6 h-11 w-full" onClick={() => accept.mutate()} loading={accept.isPending}>
                  {t('Join as {name}', { name: user.name.split(' ')[0] })}
                </Button>
                <p className="mt-3 text-xs text-muted-foreground">
                  {t('Not {email}?', { email: user.email })}{' '}
                  <button
                    type="button"
                    className="font-semibold text-primary hover:underline"
                    onClick={() => void logout().then(() => navigate('/login', { state: { from: here } }))}
                  >
                    {t('Switch account')}
                  </button>
                </p>
              </>
            )}
          </>
        )}
      </motion.div>
    </div>
  );
}
