'use client';

import { TradeForm } from '@/components/trades/trade-form';
import { useI18n } from '@/lib/i18n';

export default function NewTradePage() {
  const { t } = useI18n();
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">{t('page.journal')}</h2>
        <p className="text-xs text-muted">
          Financial fields are recalculated from your inputs using the shared engine and broker contract specifications.
        </p>
      </div>
      <TradeForm />
    </div>
  );
}
