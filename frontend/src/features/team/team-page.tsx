import { t } from '@/lib/i18n';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Link2, Plus, ShieldCheck, Trash2, UserMinus } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/empty-state';
import { Stagger } from '@/components/motion';
import { PageHeader } from '@/components/page-header';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Input, Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/context/auth';
import { useCurrentWorkspace, useWorkspace } from '@/context/workspace';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { assignableRoles, canEditMember, canManageMembers, ROLE_LABEL } from '@/lib/roles';
import type { CreatedInvite, Invite, Member, WorkspaceRole } from '@/lib/types';
import { cn } from '@/lib/utils';

const ROLE_BADGE: Record<WorkspaceRole, string> = {
  OWNER: 'bg-primary-soft text-primary-strong',
  ADMIN: 'bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300',
  MEMBER: 'bg-muted text-muted-foreground',
};

export function TeamPage() {
  const workspace = useCurrentWorkspace();
  const canManage = canManageMembers(workspace.role);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('Team')}
        description={t('Members, roles and invites for {name}.', { name: workspace.name })}
      />
      <Stagger className="grid items-start gap-6 xl:grid-cols-[1fr_380px]">
        <MembersCard />
        {canManage ? (
          <InvitesCard />
        ) : (
          <Card>
            <EmptyState
              icon={ShieldCheck}
              title={t('Owners and Admins manage invites')}
              description={t('Ask an Owner or Admin to create an invite link when you want to add someone.')}
            />
          </Card>
        )}
      </Stagger>
    </div>
  );
}

function MembersCard() {
  const workspace = useCurrentWorkspace();
  const { user } = useAuth();
  const { refresh } = useWorkspace();
  const queryClient = useQueryClient();
  const key = ['members', workspace.id];
  const [removing, setRemoving] = useState<Member | null>(null);

  const members = useQuery({ queryKey: key, queryFn: () => api.get<Member[]>(`/workspaces/${workspace.id}/members`) });

  const changeRole = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: WorkspaceRole }) =>
      api.patch<Member>(`/workspaces/${workspace.id}/members/${userId}`, { role }),
    onSuccess: async (m) => {
      toast.success(t('{name} is now {role}', { name: m.user.name, role: t(ROLE_LABEL[m.role]) }));
      await queryClient.invalidateQueries({ queryKey: key });
      if (m.user.id === user?.id) await refresh(); // peran sendiri berubah → hak akses di UI ikut berubah
    },
    onError: (e) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: (m: Member) => api.delete(`/workspaces/${workspace.id}/members/${m.user.id}`),
    onSuccess: async (_d, m) => {
      toast.success(t('{name} was removed from the workspace', { name: m.user.name }));
      setRemoving(null);
      await queryClient.invalidateQueries({ queryKey: key });
      await refresh();
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('Members')}</CardTitle>
        {members.data && (
          <span className="text-sm text-muted-foreground">
            {members.data.length === 1 ? t('1 person') : t('{n} people', { n: members.data.length })}
          </span>
        )}
      </CardHeader>
      <CardContent className="pt-3">
        {members.isPending ? (
          <div className="flex flex-col gap-3" aria-busy="true" aria-label={t('Loading members')}>
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-3 py-1.5">
                <Skeleton className="size-10 rounded-full" />
                <div className="flex flex-1 flex-col gap-2">
                  <Skeleton className="h-3.5 w-40" />
                  <Skeleton className="h-3 w-56" />
                </div>
              </div>
            ))}
          </div>
        ) : members.isError ? (
          <p role="alert" className="text-sm text-danger">
            {members.error.message}
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-border" aria-label={t('Members')}>
            {members.data.map((m) => {
              const isMe = m.user.id === user?.id;
              const editable = canEditMember(workspace.role, m.role);
              return (
                <li key={m.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <Avatar name={m.user.name} className="size-10 text-xs" />
                  <div className="min-w-0 flex-1 basis-[calc(100%-52px)] sm:basis-0">
                    <p className="truncate text-sm font-semibold">
                      {m.user.name} {isMe && <span className="font-normal text-muted-foreground">{t('(you)')}</span>}
                    </p>
                    <p className="truncate text-[13px] text-muted-foreground">
                      {m.user.email} · {t('joined {date}', { date: formatDate(m.joinedAt) })}
                    </p>
                  </div>
                  <div className="ml-[52px] flex items-center gap-1.5 sm:ml-0">
                    {editable ? (
                      <Select
                        aria-label={t('Role for {name}', { name: m.user.name })}
                        value={m.role}
                        disabled={changeRole.isPending}
                        onChange={(e) =>
                          changeRole.mutate({ userId: m.user.id, role: e.target.value as WorkspaceRole })
                        }
                        className="w-[118px]"
                      >
                        {Array.from(new Set([...assignableRoles(workspace.role), m.role])).map((r) => (
                          <option key={r} value={r}>
                            {t(ROLE_LABEL[r])}
                          </option>
                        ))}
                      </Select>
                    ) : (
                      <Badge className={ROLE_BADGE[m.role]}>{t(ROLE_LABEL[m.role])}</Badge>
                    )}
                    {editable && !isMe && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={t('Remove {name}', { name: m.user.name })}
                        onClick={() => setRemoving(m)}
                        className="text-muted-foreground hover:text-danger"
                      >
                        <UserMinus />
                      </Button>
                    )}
                    {editable && isMe && <span className="size-8" aria-hidden="true" />}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>

      <Dialog open={!!removing} onOpenChange={(open) => !open && setRemoving(null)}>
        {removing && (
          <DialogContent
            title={t('Remove {name}?', { name: removing.user.name })}
            description={t('They lose access right away. Documents they uploaded stay in the workspace.')}
          >
            <div className="flex justify-end gap-2">
              <DialogClose asChild>
                <Button variant="outline">{t('Cancel')}</Button>
              </DialogClose>
              <Button
                className="bg-danger text-white shadow-none hover:bg-danger/90"
                loading={remove.isPending}
                onClick={() => remove.mutate(removing)}
              >
                {t('Remove')}
              </Button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </Card>
  );
}

function inviteUrl(token: string) {
  return `${window.location.origin}/join/${token}`;
}

function InvitesCard() {
  const workspace = useCurrentWorkspace();
  const queryClient = useQueryClient();
  const key = ['invites', workspace.id];
  const [created, setCreated] = useState<CreatedInvite | null>(null);
  const [copied, setCopied] = useState(false);

  const invites = useQuery({ queryKey: key, queryFn: () => api.get<Invite[]>(`/workspaces/${workspace.id}/invites`) });

  const create = useMutation({
    mutationFn: () => api.post<CreatedInvite>(`/workspaces/${workspace.id}/invites`),
    onSuccess: async (invite) => {
      setCreated(invite);
      setCopied(false);
      await queryClient.invalidateQueries({ queryKey: key });
    },
    onError: (e) => toast.error(e.message),
  });

  const revoke = useMutation({
    mutationFn: (id: string) => api.delete(`/workspaces/${workspace.id}/invites/${id}`),
    onSuccess: async (_d, id) => {
      if (created?.id === id) setCreated(null);
      toast.success(t('Invite link revoked'));
      await queryClient.invalidateQueries({ queryKey: key });
    },
    onError: (e) => toast.error(e.message),
  });

  const copy = async () => {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(inviteUrl(created.token));
      setCopied(true);
      toast.success(t('Link copied'));
    } catch {
      toast.error(t('Could not copy. Select the link and copy it yourself'));
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('Invite links')}</CardTitle>
        <Button size="sm" onClick={() => create.mutate()} loading={create.isPending}>
          <Plus /> {t('Create link')}
        </Button>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 pt-3">
        <p className="text-[13px] text-muted-foreground">
          {t('Anyone with the link can join as a Member. Links last 7 days and can be revoked at any time.')}
        </p>

        {created && (
          <div className="rounded-xl border border-primary/30 bg-primary-soft/60 p-3">
            <label htmlFor="new-invite-link" className="text-[13px] font-semibold">
              {t('New link')}
            </label>
            <div className="mt-2 flex gap-2">
              <Input
                id="new-invite-link"
                readOnly
                value={inviteUrl(created.token)}
                onFocus={(e) => e.currentTarget.select()}
                className="h-9 font-mono text-xs"
              />
              <Button size="sm" className="h-9" onClick={() => void copy()} aria-label={t('Copy link')}>
                {copied ? <Check /> : <Copy />} {copied ? t('Copied') : t('Copy')}
              </Button>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {t('Save it now. For security, the link is shown only once.')}
            </p>
          </div>
        )}

        {invites.isPending ? (
          <Skeleton className="h-16 w-full" />
        ) : invites.isError ? (
          <p role="alert" className="text-sm text-danger">
            {invites.error.message}
          </p>
        ) : invites.data.length === 0 ? (
          <div className="flex items-center gap-3 rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
            <Link2 className="size-5 shrink-0" /> {t('No active links.')}
          </div>
        ) : (
          <ul className="flex flex-col gap-2" aria-label={t('Active links')}>
            {invites.data.map((inv) => (
              <li
                key={inv.id}
                className={cn(
                  'flex items-center gap-3 rounded-xl border border-border p-3',
                  created?.id === inv.id && 'border-primary/40',
                )}
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                  <Link2 className="size-4" />
                </span>
                <div className="min-w-0 flex-1 text-[13px]">
                  <p className="font-semibold">{t('Valid until {date}', { date: formatDate(inv.expiresAt) })}</p>
                  <p className="truncate text-muted-foreground">
                    {t('Created by {name}', { name: inv.invitedBy?.name ?? t('a former member') })} ·{' '}
                    {inv.useCount === 1 ? t('used once') : t('used {n} times', { n: inv.useCount })}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t('Revoke link')}
                  onClick={() => revoke.mutate(inv.id)}
                  disabled={revoke.isPending}
                  className="text-muted-foreground hover:text-danger"
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
