import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ClipboardList,
  Activity,
  CheckCircle2,
  AlertTriangle,
  Cpu,
  Gauge,
  Sparkles,
  RefreshCw,
  ArrowRight,
  Play,
  ArrowDownRight,
  ArrowUpRight,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from 'recharts';
import { api } from '../services/api';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { useToast } from '../context/ToastContext';

const STATUS_COLORS = {
  Pending: '#64748B',
  Scheduled: '#2563EB',
  'In Progress': '#1E3A8A',
  Completed: '#0D9488',
  Delayed: '#DC2626',
  Cancelled: '#94A3B8',
};

const MACHINE_STATUS_BAR = {
  Running: '#1E3A8A',
  Available: '#0D9488',
  Maintenance: '#D97706',
  Offline: '#DC2626',
};

const SEVERITY_COLORS = {
  Critical: '#DC2626',
  High: '#EA580C',
  Medium: '#D97706',
  Low: '#64748B',
};

function ChartTooltip({ active, payload, label, suffix = '' }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-lg text-xs">
      {label && <p className="font-semibold text-slate-900 mb-1">{label}</p>}
      <div className="space-y-0.5">
        {payload.map((entry, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-slate-600">
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: entry.color || entry.payload?.fill || '#2563EB' }}
              />
              {entry.name}
            </span>
            <span className="font-semibold text-slate-900 tabular-nums">
              {entry.value}
              {suffix}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardPage() {
  const { addToast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [optimizing, setOptimizing] = useState(false);
  const [error, setError] = useState('');

  async function fetchDashboard() {
    try {
      setLoading(true);
      setError('');
      const res = await api.getDashboard();
      setData(res);
    } catch (err) {
      setError(err.message);
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchDashboard();
  }, []);

  async function handleQuickOptimize() {
    try {
      setOptimizing(true);
      await api.runOptimization({
        baselineStrategy: 'EDD',
        useMlPredictions: true,
        applyToDatabase: true,
      });
      addToast('OR-Tools CP-SAT schedule recalculated and telemetry synced.', 'success');
      await fetchDashboard();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setOptimizing(false);
    }
  }

  if (loading && !data) {
    return <LoadingSpinner label="Loading plant telemetry & schedule analytics..." />;
  }

  if (error && !data) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-sm text-red-800">
        {error}
      </div>
    );
  }

  const {
    kpis,
    charts,
    workcenterStatusMatrix = [],
    atRiskOrders = [],
    latestOptimizationSummary,
  } = data;

  const optComp = latestOptimizationSummary?.comparison;
  const optMetrics = latestOptimizationSummary?.metrics;
  const baseMetrics = latestOptimizationSummary?.baselineMetrics;

  return (
    <div className="space-y-6">
      {/* Executive Plant Command Strip */}
      <div className="bg-white rounded-xl border border-slate-200 px-5 py-3.5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-teal-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-teal-600" />
            </span>
            <span className="text-xs font-semibold text-slate-900">
              Plant Operations Live
            </span>
          </div>
          <span className="hidden sm:inline-block h-4 w-px bg-slate-200" />
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium">
              <ShieldCheck className="w-3.5 h-3.5 text-royal-600" />
              OR-Tools CP-SAT + XGBoost
            </span>
            {latestOptimizationSummary ? (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                Last optimized{' '}
                {new Date(latestOptimizationSummary.createdAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}{' '}
                ({latestOptimizationSummary.solverStatus})
              </span>
            ) : (
              <span>No optimization run recorded yet</span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={fetchDashboard}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            onClick={handleQuickOptimize}
            disabled={optimizing}
            className="px-3.5 py-1.5 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-60 transition-colors"
          >
            <Play className="w-3.5 h-3.5" />
            {optimizing ? 'Optimizing...' : 'Run AI Re-Optimization'}
          </button>
          <Link
            to="/optimization"
            className="px-3.5 py-1.5 rounded-lg bg-royal-600 hover:bg-royal-700 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            Gantt &amp; Schedule <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Primary KPI Tier (4 Spacious Enterprise Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* 1. Predicted Production Efficiency */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Predicted Efficiency
              </p>
              <div className="mt-2 flex items-baseline gap-2.5">
                <span className="text-3xl font-bold text-slate-900 tabular-nums">
                  {kpis.predictedEfficiency}%
                </span>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200">
                  {latestOptimizationSummary ? 'CP-SAT Active' : 'Live Health'}
                </span>
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-teal-50 text-teal-700 border border-teal-100">
              <Sparkles className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4">
            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-teal-600 rounded-full transition-all"
                style={{ width: `${Math.min(100, kpis.predictedEfficiency)}%` }}
              />
            </div>
            <p className="mt-2 text-[11px] text-slate-500">
              Blended on-time delivery &amp; active machine load score
            </p>
          </div>
        </div>

        {/* 2. Average Machine Utilization */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Avg Machine Utilization
              </p>
              <div className="mt-2 flex items-baseline gap-2.5">
                <span className="text-3xl font-bold text-slate-900 tabular-nums">
                  {kpis.avgMachineUtilization}%
                </span>
                {optComp && optComp.utilizationDeltaPct !== 0 && (
                  <span
                    className={`inline-flex items-center text-[11px] font-semibold tabular-nums ${
                      optComp.utilizationDeltaPct > 0 ? 'text-teal-700' : 'text-amber-700'
                    }`}
                  >
                    {optComp.utilizationDeltaPct > 0 ? '+' : ''}
                    {optComp.utilizationDeltaPct}% vs base
                  </span>
                )}
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-blue-50 text-royal-600 border border-blue-100">
              <Gauge className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4">
            <div className="relative w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-royal-600 rounded-full transition-all"
                style={{ width: `${Math.min(100, kpis.avgMachineUtilization)}%` }}
              />
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
              <span>Active fleet capacity load</span>
              <span className="font-medium text-slate-700">Target: 75%</span>
            </div>
          </div>
        </div>

        {/* 3. Available Machines */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Available Machines
              </p>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-3xl font-bold text-slate-900 tabular-nums">
                  {kpis.availableMachines}
                </span>
                <span className="text-base font-semibold text-slate-400 tabular-nums">
                  / {kpis.totalMachines}
                </span>
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-100 text-navy-900 border border-slate-200">
              <Cpu className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3.5 flex flex-wrap gap-1.5 text-[11px]">
            <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 font-medium">
              {kpis.machineStatusCounts?.Running ?? 0} Running
            </span>
            <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-800 font-medium">
              {kpis.machineStatusCounts?.Available ?? 0} Ready
            </span>
            {(kpis.machineStatusCounts?.Maintenance ?? 0) > 0 && (
              <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 font-medium">
                {kpis.machineStatusCounts.Maintenance} Maint
              </span>
            )}
            {(kpis.machineStatusCounts?.Offline ?? 0) > 0 && (
              <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 font-medium">
                {kpis.machineStatusCounts.Offline} Offline
              </span>
            )}
          </div>
        </div>

        {/* 4. Delayed Jobs */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Delayed Jobs
              </p>
              <div className="mt-2 flex items-baseline gap-2.5">
                <span
                  className={`text-3xl font-bold tabular-nums ${
                    kpis.delayedJobs > 0 ? 'text-red-600' : 'text-emerald-700'
                  }`}
                >
                  {kpis.delayedJobs}
                </span>
                <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                  {kpis.onTimeRatePct}% On-Time SLA
                </span>
              </div>
            </div>
            <div
              className={`p-2.5 rounded-lg border ${
                kpis.delayedJobs > 0
                  ? 'bg-red-50 text-red-600 border-red-100'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-100'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between text-[11px]">
            <span className="text-slate-500">
              {atRiskOrders.length} orders flagged in risk queue
            </span>
            <Link to="/orders" className="font-semibold text-royal-600 hover:underline">
              Inspect →
            </Link>
          </div>
        </div>
      </div>

      {/* Secondary Order Throughput Strip (Remaining 3 Required KPIs) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 px-5 py-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Total Production Orders
            </p>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span className="text-2xl font-bold text-slate-900 tabular-nums">
                {kpis.totalOrders}
              </span>
              <span className="text-xs text-slate-500 tabular-nums">
                ({kpis.totalUnitsVolume?.toLocaleString()} total units)
              </span>
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-100 text-slate-700">
            <ClipboardList className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 px-5 py-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Active Production Jobs
            </p>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span className="text-2xl font-bold text-royal-600 tabular-nums">
                {kpis.activeJobs}
              </span>
              <span className="text-xs text-slate-500">
                In Progress &amp; Scheduled
              </span>
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-blue-50 text-royal-600">
            <Activity className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 px-5 py-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Completed Jobs
            </p>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span className="text-2xl font-bold text-teal-700 tabular-nums">
                {kpis.completedJobs}
              </span>
              <span className="text-xs text-slate-500 tabular-nums">
                Mean variance:{' '}
                <strong className="text-slate-700">
                  {kpis.avgVarianceHours > 0 ? `+${kpis.avgVarianceHours}` : kpis.avgVarianceHours}h
                </strong>{' '}
                vs plan
              </span>
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-teal-50 text-teal-700">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Live Shop-Floor Workcenter Status Matrix */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-slate-900">
              Shop-Floor Workcenter Telemetry Matrix
            </h4>
            <p className="text-xs text-slate-500">
              Real-time machine cell status, assigned orders, health condition, and load
            </p>
          </div>
          <Link to="/machines" className="text-xs font-medium text-royal-600 hover:underline">
            Manage Fleet →
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
          {workcenterStatusMatrix.map((m) => {
            const dotCls =
              m.status === 'Running'
                ? 'bg-royal-600'
                : m.status === 'Available'
                ? 'bg-teal-600'
                : m.status === 'Maintenance'
                ? 'bg-amber-500'
                : 'bg-red-600';
            return (
              <div key={m.machineId} className="p-3.5 flex flex-col justify-between gap-2.5">
                <div>
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                      <span className={`w-2 h-2 rounded-full ${dotCls}`} />
                      {m.machineId}
                    </span>
                    <span className="text-[10px] font-medium text-slate-500 tabular-nums">
                      {m.processingSpeed}x
                    </span>
                  </div>
                  <p className="text-[11px] font-medium text-slate-700 truncate mt-0.5">
                    {m.type}
                  </p>
                  <p className="text-[10px] text-slate-400 truncate" title={m.name}>
                    {m.name}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] tabular-nums">
                    <span className="text-slate-500">Load</span>
                    <span className="font-semibold text-slate-900">{m.utilization}%</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, m.utilization)}%`,
                        backgroundColor: MACHINE_STATUS_BAR[m.status] || '#2563EB',
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] pt-0.5">
                    <span className="text-slate-500 truncate max-w-[95px]">
                      {m.currentOrderId || m.status}
                    </span>
                    <span
                      className={`font-semibold tabular-nums ${
                        m.conditionScore < 70 ? 'text-red-600' : 'text-slate-600'
                      }`}
                    >
                      {m.conditionScore}% HP
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Latest OR-Tools Optimization Impact Strip (if present) */}
      {optMetrics && baseMetrics && (
        <div className="bg-slate-900 text-white rounded-xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-blue-300 font-semibold">
              Latest OR-Tools CP-SAT Schedule Performance vs. Baseline
            </p>
            <p className="text-xs text-slate-300 mt-0.5">
              Solved in {latestOptimizationSummary.solveTimeSeconds}s · Status:{' '}
              <strong className="text-white">{latestOptimizationSummary.solverStatus}</strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs tabular-nums">
            <div>
              <p className="text-slate-400">Makespan</p>
              <p className="font-bold text-sm mt-0.5">
                {optMetrics.makespanHours}h{' '}
                {optComp && (
                  <span
                    className={`text-xs font-medium ${
                      optComp.makespanDeltaHours <= 0 ? 'text-teal-400' : 'text-amber-400'
                    }`}
                  >
                    ({optComp.makespanDeltaHours > 0 ? '+' : ''}
                    {optComp.makespanDeltaHours}h)
                  </span>
                )}
              </p>
            </div>
            <div>
              <p className="text-slate-400">Total Tardiness</p>
              <p className="font-bold text-sm mt-0.5 inline-flex items-center gap-1">
                {optMetrics.totalTardinessHours}h
                {optComp && optComp.tardinessDeltaHours !== 0 && (
                  <span
                    className={`inline-flex items-center text-xs font-medium ${
                      optComp.tardinessDeltaHours < 0 ? 'text-teal-400' : 'text-red-400'
                    }`}
                  >
                    {optComp.tardinessDeltaHours < 0 ? (
                      <ArrowDownRight className="w-3.5 h-3.5" />
                    ) : (
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    )}
                    {optComp.tardinessDeltaHours}h
                  </span>
                )}
              </p>
            </div>
            <div>
              <p className="text-slate-400">Late Orders</p>
              <p className="font-bold text-sm mt-0.5">
                {optMetrics.lateOrdersCount}{' '}
                <span className="text-xs text-slate-400 font-normal">
                  (base: {baseMetrics.lateOrdersCount})
                </span>
              </p>
            </div>
            <div>
              <p className="text-slate-400">Est. Cost</p>
              <p className="font-bold text-sm mt-0.5">${optMetrics.estimatedOperatingCost}</p>
            </div>
          </div>
        </div>
      )}

      {/* Row 1 Analytics: Production Output Over Time (7 cols) + Status Distribution (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h4 className="text-sm font-semibold text-slate-900">
                Production Output Over Time
              </h4>
              <p className="text-xs text-slate-500">
                Planned vs. completed unit throughput grouped by order creation date
              </p>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.productionOutputOverTime}>
                <defs>
                  <linearGradient id="plannedGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="completedGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0D9488" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#0D9488" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip content={<ChartTooltip suffix=" units" />} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area
                  type="monotone"
                  dataKey="plannedUnits"
                  name="Planned Units"
                  stroke="#2563EB"
                  fill="url(#plannedGrad)"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="completedUnits"
                  name="Completed Units"
                  stroke="#0D9488"
                  fill="url(#completedGrad)"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col">
          <div className="mb-3">
            <h4 className="text-sm font-semibold text-slate-900">
              Production Status Distribution
            </h4>
            <p className="text-xs text-slate-500">Order lifecycle share across all batches</p>
          </div>
          <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 items-center gap-4">
            <div className="h-52 relative">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={charts.statusDistribution}
                    dataKey="count"
                    nameKey="status"
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={76}
                    paddingAngle={3}
                  >
                    {charts.statusDistribution.map((entry) => (
                      <Cell
                        key={entry.status}
                        fill={STATUS_COLORS[entry.status] || '#64748B'}
                      />
                    ))}
                  </Pie>
                  <Tooltip content={<ChartTooltip suffix=" orders" />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xl font-bold text-slate-900 tabular-nums">
                  {kpis.totalOrders}
                </span>
                <span className="text-[10px] uppercase tracking-wider text-slate-500">
                  Orders
                </span>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              {charts.statusDistribution.map((item) => {
                const pct =
                  kpis.totalOrders > 0
                    ? Math.round((item.count / kpis.totalOrders) * 100)
                    : 0;
                return (
                  <div
                    key={item.status}
                    className="flex items-center justify-between py-1 border-b border-slate-100 last:border-0"
                  >
                    <span className="inline-flex items-center gap-2 text-slate-700 font-medium">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{
                          backgroundColor: STATUS_COLORS[item.status] || '#64748B',
                        }}
                      />
                      {item.status}
                    </span>
                    <span className="tabular-nums text-slate-900 font-semibold">
                      {item.count}{' '}
                      <span className="text-slate-400 font-normal">({pct}%)</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Row 2 Analytics: Machine Utilization + Planned vs Actual + Delayed Orders Severity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="mb-4">
            <h4 className="text-sm font-semibold text-slate-900">
              Machine Utilization Comparison (%)
            </h4>
            <p className="text-xs text-slate-500">
              Color-coded by status vs. 75% target benchmark
            </p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.machineUtilizationComparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="machineId" tick={{ fontSize: 10, fill: '#64748B' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip content={<ChartTooltip suffix="%" />} />
                <ReferenceLine
                  y={75}
                  stroke="#0D9488"
                  strokeDasharray="4 4"
                  label={{ value: '75%', position: 'right', fontSize: 10, fill: '#0D9488' }}
                />
                <Bar dataKey="utilization" name="Utilization" radius={[5, 5, 0, 0]}>
                  {charts.machineUtilizationComparison.map((entry) => (
                    <Cell
                      key={entry.machineId}
                      fill={MACHINE_STATUS_BAR[entry.status] || '#1E3A8A'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="mb-4">
            <h4 className="text-sm font-semibold text-slate-900">
              Planned vs. Actual Production Time (h)
            </h4>
            <p className="text-xs text-slate-500">
              Recorded actual hours on completed orders vs. baseline estimate
            </p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.plannedVsActualTime}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="orderId" tick={{ fontSize: 10, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip content={<ChartTooltip suffix="h" />} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar
                  dataKey="plannedHours"
                  name="Planned (h)"
                  fill="#2563EB"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="actualHours"
                  name="Actual (h)"
                  fill="#0D9488"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="mb-4">
            <h4 className="text-sm font-semibold text-slate-900">
              Delayed &amp; At-Risk Orders by Severity
            </h4>
            <p className="text-xs text-slate-500">
              Orders missing deadlines or facing critical schedule slack deficit
            </p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.delayedOrdersSeverity}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="severity" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip content={<ChartTooltip suffix=" orders" />} />
                <Bar dataKey="count" name="At-Risk Orders" radius={[6, 6, 0, 0]}>
                  {charts.delayedOrdersSeverity.map((entry) => (
                    <Cell
                      key={entry.severity}
                      fill={SEVERITY_COLORS[entry.severity] || '#DC2626'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Priority Bottlenecks & Action Queue */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-slate-900">
              Priority Bottlenecks &amp; At-Risk Action Queue
            </h4>
            <p className="text-xs text-slate-500">
              Orders requiring expediting, capacity reallocation, or What-If simulation
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-medium">
            <Link to="/simulation" className="text-slate-600 hover:text-slate-900">
              What-If Simulator
            </Link>
            <Link to="/orders" className="text-royal-600 hover:underline">
              Manage All Orders →
            </Link>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Order ID</th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Slack / Overdue</th>
                <th className="px-4 py-3">Est. Processing</th>
                <th className="px-4 py-3">Risk Severity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {atRiskOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                    No high-risk or delayed orders detected.
                  </td>
                </tr>
              ) : (
                atRiskOrders.map((o) => (
                  <tr key={o.orderId} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-slate-900">{o.orderId}</td>
                    <td className="px-4 py-3 text-slate-700">{o.productName}</td>
                    <td className="px-4 py-3">
                      <StatusBadge value={o.priority} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={o.status} />
                    </td>
                    <td className="px-4 py-3 tabular-nums font-medium text-slate-800">
                      {o.hoursRemaining <= 0 ? (
                        <span className="text-red-600 font-semibold">
                          {Math.abs(o.hoursRemaining)}h overdue
                        </span>
                      ) : (
                        <span>{o.hoursRemaining}h left</span>
                      )}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-slate-700">
                      {o.estimatedHours}h
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={o.severity} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
