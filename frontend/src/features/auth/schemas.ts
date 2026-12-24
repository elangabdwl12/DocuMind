import { z } from 'zod';

/** Sama dengan aturan backend (RegisterDto). Backend tetap memvalidasi ulang. */
export const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,72}$/;
export const PASSWORD_MESSAGE = 'Password needs at least 8 characters, with letters and numbers';

export const emailField = z.string().trim().min(1, 'Email is required').email('Enter a valid email address');
export const newPasswordField = z.string().regex(PASSWORD_RULE, PASSWORD_MESSAGE);

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, 'Password is required'),
});

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80, 'Name must be at most 80 characters'),
    email: emailField,
    password: newPasswordField,
    confirm: z.string().min(1, 'Repeat your password'),
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' });
