import { useEffect, useState } from 'react';
import { Plus, Search, Eye, Pencil, Trash2, ClipboardList } from 'lucide-react';
import { api } from '../services/api';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';
import { EmptyState, LoadingSpinner } from '../components/common/LoadingSpinner';
import { useToast } from '../context/ToastContext';

const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];
const STATUSES = ['Pending', 'Scheduled', 'In Progress', 'Completed', 'Delayed', 'Cancelled'];
const MACHINE_TYPES = [
  'CNC Milling',
  'Industrial Lathe',
  'Injection Molding',
  'Laser Cutter',
  'Assembly Robot',
  'Quality Inspection',
];
const PRODUCT_TYPES = [
  'Aerospace Bracket',
  'Hydraulic Valve',
  'Polymer Housing',
  'Sheet Chassis',
  'Gearbox Assembly',
  'Precision Shaft',
  'Sensor Module',
];

function toLocalDateTimeInput(dateValue) {
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const emptyForm = () => ({
  orderId: `ORD-2026-${Math.floor(100 + Math.random() * 899)}`,
  productName: '',
  productType: 'Aerospace Bracket',
  quantity: 100,
  priority: 'Medium',
  deadline: toLocalDateTimeInput(Date.now() + 24 * 3600000),
  estimatedProcessingTime: 4.0,
  actualProcessingTime: '',
  complexity: 3,
  requiredMachines: ['CNC Milling'],
  dependencies: '',
  status: 'Pending',
  notes: '',
});

export function OrdersPage() {
  const { addToast } = useToast();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  const [formOpen, setFormOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState(null);
  const [viewOrder, setViewOrder] = useState(null);
  const [form, setForm] = useState(emptyForm());
  const [saving, setSaving] = useState(false);

  async function loadOrders() {
    try {
      setLoading(true);
      const res = await api.getOrders({
        search,
        priority: priorityFilter,
        status: statusFilter,
      });
      setOrders(res.orders || []);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const t = setTimeout(loadOrders, 200);
    return () => clearTimeout(t);
  }, [search, priorityFilter, statusFilter]);

  function openCreate() {
    setEditingOrder(null);
    setForm(emptyForm());
    setFormOpen(true);
  }

  function openEdit(order) {
    setEditingOrder(order);
    setForm({
      orderId: order.orderId,
      productName: order.productName,
      productType: order.productType || 'Aerospace Bracket',
      quantity: order.quantity,
      priority: order.priority,
      deadline: toLocalDateTimeInput(order.deadline),
      estimatedProcessingTime: order.estimatedProcessingTime,
      actualProcessingTime: order.actualProcessingTime ?? '',
      complexity: order.complexity ?? 3,
      requiredMachines: order.requiredMachines || [],
      dependencies: (order.dependencies || []).join(', '),
      status: order.status,
      notes: order.notes || '',
    });
    setFormOpen(true);
  }

  function toggleRequiredMachine(mType) {
    setForm((prev) => {
      const exists = prev.requiredMachines.includes(mType);
      return {
        ...prev,
        requiredMachines: exists
          ? prev.requiredMachines.filter((x) => x !== mType)
          : [...prev.requiredMachines, mType],
      };
    });
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!form.orderId.trim() || !form.productName.trim()) {
      addToast('Order ID and Product Name are required.', 'error');
      return;
    }
    if (Number(form.quantity) < 1 || Number(form.estimatedProcessingTime) <= 0) {
      addToast('Quantity and Estimated Processing Time must be positive.', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...form,
        quantity: Number(form.quantity),
        estimatedProcessingTime: Number(form.estimatedProcessingTime),
        actualProcessingTime:
          form.actualProcessingTime === '' ? null : Number(form.actualProcessingTime),
        complexity: Number(form.complexity),
        deadline: new Date(form.deadline).toISOString(),
        dependencies: form.dependencies
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      };

      if (editingOrder) {
        await api.updateOrder(editingOrder._id, payload);
        addToast(`Order ${payload.orderId} updated.`, 'success');
      } else {
        await api.createOrder(payload);
        addToast(`Order ${payload.orderId} created.`, 'success');
      }
      setFormOpen(false);
      loadOrders();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(order) {
    if (!window.confirm(`Delete order ${order.orderId}?`)) return;
    try {
      await api.deleteOrder(order._id);
      addToast(`Deleted ${order.orderId}`, 'success');
      loadOrders();
    } catch (err) {
      addToast(err.message, 'error');
    }
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[210px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search Order ID or product..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-royal-600"
            />
          </div>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
          >
            <option value="All">All Priorities</option>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
          >
            <option value="All">All Statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <button
          onClick={openCreate}
          className="px-4 py-2 rounded-lg bg-royal-600 hover:bg-royal-700 text-white text-xs font-medium inline-flex items-center gap-1.5 shadow-sm"
        >
          <Plus className="w-4 h-4" /> New Production Order
        </button>
      </div>

      {/* Orders Table */}
      {loading ? (
        <LoadingSpinner label="Loading production orders..." />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No production orders found"
          description="Adjust your filters or add a new production order to schedule."
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Order ID</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Qty</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Required Machine</th>
                  <th className="px-4 py-3">Est. Time</th>
                  <th className="px-4 py-3">Deadline</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((o) => (
                  <tr key={o._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-slate-900">{o.orderId}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{o.productName}</p>
                      <p className="text-[11px] text-slate-500">{o.productType}</p>
                    </td>
                    <td className="px-4 py-3 tabular-nums font-medium">{o.quantity}</td>
                    <td className="px-4 py-3">
                      <StatusBadge value={o.priority} />
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {(o.requiredMachines || []).join(', ') || 'Any'}
                    </td>
                    <td className="px-4 py-3 tabular-nums">{o.estimatedProcessingTime}h</td>
                    <td className="px-4 py-3 tabular-nums text-slate-600">
                      {new Date(o.deadline).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={o.status} />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => setViewOrder(o)}
                          className="p-1.5 rounded text-slate-500 hover:text-royal-600 hover:bg-blue-50"
                          title="View Details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => openEdit(o)}
                          className="p-1.5 rounded text-slate-500 hover:text-navy-700 hover:bg-slate-100"
                          title="Edit Order"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(o)}
                          className="p-1.5 rounded text-slate-500 hover:text-red-600 hover:bg-red-50"
                          title="Delete Order"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingOrder ? `Edit Order ${editingOrder.orderId}` : 'Create Production Order'}
      >
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Order ID *</label>
              <input
                required
                value={form.orderId}
                onChange={(e) => setForm({ ...form, orderId: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Product Name *</label>
              <input
                required
                value={form.productName}
                onChange={(e) => setForm({ ...form, productName: e.target.value })}
                placeholder="e.g. Titanium Wing Bracket"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Product Family</label>
              <select
                value={form.productType}
                onChange={(e) => setForm({ ...form, productType: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                {PRODUCT_TYPES.map((pt) => (
                  <option key={pt} value={pt}>
                    {pt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Quantity *</label>
              <input
                type="number"
                min={1}
                required
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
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
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Deadline *</label>
              <input
                type="datetime-local"
                required
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Est. Processing Time (hours) *
              </label>
              <input
                type="number"
                step="0.1"
                min="0.2"
                required
                value={form.estimatedProcessingTime}
                onChange={(e) =>
                  setForm({ ...form, estimatedProcessingTime: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Actual Processing Time (hours, if completed)
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                placeholder="Optional"
                value={form.actualProcessingTime}
                onChange={(e) =>
                  setForm({ ...form, actualProcessingTime: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Complexity (1-5)
              </label>
              <input
                type="number"
                min="1"
                max="5"
                value={form.complexity}
                onChange={(e) => setForm({ ...form, complexity: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Dependencies (comma-separated Order IDs)
              </label>
              <input
                value={form.dependencies}
                onChange={(e) => setForm({ ...form, dependencies: e.target.value })}
                placeholder="e.g. ORD-2026-002"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1.5">
              Required Machine Types
            </label>
            <div className="flex flex-wrap gap-2">
              {MACHINE_TYPES.map((mt) => {
                const active = form.requiredMachines.includes(mt);
                return (
                  <button
                    type="button"
                    key={mt}
                    onClick={() => toggleRequiredMachine(mt)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium ${
                      active
                        ? 'bg-royal-600 text-white border-royal-700'
                        : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {mt}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Notes</label>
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
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-royal-600 hover:bg-royal-700 text-white font-medium"
            >
              {saving ? 'Saving...' : editingOrder ? 'Save Changes' : 'Create Order'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Order Details Modal */}
      <Modal
        open={Boolean(viewOrder)}
        onClose={() => setViewOrder(null)}
        title={viewOrder ? `Order Details — ${viewOrder.orderId}` : ''}
      >
        {viewOrder && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-4 rounded-lg border border-slate-200">
              <div>
                <p className="text-slate-500">Product Name</p>
                <p className="font-semibold text-slate-900 mt-0.5">{viewOrder.productName}</p>
              </div>
              <div>
                <p className="text-slate-500">Product Family</p>
                <p className="font-semibold text-slate-900 mt-0.5">{viewOrder.productType}</p>
              </div>
              <div>
                <p className="text-slate-500">Quantity</p>
                <p className="font-semibold text-slate-900 mt-0.5">{viewOrder.quantity} units</p>
              </div>
              <div>
                <p className="text-slate-500">Priority / Status</p>
                <div className="flex gap-2 mt-1">
                  <StatusBadge value={viewOrder.priority} />
                  <StatusBadge value={viewOrder.status} />
                </div>
              </div>
              <div>
                <p className="text-slate-500">Created Date</p>
                <p className="font-medium text-slate-800 mt-0.5">
                  {new Date(viewOrder.orderCreationDate).toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Deadline</p>
                <p className="font-medium text-slate-800 mt-0.5">
                  {new Date(viewOrder.deadline).toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Estimated Processing</p>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {viewOrder.estimatedProcessingTime} hours (Complexity {viewOrder.complexity}/5)
                </p>
              </div>
              <div>
                <p className="text-slate-500">Assigned Machine</p>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {viewOrder.assignedMachineId || 'Pending Optimization'}
                </p>
              </div>
            </div>
            <div>
              <p className="font-medium text-slate-700">Required Machines:</p>
              <p className="text-slate-600 mt-0.5">
                {(viewOrder.requiredMachines || []).join(', ') || 'Any eligible machine'}
              </p>
            </div>
            <div>
              <p className="font-medium text-slate-700">Prerequisite Dependencies:</p>
              <p className="text-slate-600 mt-0.5">
                {(viewOrder.dependencies || []).length
                  ? viewOrder.dependencies.join(', ')
                  : 'None'}
              </p>
            </div>
            {viewOrder.notes && (
              <div>
                <p className="font-medium text-slate-700">Notes:</p>
                <p className="text-slate-600 mt-0.5">{viewOrder.notes}</p>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
