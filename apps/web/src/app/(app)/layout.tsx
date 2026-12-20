'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Sidebar } from '@/components/layout/sidebar';
import { Topbar } from '@/components/layout/topbar';
import { useAuth } from '@/lib/auth/auth-provider';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const COLLAPSE_KEY = 'lejurnal_sidebar_collapsed';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, loading, isGuest } = useAuth();
  const { t } = useI18n();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (!loading && !user && !isGuest) router.replace('/login');
  }, [loading, user, isGuest, router]);

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(COLLAPSE_KEY) === 'true');
    } catch {
      /* storage unavailable — keep default */
    }
  }, []);

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(COLLAPSE_KEY, String(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  if (loading || (!user && !isGuest)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background">
        <div className="relative grid h-12 w-12 place-items-center rounded-xl bg-gradient-to-br from-accent to-emerald-700 shadow-glow">
          <Loader2 className="h-6 w-6 animate-spin text-[#14213D]" />
        </div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted">{t('common.accessingJournal')}</p>
      </div>
    );
  }

  return (
    <div className="app-backdrop min-h-screen bg-background">
      <Sidebar
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        collapsed={collapsed}
        onToggleCollapse={toggleCollapse}
      />
      <div className={cn('relative z-10 transition-[padding] duration-200', collapsed ? 'lg:pl-[68px]' : 'lg:pl-[232px]')}>
        <Topbar onMenu={() => setMenuOpen(true)} />
        <main className="mx-auto max-w-[1640px] p-4 pb-16 lg:p-7 lg:pb-10">{children}</main>
      </div>
    </div>
  );
}
