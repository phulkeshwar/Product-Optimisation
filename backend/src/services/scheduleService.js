import { Machine } from '../models/Machine.js';
import { OptimizationRun } from '../models/OptimizationRun.js';
import { ProductionOrder } from '../models/ProductionOrder.js';
import { ProductionSchedule } from '../models/ProductionSchedule.js';
import { aiClient } from './aiClient.js';
import { emitOptimizationNotification, evaluateSystemAlerts } from './notificationService.js';

function mapOrderToJobInput(order, refNowMs) {
  const deadlineMs = new Date(order.deadline).getTime();
  const createdMs = new Date(order.orderCreationDate || order.createdAt || refNowMs).getTime();
  const deadlineHours = Math.max(0.5, (deadlineMs - refNowMs) / 3600000);
  const createdAtHours = (createdMs - refNowMs) / 3600000;

  return {
    order_id: order.orderId,
    product_name: order.productName,
    product_type: order.productType || 'Aerospace Bracket',
    quantity: order.quantity,
    priority: order.priority || 'Medium',
    created_at_hours: Number(createdAtHours.toFixed(2)),
    deadline_hours: Number(deadlineHours.toFixed(2)),
    estimated_processing_time: order.estimatedProcessingTime,
    complexity: order.complexity || 3,
    required_machines: order.requiredMachines || [],
    dependencies: order.dependencies || [],
  };
}

function mapMachineToInput(machine) {
  return {
    machine_id: machine.machineId,
    name: machine.name,
    type: machine.type,
    capabilities: machine.capabilities || [],
    status: machine.status,
    processing_speed: machine.processingSpeed,
    operating_cost_per_hour: machine.operatingCostPerHour,
    energy_consumption_per_hour: machine.energyConsumptionPerHour,
    utilization: machine.utilization || 0,
    maintenance_condition: machine.maintenanceInfo?.conditionScore ?? 90,
    maintenance_windows: (machine.maintenanceInfo?.maintenanceWindows || []).map((w) => ({
      start_hours: w.startHours,
      end_hours: w.endHours,
      reason: w.reason || 'Scheduled Maintenance',
    })),
  };
}

function normalizeScheduleResult(raw, mode, label, userId) {
  const metrics = raw.metrics || {};
  return {
    mode,
    label,
    solverStatus: raw.solver_status,
    solveTimeSeconds: raw.solve_time_seconds,
    scheduledJobs: (raw.scheduled_jobs || []).map((j) => ({
      orderId: j.order_id,
      productName: j.product_name,
      productType: j.product_type,
      quantity: j.quantity,
      priority: j.priority,
      machineId: j.machine_id,
      machineName: j.machine_name,
      machineType: j.machine_type,
      startHours: j.start_hours,
      endHours: j.end_hours,
      durationHours: j.duration_hours,
      deadlineHours: j.deadline_hours,
      tardinessHours: j.tardiness_hours,
      isLate: j.is_late,
      predictedDelayStatus: j.predicted_delay_status,
      operatingCost: j.operating_cost,
      energyKwh: j.energy_kwh,
    })),
    unassignedJobs: raw.unassigned_jobs || [],
    metrics: {
      makespanHours: metrics.makespan_hours ?? 0,
      totalProcessingHours: metrics.total_processing_hours ?? 0,
      totalTardinessHours: metrics.total_tardiness_hours ?? 0,
      lateOrdersCount: metrics.late_orders_count ?? 0,
      onTimeOrdersCount: metrics.on_time_orders_count ?? 0,
      averageMachineUtilizationPct: metrics.average_machine_utilization_pct ?? 0,
      estimatedOperatingCost: metrics.estimated_operating_cost ?? 0,
      estimatedEnergyKwh: metrics.estimated_energy_kwh ?? 0,
      machineBreakdown: metrics.machine_breakdown || [],
    },
    explainability: raw.explainability || {},
    createdBy: userId || null,
  };
}

export async function loadActiveSchedulingPayload() {
  const [orders, machines] = await Promise.all([
    ProductionOrder.find({ status: { $nin: ['Completed', 'Cancelled'] } }).sort({
      deadline: 1,
    }),
    Machine.find().sort({ machineId: 1 }),
  ]);
  const refNowMs = Date.now();
  return {
    orders,
    machines,
    jobsPayload: orders.map((o) => mapOrderToJobInput(o, refNowMs)),
    machinesPayload: machines.map(mapMachineToInput),
  };
}

export async function executeBaselineOnly({ strategy = 'EDD', userId = null } = {}) {
  const { jobsPayload, machinesPayload } = await loadActiveSchedulingPayload();
  const raw = await aiClient.runBaseline({
    jobs: jobsPayload,
    machines: machinesPayload,
    baseline_strategy: strategy,
    use_ml_predictions: false,
  });
  const doc = await ProductionSchedule.create(
    normalizeScheduleResult(raw, 'Baseline', `Baseline (${strategy})`, userId)
  );
  return doc;
}

export async function executeOptimization({
  baselineStrategy = 'EDD',
  useMlPredictions = true,
  weights = {},
  timeLimitSeconds = 10,
  applyToDatabase = true,
  userId = null,
} = {}) {
  const { jobsPayload, machinesPayload } = await loadActiveSchedulingPayload();

  const raw = await aiClient.runOptimize({
    jobs: jobsPayload,
    machines: machinesPayload,
    baseline_strategy: baselineStrategy,
    use_ml_predictions: useMlPredictions,
    weights: {
      makespan_weight: weights.makespanWeight ?? 10,
      tardiness_weight: weights.tardinessWeight ?? 25,
      cost_weight: weights.costWeight ?? 1,
    },
    time_limit_seconds: timeLimitSeconds,
  });

  const [baselineDoc, optimizedDoc] = await Promise.all([
    ProductionSchedule.create(
      normalizeScheduleResult(
        raw.baseline,
        'Baseline',
        `Baseline (${baselineStrategy})`,
        userId
      )
    ),
    ProductionSchedule.create(
      normalizeScheduleResult(
        raw.optimized,
        'AI_Optimized',
        'AI Optimized (OR-Tools CP-SAT)',
        userId
      )
    ),
  ]);

  const comparison = {
    makespanDeltaHours: raw.comparison.makespan_delta_hours,
    tardinessDeltaHours: raw.comparison.tardiness_delta_hours,
    lateOrdersDelta: raw.comparison.late_orders_delta,
    utilizationDeltaPct: raw.comparison.utilization_delta_pct,
    costDelta: raw.comparison.cost_delta,
    energyDeltaKwh: raw.comparison.energy_delta_kwh,
  };

  const runDoc = await OptimizationRun.create({
    runType: 'Optimization',
    baselineStrategy,
    baselineScheduleId: baselineDoc._id,
    optimizedScheduleId: optimizedDoc._id,
    comparison,
    weights,
    createdBy: userId || null,
  });

  if (applyToDatabase) {
    // Sync machine utilization and order machine assignments from the optimized schedule
    const machineBreakdown = optimizedDoc.metrics.machineBreakdown || [];
    await Promise.all(
      machineBreakdown.map((mb) =>
        Machine.updateOne(
          { machineId: mb.machine_id },
          { $set: { utilization: mb.utilization_pct } }
        )
      )
    );

    await Promise.all([
      ...optimizedDoc.scheduledJobs.map((sj) =>
        ProductionOrder.updateOne(
          { orderId: sj.orderId, status: { $in: ['Pending', 'Scheduled', 'Delayed'] } },
          {
            $set: {
              assignedMachineId: sj.machineId,
              status: sj.isLate ? 'Delayed' : 'Scheduled',
            },
          }
        )
      ),
      ...(optimizedDoc.unassignedJobs || []).map((uj) =>
        ProductionOrder.updateOne(
          { orderId: uj.order_id, status: { $in: ['Pending', 'Scheduled', 'Delayed'] } },
          {
            $set: {
              assignedMachineId: null,
              status: 'Delayed',
            },
          }
        )
      ),
    ]);
  }

  await emitOptimizationNotification({
    makespanHours: optimizedDoc.metrics.makespanHours,
    lateOrdersCount: optimizedDoc.metrics.lateOrdersCount,
    solverStatus: optimizedDoc.solverStatus,
  });
  await evaluateSystemAlerts();

  return {
    runId: runDoc._id,
    baseline: baselineDoc,
    optimized: optimizedDoc,
    comparison,
  };
}

export async function executeSimulation({ scenario, weights = {}, userId = null } = {}) {
  const { jobsPayload, machinesPayload } = await loadActiveSchedulingPayload();

  const normalizedScenario = {
    unavailable_machine_ids: scenario.unavailableMachineIds || [],
    maintenance_additions: (scenario.maintenanceAdditions || []).map((m) => ({
      machine_id: m.machineId,
      start_hours: Number(m.startHours),
      end_hours: Number(m.endHours),
      reason: m.reason || 'Simulated Maintenance',
    })),
    speed_overrides: scenario.speedOverrides || {},
    quantity_overrides: scenario.quantityOverrides || {},
    deadline_overrides_hours: scenario.deadlineOverridesHours || {},
    urgent_orders: (scenario.urgentOrders || []).map((u, idx) => ({
      order_id: u.orderId || `SIM-URG-${idx + 1}`,
      product_name: u.productName || 'Urgent Prototype Assembly',
      product_type: u.productType || 'Aerospace Bracket',
      quantity: Number(u.quantity || 50),
      priority: u.priority || 'Critical',
      created_at_hours: 0,
      deadline_hours: Number(u.deadlineHours || 8),
      estimated_processing_time: Number(u.estimatedProcessingTime || 3.5),
      complexity: Number(u.complexity || 4),
      required_machines: u.requiredMachines || ['CNC Milling'],
      dependencies: u.dependencies || [],
    })),
  };

  const raw = await aiClient.runSimulate({
    jobs: jobsPayload,
    machines: machinesPayload,
    scenario: normalizedScenario,
    weights: {
      makespan_weight: weights.makespanWeight ?? 10,
      tardiness_weight: weights.tardinessWeight ?? 25,
      cost_weight: weights.costWeight ?? 1,
    },
    time_limit_seconds: 10,
  });

  const [origDoc, modDoc] = await Promise.all([
    ProductionSchedule.create(
      normalizeScheduleResult(raw.original, 'Simulation', 'Simulation Baseline (Current)', userId)
    ),
    ProductionSchedule.create(
      normalizeScheduleResult(raw.modified, 'Simulation', 'Simulation Modified Scenario', userId)
    ),
  ]);

  const impact = {
    makespanDeltaHours: raw.impact.makespan_delta_hours,
    tardinessDeltaHours: raw.impact.tardiness_delta_hours,
    lateOrdersDelta: raw.impact.late_orders_delta,
    utilizationDeltaPct: raw.impact.utilization_delta_pct,
    costDelta: raw.impact.cost_delta,
    energyDeltaKwh: raw.impact.energy_delta_kwh,
  };

  const runDoc = await OptimizationRun.create({
    runType: 'Simulation',
    baselineStrategy: 'CP-SAT Original',
    baselineScheduleId: origDoc._id,
    optimizedScheduleId: modDoc._id,
    comparison: impact,
    scenarioDetails: scenario,
    weights,
    createdBy: userId || null,
  });

  return {
    runId: runDoc._id,
    original: origDoc,
    modified: modDoc,
    impact,
  };
}
