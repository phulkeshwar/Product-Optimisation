import { useEffect, useState } from 'react';
import {
  Play,
  SlidersHorizontal,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  AlertTriangle,
  Cpu,
} from 'lucide-react';
import { api } from '../services/api';
import { GanttChart } from '../components/common/GanttChart';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { useToast } from '../context/ToastContext';

export function OptimizationPage() {
  const { addToast } = useToast();
  const [data, setData] = useState(null);
  const [machines, setMachines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [runningOpt, setRunningOpt] = useState(false);
  const [runningBase, setRunningBase] = useState(false);

  const [baselineStrategy, setBaselineStrategy] = useState('EDD');
  const [useMlPredictions, setUseMlPredictions] = useState(true);
  const [makespanWeight, setMakespanWeight] = useState(10);
  const [tardinessWeight, setTardinessWeight] = useState(25);
  const [costWeight, setCostWeight] = useState(1);

  const [activeTab, setActiveTab] = useState('gantt');
  const [viewMode, setViewMode] = useState('optimized'); // 'optimized' | 'baseline'

  async function loadLatest() {
    try {
      setLoading(true);
      const [latestRes, machRes] = await Promise.all([
        api.getLatestOptimization(),
        api.getMachines(),
      ]);
      setData(latestRes);
      setMachines(machRes.machines || []);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadLatest();
  }, []);

  async function handleRunBaseline() {
    try {
      setRunningBase(true);
      const res = await api.runBaselineSchedule(baselineStrategy);
      setData((prev) => {
        const nextBase = res.baseline;
        const opt = prev?.optimized;
        let nextComp = prev?.comparison || null;
        if (opt && nextBase) {
          nextComp = {
            makespanDeltaHours: Number(
              (opt.metrics.makespanHours - nextBase.metrics.makespanHours).toFixed(2)
            ),
            tardinessDeltaHours: Number(
              (
                opt.metrics.totalTardinessHours - nextBase.metrics.totalTardinessHours
              ).toFixed(2)
            ),
            lateOrdersDelta:
              opt.metrics.lateOrdersCount - nextBase.metrics.lateOrdersCount,
            utilizationDeltaPct: Number(
              (
                opt.metrics.averageMachineUtilizationPct -
                nextBase.metrics.averageMachineUtilizationPct
              ).toFixed(1)
            ),
            costDelta: Number(
              (
                opt.metrics.estimatedOperatingCost -
                nextBase.metrics.estimatedOperatingCost
              ).toFixed(2)
            ),
          };
        }
        return { ...(prev || {}), baseline: nextBase, comparison: nextComp };
      });
      setViewMode('baseline');
      addToast(`Baseline (${baselineStrategy}) schedule generated.`, 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setRunningBase(false);
    }
  }

  async function handleRunOptimization() {
    try {
      setRunningOpt(true);
      const res = await api.runOptimization({
        baselineStrategy,
        useMlPredictions,
        weights: {
          makespanWeight: Number(makespanWeight),
          tardinessWeight: Number(tardinessWeight),
          costWeight: Number(costWeight),
        },
        applyToDatabase: true,
      });
      setData(res);
      setViewMode('optimized');
      const machRes = await api.getMachines();
      setMachines(machRes.machines || []);
      addToast('OR-Tools CP-SAT optimization completed and saved.', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setRunningOpt(false);
    }
  }

  if (loading) {
    return <LoadingSpinner label="Loading optimization schedules..." />;
  }

  const baseline = data?.baseline;
  const optimized = data?.optimized;
  const comparison = data?.comparison;
  const activeSchedule = viewMode === 'baseline' && baseline ? baseline : optimized || baseline;

  const deltaBadge = (val, lowerIsBetter = true, unit = '') => {
    if (val === undefined || val === null) return null;
    if (val === 0) {
      return <span className="text-xs text-slate-500 tabular-nums">No change</span>;
    }
    const improved = lowerIsBetter ? val < 0 : val > 0;
    const Icon = val < 0 ? ArrowDownRight : ArrowUpRight;
    return (
      <span
        className={`inline-flex items-center gap-0.5 text-xs font-semibold tabular-nums ${
          improved ? 'text-teal-700' : 'text-red-600'
        }`}
      >
        <Icon className="w-3.5 h-3.5" />
        {val > 0 ? `+${val}` : val}
        {unit}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Control Panel */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-royal-600" />
              Google OR-Tools CP-SAT Production Scheduler
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Compare deterministic baseline (FIFO / EDD) against ML-predicted + CP-SAT optimal scheduling.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={handleRunBaseline}
              disabled={runningBase || runningOpt}
              className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              {runningBase ? 'Running Baseline...' : `Run Baseline (${baselineStrategy})`}
            </button>
            <button
              onClick={handleRunOptimization}
              disabled={runningOpt || runningBase}
              className="px-4 py-2 rounded-lg bg-royal-600 hover:bg-royal-700 text-white text-xs font-medium inline-flex items-center gap-1.5 shadow-sm disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              {runningOpt ? 'Solving CP-SAT...' : 'Run AI Optimization'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-3 border-t border-slate-100 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Baseline Strategy
            </label>
            <select
              value={baselineStrategy}
              onChange={(e) => setBaselineStrategy(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
            >
              <option value="EDD">Earliest Due Date (EDD)</option>
              <option value="FIFO">First In First Out (FIFO)</option>
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Makespan Weight
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={makespanWeight}
              onChange={(e) => setMakespanWeight(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Tardiness Penalty Weight
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={tardinessWeight}
              onChange={(e) => setTardinessWeight(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Operating Cost Weight
            </label>
            <input
              type="number"
              min={0}
              max={50}
              value={costWeight}
              onChange={(e) => setCostWeight(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
            />
          </div>
          <div className="flex items-end pb-1">
            <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 font-medium">
              <input
                type="checkbox"
                checked={useMlPredictions}
                onChange={(e) => setUseMlPredictions(e.target.checked)}
                className="rounded border-slate-300 text-royal-600"
              />
              Use ML Duration Predictions
            </label>
          </div>
        </div>
      </div>

      {/* Measurable Side-by-Side Comparison */}
      {(baseline || optimized) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <p className="text-xs text-slate-500 font-medium">Total Makespan</p>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-xl font-bold text-slate-900 tabular-nums">
                {optimized?.metrics?.makespanHours ?? '-'}h
              </span>
              {deltaBadge(comparison?.makespanDeltaHours, true, 'h')}
            </div>
            <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
              Baseline: {baseline?.metrics?.makespanHours ?? '-'}h
            </p>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <p className="text-xs text-slate-500 font-medium">Total Tardiness</p>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-xl font-bold text-slate-900 tabular-nums">
                {optimized?.metrics?.totalTardinessHours ?? '-'}h
              </span>
              {deltaBadge(comparison?.tardinessDeltaHours, true, 'h')}
            </div>
            <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
              Baseline: {baseline?.metrics?.totalTardinessHours ?? '-'}h
            </p>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <p className="text-xs text-slate-500 font-medium">Late Orders</p>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-xl font-bold text-slate-900 tabular-nums">
                {optimized?.metrics?.lateOrdersCount ?? '-'}
              </span>
              {deltaBadge(comparison?.lateOrdersDelta, true, '')}
            </div>
            <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
              Baseline: {baseline?.metrics?.lateOrdersCount ?? '-'} late
            </p>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <p className="text-xs text-slate-500 font-medium">Avg Utilization</p>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-xl font-bold text-slate-900 tabular-nums">
                {optimized?.metrics?.averageMachineUtilizationPct ?? '-'}%
              </span>
              {deltaBadge(comparison?.utilizationDeltaPct, false, '%')}
            </div>
            <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
              Baseline: {baseline?.metrics?.averageMachineUtilizationPct ?? '-'}%
            </p>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <p className="text-xs text-slate-500 font-medium">Operating Cost</p>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-xl font-bold text-slate-900 tabular-nums">
                ${optimized?.metrics?.estimatedOperatingCost ?? '-'}
              </span>
              {deltaBadge(comparison?.costDelta, true, '')}
            </div>
            <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
              Baseline: ${baseline?.metrics?.estimatedOperatingCost ?? '-'}
            </p>
          </div>
        </div>
      )}

      {/* Mode Switcher + View Tabs */}
      {activeSchedule && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 text-xs">
              {[
                { id: 'gantt', label: 'Gantt Chart' },
                { id: 'table', label: 'Schedule Table' },
                { id: 'machines', label: 'Machine-Wise View' },
                { id: 'explain', label: 'Solver Explainability' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                    activeTab === tab.id
                      ? 'bg-navy-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 text-xs">
              <button
                onClick={() => setViewMode('optimized')}
                disabled={!optimized}
                className={`px-3 py-1.5 rounded-md font-medium ${
                  viewMode === 'optimized'
                    ? 'bg-royal-600 text-white'
                    : 'text-slate-600 disabled:opacity-40'
                }`}
              >
                Mode 2: AI Optimized
              </button>
              <button
                onClick={() => setViewMode('baseline')}
                disabled={!baseline}
                className={`px-3 py-1.5 rounded-md font-medium ${
                  viewMode === 'baseline'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-600 disabled:opacity-40'
                }`}
              >
                Mode 1: Existing Baseline
              </button>
            </div>
          </div>

          {activeSchedule.unassignedJobs?.length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-xs text-red-900">
              <p className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-red-600" />
                {activeSchedule.unassignedJobs.length} Order(s) Could Not Be Scheduled
              </p>
              <ul className="mt-2 list-disc list-inside space-y-1">
                {activeSchedule.unassignedJobs.map((u) => (
                  <li key={u.order_id}>
                    <strong>{u.order_id}</strong> ({u.product_name}): {u.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {activeTab === 'gantt' && (
            <GanttChart schedule={activeSchedule} machines={machines} />
          )}

          {activeTab === 'table' && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3">Seq</th>
                      <th className="px-4 py-3">Order ID</th>
                      <th className="px-4 py-3">Product</th>
                      <th className="px-4 py-3">Machine</th>
                      <th className="px-4 py-3">Start</th>
                      <th className="px-4 py-3">End</th>
                      <th className="px-4 py-3">Duration</th>
                      <th className="px-4 py-3">Deadline</th>
                      <th className="px-4 py-3">Priority</th>
                      <th className="px-4 py-3">Delay Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeSchedule.scheduledJobs.map((j, idx) => (
                      <tr key={j.orderId} className="hover:bg-slate-50">
                        <td className="px-4 py-3 text-slate-400 tabular-nums">{idx + 1}</td>
                        <td className="px-4 py-3 font-semibold text-slate-900">{j.orderId}</td>
                        <td className="px-4 py-3 text-slate-700">{j.productName}</td>
                        <td className="px-4 py-3 font-medium text-royal-600">{j.machineId}</td>
                        <td className="px-4 py-3 tabular-nums">{j.startHours}h</td>
                        <td className="px-4 py-3 tabular-nums">{j.endHours}h</td>
                        <td className="px-4 py-3 tabular-nums">{j.durationHours}h</td>
                        <td className="px-4 py-3 tabular-nums">{j.deadlineHours}h</td>
                        <td className="px-4 py-3">
                          <StatusBadge value={j.priority} />
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge value={j.predictedDelayStatus} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'machines' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {(activeSchedule.metrics?.machineBreakdown || []).map((mb) => {
                const mJobs = activeSchedule.scheduledJobs.filter(
                  (j) => j.machineId === mb.machine_id
                );
                return (
                  <div
                    key={mb.machine_id}
                    className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-semibold text-royal-600">
                          {mb.machine_id} · {mb.machine_type}
                        </p>
                        <h4 className="text-sm font-semibold text-slate-900">
                          {mb.machine_name}
                        </h4>
                      </div>
                      <span className="text-xs font-bold text-slate-900 tabular-nums bg-slate-100 px-2.5 py-1 rounded-full">
                        {mb.utilization_pct}% Util
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 flex gap-4 tabular-nums">
                      <span>Busy: {mb.busy_hours}h</span>
                      <span>Idle: {mb.idle_hours}h</span>
                      <span>Jobs: {mb.assigned_jobs_count}</span>
                    </div>
                    {mJobs.length === 0 ? (
                      <p className="text-xs text-slate-400 italic">No jobs assigned.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {mJobs.map((job) => (
                          <div
                            key={job.orderId}
                            className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs border border-slate-100"
                          >
                            <div>
                              <span className="font-semibold text-slate-900">
                                {job.orderId}
                              </span>
                              <span className="text-slate-600"> — {job.productName}</span>
                            </div>
                            <span className="tabular-nums font-medium text-slate-700">
                              {job.startHours}h → {job.endHours}h
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'explain' && (
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    {activeSchedule.explainability?.algorithm || activeSchedule.label}
                  </h4>
                  <p className="text-slate-500 mt-0.5">
                    Solver Status: <strong>{activeSchedule.solverStatus}</strong> · Solve Time:{' '}
                    <strong>{activeSchedule.solveTimeSeconds}s</strong>
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Hard Constraints Verified
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <h5 className="font-semibold text-slate-900 mb-2">
                    Constraints Enforced by Solver
                  </h5>
                  <ul className="space-y-1.5 text-slate-700 list-disc list-inside">
                    {(activeSchedule.explainability?.constraints_enforced || []).map(
                      (c, i) => (
                        <li key={i}>{c}</li>
                      )
                    )}
                  </ul>
                </div>

                <div>
                  <h5 className="font-semibold text-slate-900 mb-2">
                    Mathematical Objective Terms
                  </h5>
                  {(activeSchedule.explainability?.objective_terms || []).length === 0 ? (
                    <p className="text-slate-500">
                      {activeSchedule.explainability?.description}
                    </p>
                  ) : (
                    <ul className="space-y-1.5 text-slate-700 list-disc list-inside">
                      {activeSchedule.explainability.objective_terms.map((t, i) => (
                        <li key={i}>{t}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {!activeSchedule && (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center">
          <Cpu className="w-8 h-8 text-royal-600 mx-auto mb-2" />
          <h4 className="text-sm font-semibold text-slate-900">
            No Optimization Schedule Generated Yet
          </h4>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Click &ldquo;Run AI Optimization&rdquo; above to predict job durations with XGBoost/RandomForest and compute the optimal non-overlapping schedule with Google OR-Tools CP-SAT.
          </p>
        </div>
      )}
    </div>
  );
}
