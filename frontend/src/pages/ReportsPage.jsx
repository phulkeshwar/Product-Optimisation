import { useEffect, useState } from 'react';
import { Download, Printer, BarChart3, Filter } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { api } from '../services/api';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { useToast } from '../context/ToastContext';

const REPORT_TABS = [
  { id: 'efficiency', label: 'Production Efficiency' },
  { id: 'utilization', label: 'Machine Utilization' },
  { id: 'delayed', label: 'Delayed Orders' },
  { id: 'cost', label: 'Production Cost' },
  { id: 'energy', label: 'Energy Consumption' },
];

export function ReportsPage() {
  const { addToast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('efficiency');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  async function fetchReports(overrideRange) {
    const s = overrideRange ? overrideRange.startDate : startDate;
    const e = overrideRange ? overrideRange.endDate : endDate;
    if (s && e && new Date(s) > new Date(e)) {
      addToast('Start date cannot be after end date.', 'error');
      return;
    }
    try {
      setLoading(true);
      const res = await api.getReports({ startDate: s, endDate: e });
      setData(res);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchReports();
  }, []);

  async function handleExportCsv() {
    try {
      const blob = await api.downloadReportCsv(activeTab, { startDate, endDate });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `optifactory-${activeTab}-report.csv`;
      a.click();
      URL.revokeObjectURL(url);
      addToast('CSV report downloaded.', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  }

  if (loading && !data) {
    return <LoadingSpinner label="Generating manufacturing analytics reports..." />;
  }

  const summary = data?.summary || {};

  return (
    <div className="space-y-6">
      {/* Controls & Export */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4 shadow-sm no-print">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5">
            <label className="text-slate-600 font-medium">From:</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <label className="text-slate-600 font-medium">To:</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5"
            />
          </div>
          <button
            onClick={() => fetchReports()}
            className="px-3 py-1.5 rounded-lg bg-navy-900 text-white font-medium inline-flex items-center gap-1.5"
          >
            <Filter className="w-3.5 h-3.5" /> Apply Range
          </button>
          {(startDate || endDate) && (
            <button
              onClick={() => {
                setStartDate('');
                setEndDate('');
                fetchReports({ startDate: '', endDate: '' });
              }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50"
            >
              Reset
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Download CSV
          </button>
          <button
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-lg bg-royal-600 hover:bg-royal-700 text-white text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" /> Print / PDF
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">Orders Evaluated</p>
          <p className="text-xl font-bold text-slate-900 tabular-nums mt-1">
            {summary.totalOrders}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">On-Time Rate</p>
          <p className="text-xl font-bold text-teal-700 tabular-nums mt-1">
            {summary.onTimeRatePct}%
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">Delayed Orders</p>
          <p className="text-xl font-bold text-red-600 tabular-nums mt-1">
            {summary.delayedOrders}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">Total Production Cost</p>
          <p className="text-xl font-bold text-slate-900 tabular-nums mt-1">
            ${summary.totalOperatingCost}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">Total Energy</p>
          <p className="text-xl font-bold text-slate-900 tabular-nums mt-1">
            {summary.totalEnergyKwh} kWh
          </p>
        </div>
      </div>

      {/* Report Tabs */}
      <div className="flex flex-wrap gap-2 no-print">
        {REPORT_TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium border ${
              activeTab === tab.id
                ? 'bg-royal-600 text-white border-royal-700'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Report Content */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-royal-600" />
          <h4 className="text-sm font-semibold text-slate-900">
            {REPORT_TABS.find((t) => t.id === activeTab)?.label} Report
          </h4>
        </div>

        {activeTab === 'efficiency' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Order ID</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Qty</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Estimated (h)</th>
                  <th className="px-4 py-3">Actual (h)</th>
                  <th className="px-4 py-3">Variance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.productionEfficiencyReport.map((r) => (
                  <tr key={r.orderId} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold">{r.orderId}</td>
                    <td className="px-4 py-3">{r.productName}</td>
                    <td className="px-4 py-3 tabular-nums">{r.quantity}</td>
                    <td className="px-4 py-3">
                      <StatusBadge value={r.priority} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={r.status} />
                    </td>
                    <td className="px-4 py-3 tabular-nums">{r.estimatedHours}h</td>
                    <td className="px-4 py-3 tabular-nums">
                      {r.actualHours != null ? `${r.actualHours}h` : '—'}
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      {r.varianceHours != null ? `${r.varianceHours}h` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'utilization' && (
          <div className="p-5 space-y-5">
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.machineUtilizationReport}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="machineId" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar
                    dataKey="currentUtilizationPct"
                    name="Utilization %"
                    fill="#2563EB"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="overflow-x-auto border-t border-slate-200 pt-3">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Machine ID</th>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Utilization</th>
                    <th className="px-4 py-3">Busy (h)</th>
                    <th className="px-4 py-3">Condition</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.machineUtilizationReport.map((m) => (
                    <tr key={m.machineId}>
                      <td className="px-4 py-3 font-semibold">{m.machineId}</td>
                      <td className="px-4 py-3">{m.name}</td>
                      <td className="px-4 py-3">{m.type}</td>
                      <td className="px-4 py-3">
                        <StatusBadge value={m.status} />
                      </td>
                      <td className="px-4 py-3 tabular-nums">{m.currentUtilizationPct}%</td>
                      <td className="px-4 py-3 tabular-nums">{m.scheduledBusyHours}h</td>
                      <td className="px-4 py-3 tabular-nums">{m.conditionScore}/100</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'delayed' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Order ID</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Deadline</th>
                  <th className="px-4 py-3">Est. Hours</th>
                  <th className="px-4 py-3">Overdue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.delayedOrdersReport.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                      No delayed orders in selected date range.
                    </td>
                  </tr>
                ) : (
                  data.delayedOrdersReport.map((d) => (
                    <tr key={d.orderId}>
                      <td className="px-4 py-3 font-semibold">{d.orderId}</td>
                      <td className="px-4 py-3">{d.productName}</td>
                      <td className="px-4 py-3">
                        <StatusBadge value={d.priority} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge value={d.status} />
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        {new Date(d.deadline).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 tabular-nums">{d.estimatedHours}h</td>
                      <td className="px-4 py-3 tabular-nums text-red-600 font-semibold">
                        {d.hoursOverdue}h
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {(activeTab === 'cost' || activeTab === 'energy') && (
          <div className="p-5 space-y-5">
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.productionCostReport.byMachine}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="machineId" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  {activeTab === 'cost' ? (
                    <Bar
                      dataKey="totalOperatingCost"
                      name="Operating Cost ($)"
                      fill="#1E3A8A"
                      radius={[6, 6, 0, 0]}
                    />
                  ) : (
                    <Bar
                      dataKey="totalEnergyKwh"
                      name="Energy Consumption (kWh)"
                      fill="#0D9488"
                      radius={[6, 6, 0, 0]}
                    />
                  )}
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="overflow-x-auto border-t border-slate-200 pt-3">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Order ID</th>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Machine</th>
                    <th className="px-4 py-3">Hours</th>
                    <th className="px-4 py-3">Cost ($)</th>
                    <th className="px-4 py-3">Energy (kWh)</th>
                    <th className="px-4 py-3">Cost / Unit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.productionCostReport.byOrder.map((r) => (
                    <tr key={r.orderId}>
                      <td className="px-4 py-3 font-semibold">{r.orderId}</td>
                      <td className="px-4 py-3">{r.productName}</td>
                      <td className="px-4 py-3">{r.machineId}</td>
                      <td className="px-4 py-3 tabular-nums">{r.hours}h</td>
                      <td className="px-4 py-3 tabular-nums font-medium">
                        ${r.operatingCost}
                      </td>
                      <td className="px-4 py-3 tabular-nums">{r.energyKwh} kWh</td>
                      <td className="px-4 py-3 tabular-nums">${r.costPerUnit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
