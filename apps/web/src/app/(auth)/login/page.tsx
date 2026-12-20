'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { signInSchema, type SignInValues } from '@tradelog/validation';
import { Button, Card, CardContent, Field, Input } from '@/components/ui/primitives';
import { useAuth } from '@/lib/auth/auth-provider';

export default function LoginPage() {
  const { signIn, mode, enterGuest } = useAuth();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignInValues>({ resolver: zodResolver(signInSchema) });

  return (
    <Card className="w-full max-w-sm">
      <CardContent className="space-y-5 p-6">
        <div>
          <h2 className="text-lg font-semibold">Welcome back</h2>
          <p className="mt-1 text-xs text-muted">Sign in to access your trading journal.</p>
        </div>
        {mode === 'demo' && (
          <div className="rounded-md border border-accent/30 bg-accent/10 p-3 text-xs text-accent">
            <p className="font-medium">Demo environment</p>
            <p className="mt-1 text-muted">Email: demo@lejurnal.trading · Password: changeme</p>
            <p className="mt-1 text-muted/70">You can also use any credentials on the sign-up page in demo mode.</p>
          </div>
        )}
        <form
          className="space-y-4"
          onSubmit={handleSubmit(async (values) => {
            setError(null);
            try {
              await signIn(values.email, values.password);
              router.push('/overview');
            } catch (e) {
              setError(e instanceof Error ? e.message : 'Could not sign in');
            }
          })}
        >
          <Field label="Email" error={errors.email?.message}>
            <Input type="email" autoComplete="email" {...register('email')} placeholder="you@example.com" />
          </Field>
          <Field label="Password" error={errors.password?.message}>
            <Input type="password" autoComplete="current-password" {...register('password')} placeholder="••••••••" />
          </Field>
          {error && <p className="text-xs text-loss">{error}</p>}
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>
        <div className="flex justify-between text-xs text-muted">
          <Link href="/forgot-password" className="hover:text-accent">Forgot password?</Link>
          <Link href="/register" className="hover:text-accent">Create account</Link>
        </div>
        <div className="relative py-1 text-center">
          <span className="absolute inset-x-0 top-1/2 border-t border-border" />
          <span className="relative bg-card px-2 text-[10px] uppercase tracking-widest text-muted">atau</span>
        </div>
        <Button
          variant="outline"
          className="w-full"
          onClick={() => { enterGuest(); router.push('/overview'); }}
        >
          Lanjut sebagai Tamu — tanpa akun
        </Button>
        <p className="text-center text-[10px] leading-relaxed text-muted/70">
          Mode tamu memakai data contoh lokal di browser Anda. Tidak ada data broker yang dikirim ke server.
        </p>
      </CardContent>
    </Card>
  );
}
