import { t } from '@/lib/i18n';
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import { ArrowRight } from 'lucide-react';
import { AuthLayout, FormError } from '@/components/auth/auth-layout';
import { PasswordInput } from '@/components/auth/password-input';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { useAuth } from '@/context/auth';
import { registerSchema } from './schemas';

type FormValues = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const { register: registerUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '', confirm: '' },
  });

  const onSubmit = async ({ name, email, password }: FormValues) => {
    setServerError('');
    try {
      await registerUser({ name, email, password });
      // Datang dari tautan undangan → kembali ke sana. Selain itu, akun baru belum punya workspace.
      navigate(from ?? '/onboarding', { replace: true });
    } catch (e) {
      setServerError((e as Error).message);
    }
  };

  return (
    <AuthLayout>
      <h1 className="auth-in text-[28px] font-extrabold leading-tight tracking-tight">{t('Create your account')}</h1>
      <p className="auth-in mt-2 text-sm text-muted-foreground">
        {t('Free. Your team workspace is ready in a minute.')}
      </p>

      <form onSubmit={handleSubmit(onSubmit)} className="mt-7 flex flex-col gap-4" noValidate>
        <FormError message={serverError} />
        <Field label={t('Full name')} htmlFor="name" error={errors.name?.message} className="auth-in">
          <Input
            id="name"
            autoComplete="name"
            placeholder={t('Your name')}
            aria-invalid={!!errors.name}
            {...register('name')}
          />
        </Field>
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
        <Field
          label={t('Password')}
          htmlFor="password"
          error={errors.password?.message}
          hint={t('At least 8 characters, with letters and numbers.')}
          className="auth-in"
        >
          <PasswordInput
            id="password"
            autoComplete="new-password"
            aria-invalid={!!errors.password}
            {...register('password')}
          />
        </Field>
        <Field label={t('Repeat password')} htmlFor="confirm" error={errors.confirm?.message} className="auth-in">
          <PasswordInput
            id="confirm"
            autoComplete="new-password"
            aria-invalid={!!errors.confirm}
            {...register('confirm')}
          />
        </Field>
        <div className="auth-in">
          <Button type="submit" loading={isSubmitting} className="group mt-1 h-11 w-full">
            {t('Create account')} <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
          </Button>
        </div>
      </form>

      <p className="auth-in mt-5 text-center text-sm text-muted-foreground">
        {t('Already have an account?')}{' '}
        <Link to="/login" state={location.state} className="font-semibold text-primary hover:underline">
          {t('Sign in')}
        </Link>
      </p>
    </AuthLayout>
  );
}
