import { t } from '@/lib/i18n';
import { MAX_WORKSPACE_BYTES } from '@/lib/limits';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { FormError } from '@/components/auth/auth-layout';
import { PasswordInput } from '@/components/auth/password-input';
import { EASE, Stagger } from '@/components/motion';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/input';
import { useCurrentWorkspace, useWorkspace } from '@/context/workspace';
import { AiCard } from '@/features/ai/ai-card';
import { useDocuments } from '@/features/documents/queries';
import { newPasswordField } from '@/features/auth/schemas';
import { api } from '@/lib/api';
import { formatBytes } from '@/lib/format';
import { canManageMembers, ROLE_LABEL } from '@/lib/roles';

export function SettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('Settings')} description={t('Workspace details, AI connection, and account security.')} />
      <Stagger className="grid items-start gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-6">
          <WorkspaceCard />
          <AiCard />
        </div>
        <div className="flex flex-col gap-6">
          <StorageCard />
          <PasswordCard />
        </div>
      </Stagger>
    </div>
  );
}

const workspaceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Workspace name must be at least 2 characters')
    .max(60, 'Workspace name must be at most 60 characters'),
});

function WorkspaceCard() {
  const workspace = useCurrentWorkspace();
  const { refresh } = useWorkspace();
  const canEdit = canManageMembers(workspace.role);
  const [serverError, setServerError] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting, isDirty },
    reset,
  } = useForm({ resolver: zodResolver(workspaceSchema), values: { name: workspace.name } });

  const onSubmit = async ({ name }: { name: string }) => {
    setServerError('');
    try {
      await api.patch(`/workspaces/${workspace.id}`, { name });
      await refresh();
      reset({ name });
      toast.success(t('Workspace name saved'));
    } catch (e) {
      setServerError((e as Error).message);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('Workspace')}</CardTitle>
        <span className="text-sm text-muted-foreground">
          {t('Your role: {role}', { role: t(ROLE_LABEL[workspace.role]) })}
        </span>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
          <FormError message={serverError} />
          <Field
            label={t('Workspace name')}
            htmlFor="ws-name"
            error={errors.name?.message}
            hint={canEdit ? undefined : t('Only Owners and Admins can rename the workspace.')}
          >
            <Input id="ws-name" disabled={!canEdit} aria-invalid={!!errors.name} {...register('name')} />
          </Field>
          {canEdit && (
            <Button type="submit" loading={isSubmitting} disabled={!isDirty} className="self-start">
              {t('Save')}
            </Button>
          )}
        </form>
      </CardContent>
    </Card>
  );
}

function StorageCard() {
  const documents = useDocuments();
  if (!documents.data) return null;
  const used = documents.data.reduce((sum, d) => sum + d.sizeBytes, 0);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('Storage')}</CardTitle>
        <span className="text-sm font-semibold tabular-nums">
          {t('{used} of {limit}', { used: formatBytes(used), limit: formatBytes(MAX_WORKSPACE_BYTES) })}
        </span>
      </CardHeader>
      <CardContent>
        <div className="h-2.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <motion.div
            className="h-full origin-left rounded-full bg-primary"
            style={{ width: `${Math.min(100, (used / MAX_WORKSPACE_BYTES) * 100)}%` }}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.9, ease: EASE }}
          />
        </div>
      </CardContent>
    </Card>
  );
}

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: newPasswordField,
    confirm: z.string().min(1, 'Repeat the new password'),
  })
  .refine((v) => v.newPassword === v.confirm, { path: ['confirm'], message: 'Passwords do not match' });
type PasswordValues = z.infer<typeof passwordSchema>;

function PasswordCard() {
  const [serverError, setServerError] = useState('');
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirm: '' },
  });

  const onSubmit = async ({ currentPassword, newPassword }: PasswordValues) => {
    setServerError('');
    try {
      await api.patch('/auth/password', { currentPassword, newPassword });
      reset();
      toast.success(t('Password changed. Other devices were signed out'));
    } catch (e) {
      setServerError((e as Error).message);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('Change password')}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
          <FormError message={serverError} />
          <Field label={t('Current password')} htmlFor="current-password" error={errors.currentPassword?.message}>
            <PasswordInput
              id="current-password"
              autoComplete="current-password"
              aria-invalid={!!errors.currentPassword}
              {...register('currentPassword')}
            />
          </Field>
          <Field
            label={t('New password')}
            htmlFor="new-password"
            error={errors.newPassword?.message}
            hint={t('At least 8 characters, with letters and numbers.')}
          >
            <PasswordInput
              id="new-password"
              autoComplete="new-password"
              aria-invalid={!!errors.newPassword}
              {...register('newPassword')}
            />
          </Field>
          <Field label={t('Repeat new password')} htmlFor="confirm-password" error={errors.confirm?.message}>
            <PasswordInput
              id="confirm-password"
              autoComplete="new-password"
              aria-invalid={!!errors.confirm}
              {...register('confirm')}
            />
          </Field>
          <Button type="submit" loading={isSubmitting} className="self-start">
            {t('Change password')}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
