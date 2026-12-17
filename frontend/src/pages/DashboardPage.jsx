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
} from 'recharts';
import { api } from '../services/api';
import { KpiCard } from '../components/common/KpiCard';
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

const SEVERITY_COLORS = {
  Critical: '#DC2626',
  High: '#EA580C',
  Medium: '#D97706',
  Low: '#64748B',
};

export function DashboardPage() {
  const { addToast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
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

  if (loading && !data) {
    return <LoadingSpinner label="Aggregating plant telemetry & schedules..." />;
  }

  if (error && !data) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-sm text-red-800">
        {error}
      </div>
    );
  }

  const { kpis, charts, atRiskOrders, latestOptimizationSummary } = data;

  return (
    <div className="space-y-6">
      {/* Action Banner */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4 shadow-sm">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Live Manufacturing Overview
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            All KPIs and visualizations are calculated directly from MongoDB orders, machines, and CP-SAT schedules.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={fetchDashboard}
            className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <Link
            to="/optimization"
            className="px-3.5 py-2 rounded-lg bg-royal-600 hover:bg-royal-700 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            Open Schedule Optimizer <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* 7 Required KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-4">
        <KpiCard
          title="Total Orders"
          value={kpis.totalOrders}
          subtitle="All production batches"
          icon={ClipboardList}
          tone="navy"
        />
        <KpiCard
          title="Active Jobs"
          value={kpis.activeJobs}
          subtitle="In Progress / Scheduled"
          icon={Activity}
          tone="blue"
        />
        <KpiCard
          title="Completed Jobs"
          value={kpis.completedJobs}
          subtitle="Delivered batches"
          icon={CheckCircle2}
          tone="teal"
        />
        <KpiCard
          title="Delayed Jobs"
          value={kpis.delayedJobs}
          subtitle="Overdue or late risk"
          icon={AlertTriangle}
          tone={kpis.delayedJobs > 0 ? 'red' : 'green'}
        />
        <KpiCard
          title="Available Machines"
          value={`${kpis.availableMachines} / ${kpis.totalMachines}`}
          subtitle="Ready or running"
          icon={Cpu}
          tone="teal"
        />
        <KpiCard
          title="Avg Utilization"
          value={`${kpis.avgMachineUtilization}%`}
          subtitle="Active fleet load"
          icon={Gauge}
          tone="blue"
        />
        <KpiCard
          title="Predicted Efficiency"
          value={`${kpis.predictedEfficiency}%`}
          subtitle={latestOptimizationSummary ? 'From CP-SAT schedule' : 'From live order health'}
          icon={Sparkles}
          tone="green"
        />
      </div>

      {/* Row 1 Charts: Production Output Over Time + Machine Utilization Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="mb-4">
            <h4 className="text-sm font-semibold text-slate-900">
              Production Output Over Time
            </h4>
            <p className="text-xs text-slate-500">
              Planned vs. completed unit volume grouped by order creation date
            </p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.productionOutputOverTime}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area
                  type="monotone"
                  dataKey="plannedUnits"
                  name="Planned Units"
                  stroke="#2563EB"
                  fill="#DBEAFE"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="completedUnits"
                  name="Completed Units"
                  stroke="#0D9488"
                  fill="#CCFBF1"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="mb-4">
            <h4 className="text-sm font-semibold text-slate-900">
              Machine Utilization Comparison (%)
            </h4>
            <p className="text-xs text-slate-500">
              Current fleet load across available, running, and maintenance units
            </p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.machineUtilizationComparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="machineId" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Bar
                  dataKey="utilization"
                  name="Utilization %"
                  fill="#1E3A8A"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 2 Charts: Status Distribution + Planned vs Actual + Delayed Orders Severity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="mb-4">
            <h4 className="text-sm font-semibold text-slate-900">
              Production Status Distribution
            </h4>
            <p className="text-xs text-slate-500">Order lifecycle breakdown</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.statusDistribution}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={3}
                >
                  {charts.statusDistribution.map((entry) => (
                    <Cell
                      key={entry.status}
                      fill={STATUS_COLORS[entry.status] || '#64748B'}
                    />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="mb-4">
            <h4 className="text-sm font-semibold text-slate-900">
              Planned vs. Actual Production Time (h)
            </h4>
            <p className="text-xs text-slate-500">
              Estimated vs. recorded/projected hours per order
            </p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.plannedVsActualTime}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="orderId" tick={{ fontSize: 10, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="plannedHours" name="Planned (h)" fill="#2563EB" radius={[4, 4, 0, 0]} />
                <Bar dataKey="actualHours" name="Actual / Proj (h)" fill="#0D9488" radius={[4, 4, 0, 0]} />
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
              Orders missing deadlines or lacking sufficient slack
            </p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.delayedOrdersSeverity}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="severity" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Bar dataKey="count" name="Orders" radius={[6, 6, 0, 0]}>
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

      {/* Delayed & At-Risk Orders Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h4 className="text-sm font-semibold text-slate-900">
              Priority Bottlenecks &amp; At-Risk Orders
            </h4>
            <p className="text-xs text-slate-500">
              Orders flagged for immediate scheduling attention
            </p>
          </div>
          <Link
            to="/orders"
            className="text-xs font-medium text-royal-600 hover:underline"
          >
            Manage All Orders →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Order ID</th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Hours Remaining</th>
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
                        <span className="text-red-600">
                          {Math.abs(o.hoursRemaining)}h overdue
                        </span>
                      ) : (
                        `${o.hoursRemaining}h`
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
