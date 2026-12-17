import { useMemo, useState } from 'react';
import { Clock, AlertCircle, CheckCircle2 } from 'lucide-react';

const PRIORITY_BAR = {
  Critical: 'bg-navy-700 text-white border-navy-900',
  High: 'bg-royal-600 text-white border-royal-700',
  Medium: 'bg-teal-600 text-white border-teal-700',
  Low: 'bg-slate-600 text-white border-slate-700',
};

export function GanttChart({ schedule, machines = [], title }) {
  const [selectedJob, setSelectedJob] = useState(null);

  const { rows, maxHorizon, ticks } = useMemo(() => {
    const jobs = schedule?.scheduledJobs || [];
    const breakdown = schedule?.metrics?.machineBreakdown || [];
    const maxEnd = Math.max(
      12,
      Math.ceil(
        Math.max(
          schedule?.metrics?.makespanHours || 0,
          ...jobs.map((j) => j.endHours || 0)
        )
      )
    );
    const step = maxEnd <= 16 ? 2 : maxEnd <= 36 ? 4 : 8;
    const tickList = [];
    for (let t = 0; t <= maxEnd; t += step) {
      tickList.push(t);
    }

    // Build ordered machine rows from machines list or breakdown
    const machineMap = new Map();
    machines.forEach((m) => {
      machineMap.set(m.machineId, {
        machineId: m.machineId,
        machineName: m.name,
        machineType: m.type,
        status: m.status,
        utilization:
          breakdown.find((b) => b.machine_id === m.machineId)?.utilization_pct ??
          m.utilization ??
          0,
        maintenanceWindows: m.maintenanceInfo?.maintenanceWindows || [],
        jobs: [],
      });
    });

    jobs.forEach((j) => {
      if (!machineMap.has(j.machineId)) {
        machineMap.set(j.machineId, {
          machineId: j.machineId,
          machineName: j.machineName,
          machineType: j.machineType,
          status: 'Available',
          utilization: 0,
          maintenanceWindows: [],
          jobs: [],
        });
      }
      machineMap.get(j.machineId).jobs.push(j);
    });

    return {
      rows: Array.from(machineMap.values()),
      maxHorizon: maxEnd,
      ticks: tickList,
    };
  }, [schedule, machines]);

  if (!schedule || !(schedule.scheduledJobs || []).length) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-6 text-sm text-slate-500">
        No scheduled jobs available to render Gantt chart. Run optimization or baseline first.
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            {title || schedule.label || 'Production Gantt Timeline'}
          </h3>
          <p className="text-xs text-slate-500">
            Makespan: <span className="font-semibold text-slate-800">{schedule.metrics?.makespanHours}h</span> ·
            Click any job block for timing &amp; cost details
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-navy-700 inline-block" /> Critical
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-royal-600 inline-block" /> High
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-teal-600 inline-block" /> Medium
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-slate-600 inline-block" /> Low
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded border-2 border-red-500 bg-red-100 inline-block" /> Late
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-amber-200 border border-amber-400 inline-block" /> Maint.
          </span>
        </div>
      </div>

      <div className="p-4 overflow-x-auto">
        <div className="min-w-[760px]">
          {/* Time Ruler */}
          <div className="flex items-center mb-2">
            <div className="w-52 shrink-0 pr-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Machine
            </div>
            <div className="flex-1 relative h-6 border-b border-slate-200">
              {ticks.map((t) => (
                <div
                  key={t}
                  style={{ left: `${(t / maxHorizon) * 100}%` }}
                  className="absolute top-0 -translate-x-1/2 text-[11px] font-medium text-slate-500 tabular-nums"
                >
                  {t}h
                </div>
              ))}
            </div>
          </div>

          {/* Machine Rows */}
          <div className="divide-y divide-slate-100">
            {rows.map((row) => (
              <div key={row.machineId} className="flex items-center py-2.5">
                <div className="w-52 shrink-0 pr-3">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-slate-900 truncate">
                      {row.machineId}
                    </span>
                    <span
                      className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${
                        row.status === 'Offline'
                          ? 'bg-red-50 text-red-700'
                          : row.status === 'Maintenance'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {row.status === 'Available' || row.status === 'Running'
                        ? `${row.utilization}%`
                        : row.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 truncate">{row.machineName}</p>
                </div>

                <div className="flex-1 relative h-11 bg-slate-50 rounded-lg border border-slate-200/80 overflow-hidden">
                  {/* Vertical Gridlines */}
                  {ticks.map((t) => (
                    <div
                      key={t}
                      style={{ left: `${(t / maxHorizon) * 100}%` }}
                      className="absolute top-0 bottom-0 w-px bg-slate-200/70"
                    />
                  ))}

                  {/* Maintenance Windows */}
                  {row.maintenanceWindows.map((mw, idx) => {
                    const left = (mw.startHours / maxHorizon) * 100;
                    const width = ((mw.endHours - mw.startHours) / maxHorizon) * 100;
                    return (
                      <div
                        key={`mw-${idx}`}
                        title={`Maintenance: ${mw.startHours}h - ${mw.endHours}h (${mw.reason || 'Scheduled'})`}
                        style={{ left: `${left}%`, width: `${Math.max(1.5, width)}%` }}
                        className="absolute top-1 bottom-1 rounded bg-amber-100/90 border border-dashed border-amber-400 flex items-center justify-center text-[10px] font-medium text-amber-800"
                      >
                        Maint
                      </div>
                    );
                  })}

                  {/* Job Bars */}
                  {row.jobs.map((job) => {
                    const leftPct = (job.startHours / maxHorizon) * 100;
                    const widthPct = Math.max(
                      2.2,
                      ((job.endHours - job.startHours) / maxHorizon) * 100
                    );
                    const colorCls = job.isLate
                      ? 'bg-red-600 text-white border-red-800 ring-1 ring-red-400'
                      : PRIORITY_BAR[job.priority] || PRIORITY_BAR.Medium;

                    return (
                      <button
                        key={job.orderId}
                        type="button"
                        onClick={() => setSelectedJob(job)}
                        title={`${job.orderId} (${job.productName}): ${job.startHours}h → ${job.endHours}h (${job.durationHours}h)`}
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                        className={`absolute top-1.5 bottom-1.5 rounded-md border px-2 text-left flex items-center justify-between gap-1 text-[11px] font-medium shadow-sm hover:brightness-110 transition-all overflow-hidden ${colorCls}`}
                      >
                        <span className="truncate">{job.orderId}</span>
                        <span className="text-[10px] opacity-85 shrink-0 hidden sm:inline tabular-nums">
                          {job.durationHours}h
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Selected Job Inspector */}
      {selectedJob && (
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2.5">
            {selectedJob.isLate ? (
              <AlertCircle className="w-4 h-4 text-red-600" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            )}
            <div>
              <span className="font-semibold text-slate-900">{selectedJob.orderId}</span>
              <span className="text-slate-600"> — {selectedJob.productName}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-slate-600 tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              {selectedJob.startHours}h → {selectedJob.endHours}h ({selectedJob.durationHours}h)
            </span>
            <span>Machine: <strong>{selectedJob.machineId}</strong></span>
            <span>Deadline: <strong>{selectedJob.deadlineHours}h</strong></span>
            <span>
              Tardiness:{' '}
              <strong className={selectedJob.isLate ? 'text-red-600' : 'text-emerald-600'}>
                {selectedJob.tardinessHours}h
              </strong>
            </span>
            <span>Cost: <strong>${selectedJob.operatingCost}</strong></span>
            <span>Energy: <strong>{selectedJob.energyKwh} kWh</strong></span>
          </div>
        </div>
      )}
    </div>
  );
}
