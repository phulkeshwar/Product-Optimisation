import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  ClipboardList,
  Cpu,
  BrainCircuit,
  SlidersHorizontal,
  GitBranch,
  BarChart3,
  Settings,
  Factory,
  X,
} from 'lucide-react';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/orders', label: 'Production Orders', icon: ClipboardList },
  { to: '/machines', label: 'Machines', icon: Cpu },
  { to: '/predictions', label: 'AI Predictions', icon: BrainCircuit },
  { to: '/optimization', label: 'Production Optimization', icon: SlidersHorizontal },
  { to: '/simulation', label: 'What-If Simulation', icon: GitBranch },
  { to: '/reports', label: 'Reports & Analytics', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function Sidebar({ open, onClose }) {
  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={onClose}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white text-slate-700 border-r border-slate-200 flex flex-col transition-transform duration-200 lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="px-5 py-5 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-royal-600 flex items-center justify-center text-white shadow-sm">
              <Factory className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-navy-900 tracking-tight leading-none">
                OptiFactory AI
              </h1>
              <p className="text-[11px] text-slate-500 mt-1">
                Intelligent Production
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="lg:hidden p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onClick={onClose}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${
                  isActive
                    ? 'bg-blue-50 text-royal-700 font-semibold border border-blue-200/80'
                    : 'text-slate-600 font-medium hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-royal-600' : 'text-slate-400'
                    }`}
                  />
                  <span>{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="px-4 py-3.5 border-t border-slate-200 text-[11px] text-slate-500 bg-slate-50/60">
          <p className="font-semibold text-slate-700">OptiFactory Enterprise</p>
          <p className="mt-0.5 italic">Optimized Performance.</p>
        </div>
      </aside>
    </>
  );
}
