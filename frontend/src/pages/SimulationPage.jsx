import { useEffect, useState } from 'react';
import { GitBranch, Play, AlertTriangle, PlusCircle } from 'lucide-react';
import { api } from '../services/api';
import { GanttChart } from '../components/common/GanttChart';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { useToast } from '../context/ToastContext';

export function SimulationPage() {
  const { addToast } = useToast();
  const [machines, setMachines] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);

  // Scenario controls covering all 6 required what-if situations
  const [unavailableIds, setUnavailableIds] = useState([]);
  const [maintMachineId, setMaintMachineId] = useState('');
  const [maintStart, setMaintStart] = useState(2);
  const [maintEnd, setMaintEnd] = useState(8);

  const [speedMachineId, setSpeedMachineId] = useState('');
  const [speedValue, setSpeedValue] = useState(0.7);

  const [qtyOrderId, setQtyOrderId] = useState('');
  const [qtyValue, setQtyValue] = useState(300);

  const [deadlineOrderId, setDeadlineOrderId] = useState('');
  const [deadlineHours, setDeadlineHours] = useState(5);

  const [addUrgentOrder, setAddUrgentOrder] = useState(false);
  const [urgentOrder, setUrgentOrder] = useState({
    orderId: 'URG-SIM-01',
    productName: 'Emergency Valve Assembly',
    productType: 'Hydraulic Valve',
    quantity: 85,
    priority: 'Critical',
    deadlineHours: 7,
    estimatedProcessingTime: 3.5,
    requiredMachines: ['CNC Milling'],
  });

  useEffect(() => {
    Promise.all([api.getMachines(), api.getOrders()])
      .then(([mRes, oRes]) => {
        setMachines(mRes.machines || []);
        setOrders(
          (oRes.orders || []).filter(
            (o) => !['Completed', 'Cancelled'].includes(o.status)
          )
        );
      })
      .catch((err) => addToast(err.message, 'error'))
      .finally(() => setLoading(false));
  }, []);

  function toggleUnavailable(id) {
    setUnavailableIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleRunSimulation(e) {
    e.preventDefault();
    if (maintMachineId && Number(maintEnd) <= Number(maintStart)) {
      addToast('Maintenance end hour must be greater than start hour.', 'error');
      return;
    }
    try {
      setRunning(true);
      const scenario = {
        unavailableMachineIds: unavailableIds,
        maintenanceAdditions: maintMachineId
          ? [
              {
                machineId: maintMachineId,
                startHours: Number(maintStart),
                endHours: Number(maintEnd),
              },
            ]
          : [],
        speedOverrides: speedMachineId
          ? { [speedMachineId]: Number(speedValue) }
          : {},
        quantityOverrides: qtyOrderId ? { [qtyOrderId]: Number(qtyValue) } : {},
        deadlineOverridesHours: deadlineOrderId
          ? { [deadlineOrderId]: Number(deadlineHours) }
          : {},
        urgentOrders: addUrgentOrder ? [urgentOrder] : [],
      };

      const res = await api.runSimulation({ scenario });
      setResult(res);
      addToast('What-If simulation recalculated with OR-Tools CP-SAT.', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setRunning(false);
    }
  }

  if (loading) {
    return <LoadingSpinner label="Loading factory state for simulation..." />;
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleRunSimulation}
        className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-5 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-royal-600" />
              What-If Disruption &amp; Demand Simulator
            </h3>
            <p className="text-slate-500 mt-0.5">
              Test machine breakdowns, maintenance windows, speed drops, urgent orders, quantity spikes, and deadline changes without altering live database records.
            </p>
          </div>
          <button
            type="submit"
            disabled={running}
            className="px-4 py-2 rounded-lg bg-royal-600 hover:bg-royal-700 text-white font-medium inline-flex items-center gap-1.5 shadow-sm disabled:opacity-60"
          >
            <Play className="w-3.5 h-3.5" />
            {running ? 'Simulating...' : 'Run What-If Simulation'}
          </button>
        </div>

        {/* 1. Machine Unavailable */}
        <div>
          <label className="block font-semibold text-slate-800 mb-2">
            1. Simulate Sudden Machine Breakdown / Unavailability
          </label>
          <div className="flex flex-wrap gap-2">
            {machines.map((m) => {
              const selected = unavailableIds.includes(m.machineId);
              return (
                <button
                  type="button"
                  key={m.machineId}
                  onClick={() => toggleUnavailable(m.machineId)}
                  className={`px-3 py-1.5 rounded-lg border font-medium transition-colors ${
                    selected
                      ? 'bg-red-600 text-white border-red-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {m.machineId} ({m.type})
                </button>
              );
            })}
          </div>
        </div>

        {/* 2, 3, 4, 5 Scenario Controls */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2">
            <p className="font-semibold text-slate-800">2. Machine Enters Maintenance</p>
            <select
              value={maintMachineId}
              onChange={(e) => setMaintMachineId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
            >
              <option value="">None</option>
              {machines.map((m) => (
                <option key={m.machineId} value={m.machineId}>
                  {m.machineId} — {m.name}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={0}
                value={maintStart}
                onChange={(e) => setMaintStart(e.target.value)}
                placeholder="Start (h)"
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
              />
              <input
                type="number"
                min={1}
                value={maintEnd}
                onChange={(e) => setMaintEnd(e.target.value)}
                placeholder="End (h)"
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
              />
            </div>
          </div>

          <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2">
            <p className="font-semibold text-slate-800">3. Processing Speed Decreases</p>
            <select
              value={speedMachineId}
              onChange={(e) => setSpeedMachineId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
            >
              <option value="">None</option>
              {machines.map((m) => (
                <option key={m.machineId} value={m.machineId}>
                  {m.machineId} (curr {m.processingSpeed}x)
                </option>
              ))}
            </select>
            <input
              type="number"
              step="0.05"
              min="0.3"
              max="2.0"
              value={speedValue}
              onChange={(e) => setSpeedValue(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
            />
          </div>

          <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2">
            <p className="font-semibold text-slate-800">4. Order Quantity Increases</p>
            <select
              value={qtyOrderId}
              onChange={(e) => setQtyOrderId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
            >
              <option value="">None</option>
              {orders.map((o) => (
                <option key={o.orderId} value={o.orderId}>
                  {o.orderId} (curr {o.quantity})
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              value={qtyValue}
              onChange={(e) => setQtyValue(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
            />
          </div>

          <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2">
            <p className="font-semibold text-slate-800">5. Delivery Deadline Changes</p>
            <select
              value={deadlineOrderId}
              onChange={(e) => setDeadlineOrderId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
            >
              <option value="">None</option>
              {orders.map((o) => (
                <option key={o.orderId} value={o.orderId}>
                  {o.orderId} ({o.priority})
                </option>
              ))}
            </select>
            <input
              type="number"
              step="0.5"
              min="1"
              value={deadlineHours}
              onChange={(e) => setDeadlineHours(e.target.value)}
              placeholder="New deadline (hours from now)"
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
            />
          </div>
        </div>

        {/* 6. New Urgent Order */}
        <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-3">
          <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={addUrgentOrder}
              onChange={(e) => setAddUrgentOrder(e.target.checked)}
              className="rounded border-slate-300 text-royal-600"
            />
            <PlusCircle className="w-4 h-4 text-royal-600" />
            6. Inject New Urgent Production Order
          </label>
          {addUrgentOrder && (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                value={urgentOrder.productName}
                onChange={(e) =>
                  setUrgentOrder({ ...urgentOrder, productName: e.target.value })
                }
                placeholder="Product name"
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
              />
              <input
                type="number"
                min={1}
                value={urgentOrder.quantity}
                onChange={(e) =>
                  setUrgentOrder({ ...urgentOrder, quantity: Number(e.target.value) })
                }
                placeholder="Quantity"
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
              />
              <input
                type="number"
                step="0.5"
                min="1"
                value={urgentOrder.deadlineHours}
                onChange={(e) =>
                  setUrgentOrder({
                    ...urgentOrder,
                    deadlineHours: Number(e.target.value),
                  })
                }
                placeholder="Deadline (hrs)"
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
              />
              <select
                value={urgentOrder.requiredMachines[0]}
                onChange={(e) =>
                  setUrgentOrder({ ...urgentOrder, requiredMachines: [e.target.value] })
                }
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
              >
                <option value="CNC Milling">CNC Milling</option>
                <option value="Industrial Lathe">Industrial Lathe</option>
                <option value="Laser Cutter">Laser Cutter</option>
                <option value="Injection Molding">Injection Molding</option>
                <option value="Assembly Robot">Assembly Robot</option>
              </select>
            </div>
          )}
        </div>
      </form>

      {/* Impact Comparison */}
      {result && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
              <p className="text-xs text-slate-500">Makespan Change</p>
              <p className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                {result.original.metrics.makespanHours}h →{' '}
                {result.modified.metrics.makespanHours}h
              </p>
              <p
                className={`text-xs font-semibold mt-1 tabular-nums ${
                  result.impact.makespanDeltaHours > 0
                    ? 'text-red-600'
                    : 'text-emerald-600'
                }`}
              >
                Delta: {result.impact.makespanDeltaHours > 0 ? '+' : ''}
                {result.impact.makespanDeltaHours}h
              </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
              <p className="text-xs text-slate-500">Delayed Orders Change</p>
              <p className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                {result.original.metrics.lateOrdersCount} →{' '}
                {result.modified.metrics.lateOrdersCount}
              </p>
              <p
                className={`text-xs font-semibold mt-1 tabular-nums ${
                  result.impact.lateOrdersDelta > 0
                    ? 'text-red-600'
                    : 'text-emerald-600'
                }`}
              >
                Delta: {result.impact.lateOrdersDelta > 0 ? '+' : ''}
                {result.impact.lateOrdersDelta} orders
              </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
              <p className="text-xs text-slate-500">Avg Utilization Change</p>
              <p className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                {result.original.metrics.averageMachineUtilizationPct}% →{' '}
                {result.modified.metrics.averageMachineUtilizationPct}%
              </p>
              <p className="text-xs font-semibold text-royal-600 mt-1 tabular-nums">
                Delta: {result.impact.utilizationDeltaPct > 0 ? '+' : ''}
                {result.impact.utilizationDeltaPct}%
              </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
              <p className="text-xs text-slate-500">Tardiness Impact</p>
              <p className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                {result.original.metrics.totalTardinessHours}h →{' '}
                {result.modified.metrics.totalTardinessHours}h
              </p>
              <p
                className={`text-xs font-semibold mt-1 tabular-nums ${
                  result.impact.tardinessDeltaHours > 0
                    ? 'text-red-600'
                    : 'text-emerald-600'
                }`}
              >
                Delta: {result.impact.tardinessDeltaHours > 0 ? '+' : ''}
                {result.impact.tardinessDeltaHours}h
              </p>
            </div>
          </div>

          {result.modified.unassignedJobs?.length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-xs text-red-900">
              <p className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-red-600" />
                Capacity Bottleneck Detected Under Simulated Scenario
              </p>
              <ul className="mt-2 list-disc list-inside space-y-1">
                {result.modified.unassignedJobs.map((u) => (
                  <li key={u.order_id}>
                    <strong>{u.order_id}</strong> ({u.product_name}): {u.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="space-y-6">
            <GanttChart
              schedule={result.original}
              machines={machines}
              title="Original Schedule (Current Plant Baseline)"
            />
            <GanttChart
              schedule={result.modified}
              machines={machines.map((m) => {
                const isOffline = unavailableIds.includes(m.machineId);
                const extraMaint =
                  maintMachineId === m.machineId
                    ? [
                        {
                          startHours: Number(maintStart),
                          endHours: Number(maintEnd),
                          reason: 'Simulated Maintenance',
                        },
                      ]
                    : [];
                return {
                  ...m,
                  status: isOffline ? 'Offline' : m.status,
                  maintenanceInfo: {
                    ...(m.maintenanceInfo || {}),
                    maintenanceWindows: [
                      ...(m.maintenanceInfo?.maintenanceWindows || []),
                      ...extraMaint,
                    ],
                  },
                };
              })}
              title="Modified Schedule (Simulated What-If Response)"
            />
          </div>
        </div>
      )}
    </div>
  );
}
