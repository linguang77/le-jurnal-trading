'use client';

import { useMemo } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronDown, LogOut, Menu, Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Badge } from '@/components/ui/primitives';
import { useAuth } from '@/lib/auth/auth-provider';
import { useData } from '@/lib/data/data-provider';
import { useI18n, type TranslationKey } from '@/lib/i18n';
import { LanguageSwitcher } from '@/components/layout/language-switcher';
import { NAV_ITEMS } from './sidebar';

function greetingKey(): 'common.goodMorning' | 'common.goodAfternoon' | 'common.goodEvening' {
  const h = new Date().getHours();
  if (h < 12) return 'common.goodMorning';
  if (h < 18) return 'common.goodAfternoon';
  return 'common.goodEvening';
}

function longDate(): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
}

export function Topbar({ onMenu }: { onMenu: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut } = useAuth();
  const { mode } = useData();
  const { t } = useI18n();

  const current = useMemo(
    () => NAV_ITEMS.find((n) => pathname === n.href || pathname.startsWith(`${n.href}/`)),
    [pathname],
  );
  const initials = (user?.fullName || user?.email || 'TR').slice(0, 2).toUpperCase();

  return (
    <header className="sticky top-0 z-20 flex h-[60px] items-center gap-3 border-b border-border bg-background/85 px-4 backdrop-blur-xl lg:px-7">
      <button className="focus-ring rounded-lg p-1.5 text-muted hover:bg-surface hover:text-foreground lg:hidden" onClick={onMenu} aria-label="Open navigation">
        <Menu className="h-5 w-5" />
      </button>

      <div className="min-w-0 flex-1">
        <p className="eyebrow hidden sm:block">{longDate()}</p>
        <h1 className="truncate text-[15px] font-semibold tracking-tight">
          {pathname === '/overview' || pathname === '/dashboard' ? `${t(greetingKey())}, ${user?.fullName?.split(' ')[0] || 'Trader'}.` : current ? t(current.tKey as TranslationKey) : 'LE JURNAL TRADING'}
        </h1>
      </div>

      <button
        onClick={() => router.push('/history')}
        className="hidden h-9 w-52 items-center gap-2 rounded-lg border border-border bg-secondary/60 px-3 text-xs text-muted transition-colors hover:border-accent/30 hover:text-foreground xl:flex"
        aria-label="Search trades"
      >
        <Search className="h-3.5 w-3.5" />
        <span className="flex-1 text-left">{t('common.searchTrades')}</span>
        <kbd className="rounded border border-border bg-surface px-1.5 py-px text-[9px] font-semibold">⌘K</kbd>
      </button>

      <LanguageSwitcher className="flex" />

      {mode === 'demo' && <Badge variant="warning" className="hidden sm:inline-flex">{t('common.demoData')}</Badge>}

      <Button size="sm" onClick={() => router.push('/trades/new')}>
        <Plus className="h-3.5 w-3.5" /> <span className="hidden sm:inline">{t('common.addTrade')}</span>
      </Button>

      <div className="hidden items-center gap-2 border-l border-border pl-3 md:flex">
        <button
          className="flex items-center gap-2 rounded-lg p-1 transition-colors hover:bg-surface"
          onClick={async () => {
            await signOut();
            toast.success('Signed out');
            router.push('/login');
          }}
          title="Sign out"
        >
          <span className="grid h-7 w-7 place-items-center rounded-full border border-accent/30 bg-accent/10 text-[10px] font-bold text-accent">
            {initials}
          </span>
          <div className="hidden text-left lg:block">
            <p className="max-w-[120px] truncate text-[11px] font-semibold">{user?.fullName || user?.email || 'Trader'}</p>
            <p className="text-[9px] text-muted">{mode === 'demo' ? 'Demo account' : 'Live account'}</p>
          </div>
          <ChevronDown className="h-3 w-3 text-muted" />
        </button>
        <button
          onClick={async () => {
            await signOut();
            toast.success('Signed out');
            router.push('/login');
          }}
          className="focus-ring rounded-md p-1.5 text-muted hover:bg-surface hover:text-loss"
          aria-label="Sign out"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
