import { BrandMark } from '@/components/layout/brand-mark';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-backdrop relative flex min-h-screen flex-col items-center justify-center bg-background p-4">
      <div className="absolute inset-0 grid-fade opacity-40" />
      <div className="relative flex w-full max-w-sm flex-col items-center">
        <div className="mb-7 flex flex-col items-center">
          <BrandMark size={48} />
          <p className="mt-3 text-[15px] font-bold tracking-tight">LE JURNAL <span className="text-accent">TRADING</span></p>
          <p className="mt-1 text-[10px] font-medium uppercase tracking-[0.14em] text-muted">Trade Smart. Track Everything. Improve Consistently.</p>
        </div>
        {children}
        <p className="mt-6 text-center text-[10px] leading-relaxed text-muted/60">
          Your trading data stays yours. Open trades never count as realized P&amp;L.
        </p>
      </div>
    </div>
  );
}
