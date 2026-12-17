const BADGE_MAP = {
  // Priorities
  Low: 'bg-slate-100 text-slate-700 border-slate-200',
  Medium: 'bg-blue-50 text-blue-700 border-blue-200',
  High: 'bg-amber-50 text-amber-700 border-amber-200',
  Critical: 'bg-red-50 text-red-700 border-red-200',

  // Order statuses
  Pending: 'bg-slate-100 text-slate-700 border-slate-200',
  Scheduled: 'bg-blue-50 text-blue-700 border-blue-200',
  'In Progress': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Delayed: 'bg-red-50 text-red-700 border-red-200',
  Cancelled: 'bg-slate-100 text-slate-500 border-slate-200',

  // Machine statuses
  Available: 'bg-teal-50 text-teal-700 border-teal-200',
  Running: 'bg-blue-50 text-blue-700 border-blue-200',
  Maintenance: 'bg-amber-50 text-amber-700 border-amber-200',
  Offline: 'bg-red-50 text-red-700 border-red-200',

  // Schedule / Risk
  'On Time': 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

export function StatusBadge({ value }) {
  const cls = BADGE_MAP[value] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${cls}`}
    >
      {value}
    </span>
  );
}
