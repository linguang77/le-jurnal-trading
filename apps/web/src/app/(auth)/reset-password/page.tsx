'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { resetPasswordSchema } from '@tradelog/validation';
import { toast } from 'sonner';
import { Button, Card, CardContent, Field, Input } from '@/components/ui/primitives';
import { useAuth } from '@/lib/auth/auth-provider';

export default function ResetPasswordPage() {
  const { updatePassword } = useAuth();
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(resetPasswordSchema) });

  return (
    <Card className="w-full max-w-sm">
      <CardContent className="space-y-5 p-6">
        <div>
          <h2 className="text-lg font-semibold">Choose a new password</h2>
          <p className="mt-1 text-xs text-muted">At least 8 characters.</p>
        </div>
        <form
          className="space-y-4"
          onSubmit={handleSubmit(async (values) => {
            try {
              await updatePassword(values.password);
              toast.success('Password updated');
              router.push('/dashboard');
            } catch (e) {
              setMessage(e instanceof Error ? e.message : 'Could not update password');
            }
          })}
        >
          <Field label="New password" error={errors.password?.message as string | undefined}>
            <Input type="password" {...register('password')} />
          </Field>
          <Field label="Confirm password" error={errors.confirmPassword?.message as string | undefined}>
            <Input type="password" {...register('confirmPassword')} />
          </Field>
          {message && <p className="text-xs text-loss">{message}</p>}
          <Button type="submit" className="w-full" disabled={isSubmitting}>Update password</Button>
        </form>
      </CardContent>
    </Card>
  );
}
