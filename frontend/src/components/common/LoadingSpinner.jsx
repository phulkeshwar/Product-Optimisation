import { Loader2 } from 'lucide-react';

export function LoadingSpinner({ label = 'Loading data...' }) {
  return (
    <div className="flex items-center justify-center py-12 text-slate-500 gap-2.5 text-sm">
      <Loader2 className="w-5 h-5 animate-spin text-royal-600" />
      <span>{label}</span>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-10 text-center">
      {Icon && (
        <div className="mx-auto w-11 h-11 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mb-3">
          <Icon className="w-5 h-5" />
        </div>
      )}
      <h4 className="text-sm font-semibold text-slate-900">{title}</h4>
      {description && (
        <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
