'use client';

import type { LucideIcon } from 'lucide-react';
import { Card } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

export function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  tone = 'default',
}: {
  label: string;
  value: string;
  sub?: string;
  icon?: LucideIcon;
  tone?: 'default' | 'profit' | 'loss' | 'accent';
}) {
  const tones = {
    default: 'text-foreground',
    profit: 'text-profit',
    loss: 'text-loss',
    accent: 'text-accent',
  };
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</p>
        {Icon && <Icon className="h-4 w-4 text-muted/60" />}
      </div>
      <p className={cn('mt-2 text-xl font-semibold tabular-nums tracking-tight', tones[tone])}>{value}</p>
      {sub && <p className="mt-1 text-[11px] text-muted">{sub}</p>}
    </Card>
  );
}
