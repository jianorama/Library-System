interface StatCardProps {
  label: string;
  value: number;
  detail: string;
  tone?: 'default' | 'success' | 'warning' | 'danger';
  loading?: boolean;
}

export function StatCard({
  label,
  value,
  detail,
  tone = 'default',
  loading = false,
}: StatCardProps) {
  const valueToneClass =
    tone === 'success'
      ? 'text-emerald-700'
      : tone === 'warning'
        ? 'text-amber-700'
        : tone === 'danger'
          ? 'text-red-700'
          : 'text-slate-900';

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-5 animate-pulse">
        <div className="h-3.5 w-24 bg-slate-200 rounded mb-3" />
        <div className="h-8 w-16 bg-slate-200 rounded mb-2" />
        <div className="h-3 w-32 bg-slate-100 rounded" />
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`text-3xl font-bold tracking-tight mt-2 font-mono tabular-nums ${valueToneClass}`}>
        {value}
      </p>
      <p className="text-xs text-slate-500 mt-1.5">{detail}</p>
    </div>
  );
}
