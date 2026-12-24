import { t, type TextKey } from '@/lib/i18n';
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import { ArrowRight, Check } from 'lucide-react';
import { AuthLayout, FormError } from '@/components/auth/auth-layout';
import { PasswordInput } from '@/components/auth/password-input';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { Avatar } from '@/components/ui/avatar';
import { useAuth } from '@/context/auth';
import { isDemo } from '@/lib/demo';
import { cn } from '@/lib/utils';
import { loginSchema } from './schemas';

type FormValues = z.infer<typeof loginSchema>;

const DEMO_PASSWORD = 'demo1234';
const DEMO_ACCOUNTS: { name: string; email: string; role: TextKey }[] = [
  { name: 'Maya Hartono', email: 'maya@harbor.test', role: 'Owner' },
  { name: 'Raka Pratama', email: 'raka@harbor.test', role: 'Member' },
];

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  const [serverError, setServerError] = useState('');
  const [picked, setPicked] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  const onSubmit = async (values: FormValues) => {
    setServerError('');
    try {
      await login(values.email, values.password);
      navigate(from ?? '/', { replace: true });
    } catch (e) {
      setServerError((e as Error).message);
    }
  };

  return (
    <AuthLayout>
      <h1 className="auth-in text-[28px] font-extrabold leading-tight tracking-tight">{t('Sign in')}</h1>
      <p className="auth-in mt-2 text-sm text-muted-foreground">
        {isDemo ? t('Pick a demo account below to look around.') : t('Use your work email or try the demo workspace.')}
      </p>

      <form onSubmit={handleSubmit(onSubmit)} className="mt-7 flex flex-col gap-4" noValidate>
        <FormError message={serverError} />
        <Field label={t('Email')} htmlFor="email" error={errors.email?.message} className="auth-in">
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder={t('you@company.com')}
            aria-invalid={!!errors.email}
            {...register('email')}
          />
        </Field>
        <Field label={t('Password')} htmlFor="password" error={errors.password?.message} className="auth-in">
          <PasswordInput
            id="password"
            autoComplete="current-password"
            placeholder="••••••••"
            aria-invalid={!!errors.password}
            {...register('password')}
          />
        </Field>
        <div className="auth-in">
          <Button type="submit" loading={isSubmitting} className="group mt-1 h-11 w-full">
            {t('Sign in')} <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
          </Button>
        </div>
      </form>

      {!isDemo && (
        <p className="auth-in mt-5 text-center text-sm text-muted-foreground">
          {t('New to DocuMind?')}{' '}
          <Link to="/register" state={location.state} className="font-semibold text-primary hover:underline">
            {t('Create an account')}
          </Link>
        </p>
      )}

      <section aria-labelledby="demo-title" className="auth-in mt-8 rounded-2xl border border-border bg-card p-4">
        <h2 id="demo-title" className="text-[13px] font-semibold">
          {t('Try a demo account')}
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {t('Workspace "Harbor Studio", password')} <span className="font-mono">{DEMO_PASSWORD}</span>
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {DEMO_ACCOUNTS.map((d) => {
            const active = picked === d.email;
            return (
              <button
                key={d.email}
                type="button"
                aria-pressed={active}
                aria-label={t('Fill in demo {role}', { role: t(d.role) })}
                onClick={() => {
                  setServerError('');
                  setValue('email', d.email, { shouldValidate: true });
                  setValue('password', DEMO_PASSWORD, { shouldValidate: true });
                  setPicked(d.email);
                }}
                className={cn(
                  'flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  active ? 'border-primary bg-primary-soft' : 'border-border',
                )}
              >
                <Avatar name={d.name} className="size-8" />
                <span className="min-w-0 flex-1 text-xs leading-tight">
                  <span className="block truncate font-semibold text-foreground">{d.name}</span>
                  <span className="text-muted-foreground">{t(d.role)}</span>
                </span>
                {active && <Check className="size-4 text-primary" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </section>
    </AuthLayout>
  );
}
