import React from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { formatMoney, formatSignedMoney } from '@tradelog/ui';

/** LE JURNAL TRADING premium dark palette — single source of truth for native props. */
export const palette = {
  background: '#090B0A',
  surface: '#101310',
  surfaceRaised: '#141916',
  border: '#1E2420',
  emerald: '#10B981',
  profit: '#10B981',
  loss: '#EF4444',
  amber: '#F59E0B',
  muted: '#94A3B8',
  foreground: '#F0F5F1',
} as const;

export function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <View className={`rounded-xl border border-border bg-card p-4 ${className}`}>{children}</View>;
}

export function SectionTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View className="mb-4 border-l-2 border-accent pl-3">
      <Text className="text-base font-bold uppercase tracking-wider text-foreground">{title}</Text>
      {subtitle && <Text className="mt-1 text-[10px] uppercase tracking-wide text-muted">{subtitle}</Text>}
    </View>
  );
}

export function Button({
  title,
  onPress,
  variant = 'default',
  loading = false,
  disabled = false,
  className = '',
}: {
  title: string;
  onPress?: () => void;
  variant?: 'default' | 'outline' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const styles = {
    default: 'bg-accent',
    outline: 'border border-border bg-surface',
    danger: 'border border-loss/40 bg-loss/10',
  };
  const label = {
    default: 'text-background',
    outline: 'text-foreground',
    danger: 'text-loss',
  };
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      className={`h-10 items-center justify-center rounded-lg px-4 active:opacity-80 ${styles[variant]} ${disabled ? 'opacity-50' : ''} ${className}`}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'default' ? palette.background : palette.emerald} />
      ) : (
        <Text className={`text-xs font-bold uppercase tracking-wider ${label[variant]}`}>{title}</Text>
      )}
    </Pressable>
  );
}

export function StatCard({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: string;
  tone?: 'default' | 'profit' | 'loss' | 'accent' | 'warning';
}) {
  const colors = {
    default: 'text-foreground',
    profit: 'text-profit',
    loss: 'text-loss',
    accent: 'text-accent',
    warning: 'text-warning',
  };
  return (
    <View className="w-[47%] rounded-xl border border-border bg-card p-3">
      <Text className="text-[10px] font-semibold uppercase tracking-[1.5px] text-muted">{label}</Text>
      <Text className={`mt-2 text-lg font-bold tabular-nums ${colors[tone]}`}>{value}</Text>
    </View>
  );
}

export function LabeledInput({
  label,
  value,
  onChangeText,
  keyboardType = 'default',
  placeholder,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  keyboardType?: 'default' | 'numeric' | 'decimal-pad';
  placeholder?: string;
}) {
  return (
    <View className="mb-3">
      <Text className="mb-1.5 text-[10px] font-semibold uppercase tracking-[1.5px] text-muted">{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        placeholder={placeholder}
        placeholderTextColor={palette.muted}
        className="h-11 rounded-lg border border-border bg-surface px-3 text-sm text-foreground focus:border-accent"
      />
    </View>
  );
}

export function PnlText({
  value,
  currency = 'USD',
  signed = true,
}: {
  value: number | null | undefined;
  currency?: string;
  signed?: boolean;
}) {
  const n = value ?? 0;
  const color = n > 0 ? 'text-profit' : n < 0 ? 'text-loss' : 'text-muted';
  return (
    <Text className={`text-sm font-bold tabular-nums ${color}`}>
      {signed ? formatSignedMoney(n, currency) : formatMoney(n, currency)}
    </Text>
  );
}

export function EmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <View className="items-center rounded-xl border border-dashed border-border py-10">
      <Text className="text-xs font-bold uppercase tracking-wider text-foreground">{title}</Text>
      {description && <Text className="mt-2 max-w-[80%] text-center text-xs text-muted">{description}</Text>}
    </View>
  );
}

export function Badge({
  text,
  tone = 'default',
}: {
  text: string;
  tone?: 'default' | 'profit' | 'loss' | 'accent' | 'warning';
}) {
  const colors = {
    default: 'border-border bg-surface text-muted',
    profit: 'border-profit/30 bg-profit/10 text-profit',
    loss: 'border-loss/30 bg-loss/10 text-loss',
    accent: 'border-accent/30 bg-accent/10 text-accent',
    warning: 'border-warning/30 bg-warning/10 text-warning',
  };
  return (
    <View className={`rounded border px-2 py-0.5 ${colors[tone]}`}>
      <Text className="text-[10px] font-bold uppercase tracking-wider">{text}</Text>
    </View>
  );
}

export function MiniBar({ value, max, color = palette.emerald }: { value: number; max: number; color?: string }) {
  const width = max > 0 ? Math.max(2, Math.round((Math.abs(value) / max) * 100)) : 2;
  return (
    <View className="h-1.5 w-full rounded-full bg-surface">
      <View style={{ width: `${width}%`, backgroundColor: value < 0 ? palette.loss : color }} className="h-1.5 rounded-full" />
    </View>
  );
}
