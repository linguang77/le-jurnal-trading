'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { forgotPasswordSchema } from '@tradelog/validation';
import { toast } from 'sonner';
import { Button, Card, CardContent, Field, Input } from '@/components/ui/primitives';
import { useAuth } from '@/lib/auth/auth-provider';

export default function ForgotPasswordPage() {
  const { sendPasswordReset, mode } = useAuth();
  const [sent, setSent] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(forgotPasswordSchema) });

  return (
    <Card className="w-full max-w-sm">
      <CardContent className="space-y-5 p-6">
        <div>
          <h2 className="text-lg font-semibold">Reset password</h2>
          <p className="mt-1 text-xs text-muted">We&apos;ll send a reset link to your email.</p>
        </div>
        <form
          className="space-y-4"
          onSubmit={handleSubmit(async (values) => {
            try {
              await sendPasswordReset(values.email);
              setSent(true);
              if (mode === 'demo') toast.info('Demo mode: no email is sent.');
              else toast.success('Reset link sent');
            } catch (e) {
              toast.error(e instanceof Error ? e.message : 'Could not send reset link');
            }
          })}
        >
          <Field label="Email" error={errors.email?.message as string | undefined}>
            <Input type="email" {...register('email')} />
          </Field>
          <Button type="submit" className="w-full" disabled={isSubmitting}>Send reset link</Button>
        </form>
        {sent && <p className="text-xs text-profit">If the account exists, a reset link has been sent.</p>}
        <Link href="/login" className="block text-center text-xs text-accent hover:underline">Back to sign in</Link>
      </CardContent>
    </Card>
  );
}
