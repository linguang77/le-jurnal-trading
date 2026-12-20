'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { signUpSchema, type SignUpValues } from '@tradelog/validation';
import { Button, Card, CardContent, Field, Input } from '@/components/ui/primitives';
import { useAuth } from '@/lib/auth/auth-provider';

export default function RegisterPage() {
  const { signUp, mode } = useAuth();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignUpValues>({ resolver: zodResolver(signUpSchema) });

  return (
    <Card className="w-full max-w-sm">
      <CardContent className="space-y-5 p-6">
        <div>
          <h2 className="text-lg font-semibold">Create your account</h2>
          <p className="mt-1 text-xs text-muted">Start journaling with verified calculations.</p>
        </div>
        <form
          className="space-y-4"
          onSubmit={handleSubmit(async (values) => {
            setError(null);
            try {
              await signUp(values.email, values.password, values.fullName);
              if (mode === 'supabase') {
                setNotice('Check your email to confirm your account, then sign in.');
                return;
              }
              router.push('/dashboard');
            } catch (e) {
              setError(e instanceof Error ? e.message : 'Could not create account');
            }
          })}
        >
          <Field label="Full name" error={errors.fullName?.message}>
            <Input {...register('fullName')} placeholder="Your name" />
          </Field>
          <Field label="Email" error={errors.email?.message}>
            <Input type="email" {...register('email')} placeholder="you@example.com" />
          </Field>
          <Field label="Password" error={errors.password?.message} hint="At least 6 characters.">
            <Input type="password" {...register('password')} />
          </Field>
          <Field label="Confirm password" error={errors.confirmPassword?.message}>
            <Input type="password" {...register('confirmPassword')} />
          </Field>
          {error && <p className="text-xs text-loss">{error}</p>}
          {notice && <p className="text-xs text-profit">{notice}</p>}
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Creating…' : 'Create account'}
          </Button>
        </form>
        <p className="text-center text-xs text-muted">
          Already have an account? <Link href="/login" className="text-accent hover:underline">Sign in</Link>
        </p>
      </CardContent>
    </Card>
  );
}
