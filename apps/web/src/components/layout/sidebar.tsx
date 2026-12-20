'use client';

import { forwardRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BookMarked,
  Bot,
  Boxes,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronsLeft,
  ChevronsRight,
  FileBarChart2,
  FileSpreadsheet,
  Gauge,
  History,
  Images,
  LayoutDashboard,
  Newspaper,
  NotebookPen,
  PlugZap,
  Radio,
  Settings2,
  ShieldCheck,
  TrendingUp,
  type LucideIcon,
  type LucideProps,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useData } from '@/lib/data/data-provider';
import { useI18n, type TranslationKey } from '@/lib/i18n';
import { BrandMark } from '@/components/layout/brand-mark';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  group: string;
  tKey: TranslationKey;
}

const TerminalIcon = forwardRef<SVGSVGElement, LucideProps>(function TerminalIcon(props, ref) {
  return (
    <svg ref={ref} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <rect x="2.5" y="4" width="19" height="16" rx="2" />
      <path d="m6.5 9 2.5 2.5L6.5 14" />
      <path d="M12 15h5" />
    </svg>
  );
});

/** Grouped exactly like the original layout, with Ebook & News in Information. */
export const NAV_ITEMS: NavItem[] = [
  { href: '/overview', label: 'Overview', icon: LayoutDashboard, group: 'Overview', tKey: 'nav.overview' },
  { href: '/dashboard', label: 'Dashboard', icon: Gauge, group: 'Overview', tKey: 'nav.dashboard' },
  { href: '/trades', label: 'Trading Journal', icon: NotebookPen, group: 'Journal', tKey: 'nav.tradingJournal' },
  { href: '/history', label: 'Trade History', icon: History, group: 'Journal', tKey: 'nav.tradeHistory' },
  { href: '/calendar', label: 'Trading Calendar', icon: CalendarDays, group: 'Journal', tKey: 'nav.calendar' },
  { href: '/rules', label: 'Aturan Trading', icon: ShieldCheck, group: 'Journal', tKey: 'nav.rules' },
  { href: '/analytics', label: 'Analytics', icon: ChartNoAxesCombined, group: 'Intelligence', tKey: 'nav.analytics' },
  { href: '/performance', label: 'Performance', icon: TrendingUp, group: 'Intelligence', tKey: 'nav.performance' },
  { href: '/ai', label: 'AI Trading Coach', icon: Bot, group: 'Intelligence', tKey: 'nav.aiCoach' },
  { href: '/risk', label: 'Risk Management', icon: ShieldCheck, group: 'Intelligence', tKey: 'nav.risk' },
  { href: '/ebooks', label: 'E-BOOK', icon: BookMarked, group: 'Information', tKey: 'nav.ebook' },
  { href: '/news', label: 'News', icon: Newspaper, group: 'Information', tKey: 'nav.news' },
  { href: '/connect', label: 'Hubungkan', icon: PlugZap, group: 'Integrations', tKey: 'nav.connect' },
  { href: '/integrations/tradingview', label: 'TradingView', icon: Radio, group: 'Integrations', tKey: 'nav.tradingview' },
  { href: '/integrations/mt4', label: 'MT4 Integration', icon: TerminalIcon, group: 'Integrations', tKey: 'nav.mt4' },
  { href: '/integrations/mt5', label: 'MT5 Integration', icon: Boxes, group: 'Integrations', tKey: 'nav.mt5' },
  { href: '/import', label: 'Excel Import', icon: FileSpreadsheet, group: 'Integrations', tKey: 'nav.excelImport' },
  { href: '/gallery', label: 'Screenshot Gallery', icon: Images, group: 'Workspace', tKey: 'nav.gallery' },
  { href: '/reports', label: 'Reports', icon: FileBarChart2, group: 'Workspace', tKey: 'nav.reports' },
  { href: '/settings', label: 'Settings', icon: Settings2, group: 'Workspace', tKey: 'nav.settings' },
];

export const NAV_GROUPS: Array<{ name: string; key: TranslationKey }> = [
  { name: 'Overview', key: 'group.overview' },
  { name: 'Journal', key: 'group.journal' },
  { name: 'Intelligence', key: 'group.intelligence' },
  { name: 'Information', key: 'group.information' },
  { name: 'Integrations', key: 'group.integrations' },
  { name: 'Workspace', key: 'group.workspace' },
];

export function Sidebar({
  open,
  onClose,
  collapsed,
  onToggleCollapse,
}: {
  open: boolean;
  onClose: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}) {
  const pathname = usePathname();
  const { mode } = useData();
  const { t } = useI18n();
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      {open && (
        <button className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm lg:hidden" onClick={onClose} aria-label="Tutup navigasi" />
      )}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex flex-col border-r border-border bg-[#101C36] transition-[width,transform] duration-200',
          collapsed ? 'w-[64px]' : 'w-[224px]',
          open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
        )}
      >
        <div className={cn('flex h-[60px] shrink-0 items-center gap-2.5 border-b border-border px-3', collapsed && 'lg:justify-center lg:px-0')}>
          <BrandMark size={32} />
          <div className={cn('min-w-0 flex-1', collapsed && 'lg:hidden')}>
            <p className="truncate text-[12px] font-bold leading-tight">LE JURNAL</p>
            <p className="truncate text-[9px] font-semibold uppercase tracking-[0.2em] text-muted">Trading</p>
          </div>
          <button
            onClick={onToggleCollapse}
            className="hidden rounded-md p-1.5 text-muted transition-colors hover:bg-surface hover:text-foreground lg:block"
            aria-label={collapsed ? 'Perbesar sidebar' : 'Kecilkan sidebar'}
          >
            {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto overflow-x-hidden px-2 py-2">
          {NAV_GROUPS.map((group, groupIndex) => (
            <div key={group.name} className={cn(groupIndex > 0 && 'mt-4')}>
              <p className={cn('mb-1 px-2.5 text-[9px] font-bold uppercase tracking-[0.16em] text-muted/55', collapsed && 'lg:hidden')}>
                {t(group.key)}
              </p>
              <div className="space-y-0.5">
                {NAV_ITEMS.filter((item) => item.group === group.name).map((item) => {
                  const active = isActive(item.href);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onClose}
                      title={collapsed ? t(item.tKey) : undefined}
                      className={cn(
                        'flex h-9 items-center gap-2.5 rounded-lg px-2 transition-colors',
                        active ? 'bg-accent/12 text-accent' : 'text-muted hover:bg-surface hover:text-foreground',
                        collapsed && 'lg:justify-center lg:px-0',
                      )}
                    >
                      <span className={cn(
                        'grid h-7 w-7 shrink-0 place-items-center rounded-md border border-border bg-card',
                        active && 'border-accent/30 bg-accent/10 text-accent',
                      )}>
                        <Icon className="h-3.5 w-3.5" strokeWidth={active ? 2.2 : 1.9} />
                      </span>
                      <span className={cn('min-w-0 flex-1 truncate text-[12px] font-medium', collapsed && 'lg:hidden')}>{t(item.tKey)}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className={cn('shrink-0 border-t border-border p-3', collapsed && 'lg:px-2')}>
          <div className={cn('flex items-center gap-2 rounded-lg bg-card/70 px-2.5 py-2', collapsed && 'lg:hidden')}>
            <span className="jl-live-dot h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
            <span className="truncate text-[10px] font-semibold uppercase tracking-wide">{mode === 'demo' ? 'Mode demo' : 'Mode live'}</span>
          </div>
          <div className={cn('hidden justify-center lg:flex', !collapsed && 'lg:hidden')}>
            <span className="jl-live-dot h-2 w-2 rounded-full bg-accent" />
          </div>
        </div>
      </aside>
    </>
  );
}
