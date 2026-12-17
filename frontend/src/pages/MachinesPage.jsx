import { useEffect, useState } from 'react';
import {
  Plus,
  Cpu,
  Wrench,
  PowerOff,
  CheckCircle2,
  Pencil,
  Zap,
  DollarSign,
  Eye,
  Trash2,
} from 'lucide-react';
import { api } from '../services/api';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';
import { EmptyState, LoadingSpinner } from '../components/common/LoadingSpinner';
import { useToast } from '../context/ToastContext';

const MACHINE_TYPES = [
  'CNC Milling',
  'Industrial Lathe',
  'Injection Molding',
  'Laser Cutter',
  'Assembly Robot',
  'Quality Inspection',
];

const emptyMachine = () => ({
  machineId: `M-NEW-${Math.floor(10 + Math.random() * 89)}`,
  name: '',
  type: 'CNC Milling',
  capabilities: 'Aerospace Bracket, Hydraulic Valve',
  status: 'Available',
  processingSpeed: 1.0,
  operatingCostPerHour: 75,
  energyConsumptionPerHour: 20,
  utilization: 0,
  conditionScore: 95,
  notes: '',
});

export function MachinesPage() {
  const { addToast } = useToast();
  const [machines, setMachines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [viewMachine, setViewMachine] = useState(null);
  const [form, setForm] = useState(emptyMachine());
  const [saving, setSaving] = useState(false);

  async function loadMachines() {
    try {
      setLoading(true);
      const res = await api.getMachines({ status: statusFilter });
      setMachines(res.machines || []);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMachines();
  }, [statusFilter]);

  function openCreate() {
    setEditing(null);
    setForm(emptyMachine());
    setModalOpen(true);
  }

  function openEdit(m) {
    setEditing(m);
    setForm({
      machineId: m.machineId,
      name: m.name,
      type: m.type,
      capabilities: (m.capabilities || []).join(', '),
      status: m.status,
      processingSpeed: m.processingSpeed,
      operatingCostPerHour: m.operatingCostPerHour,
      energyConsumptionPerHour: m.energyConsumptionPerHour,
      utilization: m.utilization,
      conditionScore: m.maintenanceInfo?.conditionScore ?? 90,
      notes: m.maintenanceInfo?.notes || '',
    });
    setModalOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        machineId: form.machineId.trim(),
        name: form.name.trim(),
        type: form.type,
        capabilities: form.capabilities
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        status: form.status,
        processingSpeed: Number(form.processingSpeed),
        operatingCostPerHour: Number(form.operatingCostPerHour),
        energyConsumptionPerHour: Number(form.energyConsumptionPerHour),
        utilization: Number(form.utilization),
        maintenanceInfo: {
          ...(editing?.maintenanceInfo || {}),
          conditionScore: Number(form.conditionScore),
          notes: form.notes,
        },
      };

      if (editing) {
        await api.updateMachine(editing._id, payload);
        addToast(`Machine ${payload.machineId} updated.`, 'success');
      } else {
        await api.createMachine(payload);
        addToast(`Machine ${payload.machineId} added.`, 'success');
      }
      setModalOpen(false);
      loadMachines();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickStatus(m, nextStatus) {
    try {
      await api.updateMachineStatus(
        m._id,
        nextStatus,
        nextStatus === 'Maintenance'
          ? 'Marked under maintenance by Production Manager.'
          : nextStatus === 'Offline'
          ? 'Taken offline by operator.'
          : 'Returned to active service.'
      );
      addToast(`${m.machineId} set to ${nextStatus}.`, 'success');
      loadMachines();
    } catch (err) {
      addToast(err.message, 'error');
    }
  }

  async function handleDelete(m) {
    if (!window.confirm(`Delete machine ${m.machineId} (${m.name})?`)) return;
    try {
      await api.deleteMachine(m._id);
      addToast(`Deleted machine ${m.machineId}.`, 'success');
      loadMachines();
    } catch (err) {
      addToast(err.message, 'error');
    }
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          {['All', 'Available', 'Running', 'Maintenance', 'Offline'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                statusFilter === st
                  ? 'bg-navy-900 text-white border-navy-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <button
          onClick={openCreate}
          className="px-4 py-2 rounded-lg bg-royal-600 hover:bg-royal-700 text-white text-xs font-medium inline-flex items-center gap-1.5 shadow-sm"
        >
          <Plus className="w-4 h-4" /> Add Machine
        </button>
      </div>

      {/* Machine Cards Grid */}
      {loading ? (
        <LoadingSpinner label="Loading machine fleet..." />
      ) : machines.length === 0 ? (
        <EmptyState
          icon={Cpu}
          title="No machines match this filter"
          description="Switch status filter or register a new manufacturing machine."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {machines.map((m) => {
            const cond = m.maintenanceInfo?.conditionScore ?? 90;
            return (
              <div
                key={m._id}
                className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-royal-600">
                        {m.machineId} · {m.type}
                      </span>
                      <h4 className="text-base font-semibold text-slate-900 mt-0.5">
                        {m.name}
                      </h4>
                    </div>
                    <StatusBadge value={m.status} />
                  </div>

                  {/* Utilization Bar */}
                  <div className="mt-4">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-slate-500">Current Utilization</span>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {m.utilization}%
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          m.utilization >= 80
                            ? 'bg-royal-600'
                            : m.utilization >= 45
                            ? 'bg-teal-600'
                            : 'bg-amber-500'
                        }`}
                        style={{ width: `${Math.min(100, m.utilization)}%` }}
                      />
                    </div>
                  </div>

                  {/* Performance Metrics */}
                  <div className="mt-4 grid grid-cols-3 gap-2 bg-slate-50 rounded-lg p-3 border border-slate-100 text-xs">
                    <div>
                      <p className="text-slate-500">Speed</p>
                      <p className="font-semibold text-slate-900 tabular-nums mt-0.5">
                        {m.processingSpeed}x
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500 inline-flex items-center gap-0.5">
                        <DollarSign className="w-3 h-3" /> Cost/hr
                      </p>
                      <p className="font-semibold text-slate-900 tabular-nums mt-0.5">
                        ${m.operatingCostPerHour}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500 inline-flex items-center gap-0.5">
                        <Zap className="w-3 h-3" /> kWh/hr
                      </p>
                      <p className="font-semibold text-slate-900 tabular-nums mt-0.5">
                        {m.energyConsumptionPerHour}
                      </p>
                    </div>
                  </div>

                  {/* Capabilities & Maintenance */}
                  <div className="mt-3 text-xs space-y-1.5">
                    <p className="text-slate-600">
                      <span className="font-medium text-slate-700">Capabilities:</span>{' '}
                      {(m.capabilities || []).join(', ') || m.type}
                    </p>
                    <p className="text-slate-600">
                      <span className="font-medium text-slate-700">Health Condition:</span>{' '}
                      <span
                        className={`font-semibold ${
                          cond < 70 ? 'text-red-600' : 'text-emerald-600'
                        }`}
                      >
                        {cond}/100
                      </span>
                    </p>
                    {m.maintenanceInfo?.notes && (
                      <p className="text-[11px] text-slate-500 italic">
                        {m.maintenanceInfo.notes}
                      </p>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {m.status !== 'Available' && (
                      <button
                        onClick={() => handleQuickStatus(m, 'Available')}
                        className="px-2.5 py-1.5 rounded-lg bg-teal-50 text-teal-700 hover:bg-teal-100 font-medium inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Set Available
                      </button>
                    )}
                    {m.status !== 'Maintenance' && (
                      <button
                        onClick={() => handleQuickStatus(m, 'Maintenance')}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100 font-medium inline-flex items-center gap-1"
                      >
                        <Wrench className="w-3.5 h-3.5" /> Maintenance
                      </button>
                    )}
                    {m.status !== 'Offline' && (
                      <button
                        onClick={() => handleQuickStatus(m, 'Offline')}
                        className="px-2.5 py-1.5 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 font-medium inline-flex items-center gap-1"
                      >
                        <PowerOff className="w-3.5 h-3.5" /> Offline
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setViewMachine(m)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-royal-600 hover:bg-blue-50"
                      title="View Performance"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => openEdit(m)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                      title="Edit Machine"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(m)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50"
                      title="Delete Machine"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Machine Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Machine ${editing.machineId}` : 'Register New Machine'}
      >
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Machine ID *</label>
              <input
                required
                value={form.machineId}
                onChange={(e) => setForm({ ...form, machineId: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Machine Name *</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Haas UMC-750"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Machine Type</label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                {MACHINE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                {['Available', 'Running', 'Maintenance', 'Offline'].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Processing Speed (0.2 - 5.0x)
              </label>
              <input
                type="number"
                step="0.05"
                min="0.2"
                max="5"
                value={form.processingSpeed}
                onChange={(e) => setForm({ ...form, processingSpeed: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Operating Cost ($/hr)
              </label>
              <input
                type="number"
                min="0"
                value={form.operatingCostPerHour}
                onChange={(e) =>
                  setForm({ ...form, operatingCostPerHour: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Energy Consumption (kWh/hr)
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                value={form.energyConsumptionPerHour}
                onChange={(e) =>
                  setForm({ ...form, energyConsumptionPerHour: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Condition Score (0 - 100)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                value={form.conditionScore}
                onChange={(e) => setForm({ ...form, conditionScore: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Capabilities (comma-separated)
            </label>
            <input
              value={form.capabilities}
              onChange={(e) => setForm({ ...form, capabilities: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Maintenance Notes
            </label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-royal-600 hover:bg-royal-700 text-white font-medium"
            >
              {saving ? 'Saving...' : editing ? 'Save Machine' : 'Add Machine'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Machine Performance Modal */}
      <Modal
        open={Boolean(viewMachine)}
        onClose={() => setViewMachine(null)}
        title={viewMachine ? `Machine Performance — ${viewMachine.machineId}` : ''}
      >
        {viewMachine && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-lg border border-slate-200">
              <div>
                <p className="text-slate-500">Machine Name</p>
                <p className="font-semibold text-slate-900 mt-0.5">{viewMachine.name}</p>
              </div>
              <div>
                <p className="text-slate-500">Type / Status</p>
                <div className="flex items-center gap-2 mt-1">
                  <span className="font-medium text-slate-800">{viewMachine.type}</span>
                  <StatusBadge value={viewMachine.status} />
                </div>
              </div>
              <div>
                <p className="text-slate-500">Utilization</p>
                <p className="font-bold text-royal-600 tabular-nums mt-0.5">
                  {viewMachine.utilization}%
                </p>
              </div>
              <div>
                <p className="text-slate-500">Processing Speed</p>
                <p className="font-semibold text-slate-900 tabular-nums mt-0.5">
                  {viewMachine.processingSpeed}x nominal
                </p>
              </div>
              <div>
                <p className="text-slate-500">Operating Cost</p>
                <p className="font-semibold text-slate-900 tabular-nums mt-0.5">
                  ${viewMachine.operatingCostPerHour}/hr
                </p>
              </div>
              <div>
                <p className="text-slate-500">Energy Draw</p>
                <p className="font-semibold text-slate-900 tabular-nums mt-0.5">
                  {viewMachine.energyConsumptionPerHour} kWh/hr
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 p-3.5 space-y-1.5">
              <p className="font-semibold text-slate-900">Maintenance &amp; Health</p>
              <p className="text-slate-600">
                Condition Score:{' '}
                <strong>{viewMachine.maintenanceInfo?.conditionScore ?? 90}/100</strong>
              </p>
              <p className="text-slate-600">
                Last Maintenance:{' '}
                {viewMachine.maintenanceInfo?.lastMaintenance
                  ? new Date(viewMachine.maintenanceInfo.lastMaintenance).toLocaleDateString()
                  : 'N/A'}
              </p>
              <p className="text-slate-600">
                Notes: {viewMachine.maintenanceInfo?.notes || 'None'}
              </p>
              {(viewMachine.maintenanceInfo?.maintenanceWindows || []).length > 0 && (
                <div className="pt-1">
                  <p className="font-medium text-amber-800">Scheduled Maintenance Windows:</p>
                  <ul className="list-disc list-inside text-amber-700 mt-1">
                    {viewMachine.maintenanceInfo.maintenanceWindows.map((w, i) => (
                      <li key={i}>
                        {w.startHours}h → {w.endHours}h ({w.reason})
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
