import { useEffect, useState } from 'react';
import { Save, RotateCcw, Server, CheckCircle2, AlertTriangle } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function SettingsPage() {
  const { user, updateUser } = useAuth();
  const { addToast } = useToast();

  const [name, setName] = useState(user?.name || '');
  const [prefs, setPrefs] = useState({
    makespanWeight: user?.preferences?.makespanWeight ?? 10,
    tardinessWeight: user?.preferences?.tardinessWeight ?? 25,
    costWeight: user?.preferences?.costWeight ?? 1,
    solverTimeLimitSeconds: user?.preferences?.solverTimeLimitSeconds ?? 10,
    lowUtilizationThresholdPct: user?.preferences?.lowUtilizationThresholdPct ?? 40,
    maintenanceConditionAlertThreshold:
      user?.preferences?.maintenanceConditionAlertThreshold ?? 70,
  });
  const [health, setHealth] = useState(null);
  const [saving, setSaving] = useState(false);
  const [reseeding, setReseeding] = useState(false);

  useEffect(() => {
    api
      .health()
      .then(setHealth)
      .catch(() => setHealth(null));
  }, []);

  async function handleSave(e) {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await api.updateSettings({
        name,
        preferences: {
          makespanWeight: Number(prefs.makespanWeight),
          tardinessWeight: Number(prefs.tardinessWeight),
          costWeight: Number(prefs.costWeight),
          solverTimeLimitSeconds: Number(prefs.solverTimeLimitSeconds),
          lowUtilizationThresholdPct: Number(prefs.lowUtilizationThresholdPct),
          maintenanceConditionAlertThreshold: Number(
            prefs.maintenanceConditionAlertThreshold
          ),
        },
      });
      updateUser(res.user);
      addToast('System settings saved.', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleReseed() {
    if (
      !window.confirm(
        'Reset orders, machines, schedules, and notifications back to the default 16-order / 7-machine demo dataset?'
      )
    )
      return;
    try {
      setReseeding(true);
      await api.reseedSystem();
      addToast('Demo factory dataset restored.', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setReseeding(false);
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Service Health Status */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2 mb-3">
          <Server className="w-4 h-4 text-royal-600" />
          Connected Microservices &amp; Database Status
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="rounded-lg border border-slate-200 p-3.5 bg-slate-50">
            <p className="text-slate-500">Node.js Backend API</p>
            <p className="mt-1 font-semibold text-emerald-700 inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> Connected
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 p-3.5 bg-slate-50">
            <p className="text-slate-500">MongoDB Persistence</p>
            <p className="mt-1 font-semibold text-slate-900">
              {health?.database?.connected
                ? `Connected (${health.database.mode})`
                : 'Checking...'}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 p-3.5 bg-slate-50">
            <p className="text-slate-500">Python FastAPI AI Service</p>
            {health?.aiService?.status === 'ok' ? (
              <p className="mt-1 font-semibold text-emerald-700 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Online ({health.aiService.model})
              </p>
            ) : (
              <p className="mt-1 font-semibold text-red-600 inline-flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" /> Offline
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Preferences Form */}
      <form
        onSubmit={handleSave}
        className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4 text-xs"
      >
        <h3 className="text-sm font-semibold text-slate-900 pb-3 border-b border-slate-200">
          Profile, Solver Weights &amp; Alert Thresholds
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Manager Name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Role</label>
            <input
              disabled
              value={user?.role || 'Production Manager'}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-500"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Default Makespan Weight
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={prefs.makespanWeight}
              onChange={(e) =>
                setPrefs({ ...prefs, makespanWeight: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Default Tardiness Weight
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={prefs.tardinessWeight}
              onChange={(e) =>
                setPrefs({ ...prefs, tardinessWeight: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Low Utilization Alert Threshold (%)
            </label>
            <input
              type="number"
              min={5}
              max={90}
              value={prefs.lowUtilizationThresholdPct}
              onChange={(e) =>
                setPrefs({ ...prefs, lowUtilizationThresholdPct: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Maintenance Health Alert Threshold (/100)
            </label>
            <input
              type="number"
              min={10}
              max={95}
              value={prefs.maintenanceConditionAlertThreshold}
              onChange={(e) =>
                setPrefs({
                  ...prefs,
                  maintenanceConditionAlertThreshold: e.target.value,
                })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={handleReseed}
            disabled={reseeding}
            className="px-3.5 py-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-medium inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {reseeding ? 'Restoring...' : 'Restore Demo Factory Dataset'}
          </button>

          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-royal-600 hover:bg-royal-700 text-white font-medium inline-flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
