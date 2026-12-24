import { LanguageMenu } from '@/components/language-menu';
import { t } from '@/lib/i18n';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion } from 'motion/react';
import { ArrowLeft, Building2, LogOut } from 'lucide-react';
import { toast } from 'sonner';
import { FormError } from '@/components/auth/auth-layout';
import { EASE } from '@/components/motion';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { useAuth } from '@/context/auth';
import { useWorkspace, workspacesKey } from '@/context/workspace';
import { api } from '@/lib/api';
import type { Workspace } from '@/lib/types';
import { useQueryClient } from '@tanstack/react-query';

const schema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Workspace name must be at least 2 characters')
    .max(60, 'Workspace name must be at most 60 characters'),
});
type FormValues = z.infer<typeof schema>;

/** Membuat workspace. Untuk akun baru ini langkah pertama; user lama bisa membuat workspace tambahan. */
export function CreateWorkspacePage() {
  const { user, logout } = useAuth();
  const { workspaces, select } = useWorkspace();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState('');
  const firstTime = workspaces.length === 0;

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { name: '' } });

  const onSubmit = async ({ name }: FormValues) => {
    setServerError('');
    try {
      const workspace = await api.post<Workspace>('/workspaces', { name });
      queryClient.setQueryData<Workspace[]>(workspacesKey, (old) => [...(old ?? []), workspace]);
      select(workspace.id);
      toast.success(t('Workspace "{name}" is ready', { name: workspace.name }));
      navigate('/', { replace: true });
    } catch (e) {
      setServerError((e as Error).message);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-background p-6">
      <LanguageMenu className="absolute right-4 top-4" />
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: EASE }}
        className="w-full max-w-md rounded-2xl border border-border/70 bg-card p-7 shadow-card"
      >
        <span className="flex size-12 items-center justify-center rounded-2xl bg-primary-soft text-primary">
          <Building2 className="size-6" />
        </span>
        <h1 className="mt-5 text-2xl font-extrabold tracking-tight">
          {firstTime
            ? t('Hi, {name}! Create your first workspace', { name: user?.name.split(' ')[0] ?? '' })
            : t('Create a new workspace')}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t('A workspace holds your team, its documents and their folders. You will be its Owner.')}
        </p>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 flex flex-col gap-4" noValidate>
          <FormError message={serverError} />
          <Field label={t('Workspace name')} htmlFor="workspace-name" error={errors.name?.message}>
            <Input
              id="workspace-name"
              placeholder={t('Example: Harbor Studio')}
              autoFocus
              aria-invalid={!!errors.name}
              {...register('name')}
            />
          </Field>
          <Button type="submit" loading={isSubmitting} className="h-11">
            {t('Create workspace')}
          </Button>
        </form>

        <div className="mt-6 flex items-center justify-between border-t border-border pt-4 text-sm">
          {firstTime ? (
            <p className="text-muted-foreground">{t('Have an invite link? Open it to join.')}</p>
          ) : (
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 font-medium text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="size-4" /> {t('Back')}
            </Link>
          )}
          {firstTime && (
            <Button variant="ghost" size="sm" onClick={() => void logout()}>
              <LogOut /> {t('Sign out')}
            </Button>
          )}
        </div>
      </motion.div>
    </div>
  );
}
