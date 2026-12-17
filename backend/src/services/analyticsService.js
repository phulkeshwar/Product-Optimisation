import { Machine } from '../models/Machine.js';
import { ProductionOrder } from '../models/ProductionOrder.js';
import { ProductionSchedule } from '../models/ProductionSchedule.js';
import { PredictionResult } from '../models/PredictionResult.js';
import { OptimizationRun } from '../models/OptimizationRun.js';

export async function getDashboardData() {
  const [
    orders,
    machines,
    latestOptSchedule,
    latestBaseSchedule,
    latestOptRun,
    latestPredictionCount,
  ] = await Promise.all([
    ProductionOrder.find().sort({ orderCreationDate: 1 }).lean(),
    Machine.find().sort({ machineId: 1 }).lean(),
    ProductionSchedule.findOne({ mode: 'AI_Optimized' }).sort({ createdAt: -1 }).lean(),
    ProductionSchedule.findOne({ mode: 'Baseline' }).sort({ createdAt: -1 }).lean(),
    OptimizationRun.findOne({ runType: 'Optimization' }).sort({ createdAt: -1 }).lean(),
    PredictionResult.countDocuments(),
  ]);

  const now = Date.now();
  const totalOrders = orders.length;
  const activeJobs = orders.filter((o) =>
    ['In Progress', 'Scheduled'].includes(o.status)
  ).length;
  const completedJobs = orders.filter((o) => o.status === 'Completed').length;

  const delayedOrdersList = orders.filter((o) => {
    if (o.status === 'Completed' || o.status === 'Cancelled') return false;
    const deadlineMs = new Date(o.deadline).getTime();
    return o.status === 'Delayed' || deadlineMs < now;
  });
  const delayedJobs = delayedOrdersList.length;

  const totalMachines = machines.length;
  const availableMachinesList = machines.filter((m) =>
    ['Available', 'Running'].includes(m.status)
  );
  const availableMachines = availableMachinesList.length;

  const avgMachineUtilization =
    availableMachinesList.length > 0
      ? Number(
          (
            availableMachinesList.reduce((acc, m) => acc + (m.utilization || 0), 0) /
            availableMachinesList.length
          ).toFixed(1)
        )
      : 0;

  // Predicted production efficiency derived from latest AI_Optimized schedule or order/machine metrics
  let predictedEfficiency = 0;
  if (latestOptSchedule && latestOptSchedule.scheduledJobs?.length > 0) {
    const totalSched =
      latestOptSchedule.scheduledJobs.length +
      (latestOptSchedule.unassignedJobs?.length || 0);
    const onTimeRate =
      totalSched > 0
        ? (latestOptSchedule.metrics.onTimeOrdersCount / totalSched) * 100
        : 0;
    const schedUtil = latestOptSchedule.metrics.averageMachineUtilizationPct || 0;
    predictedEfficiency = Number((0.6 * onTimeRate + 0.4 * schedUtil).toFixed(1));
  } else if (totalOrders > 0) {
    const nonDelayedPct = ((totalOrders - delayedJobs) / totalOrders) * 100;
    predictedEfficiency = Number(
      (0.6 * nonDelayedPct + 0.4 * avgMachineUtilization).toFixed(1)
    );
  }

  // 1. Production output over time (grouped by creation/target date)
  const dayBuckets = new Map();
  for (const o of orders) {
    const d = new Date(o.orderCreationDate || o.createdAt || now);
    const dateKey = d.toISOString().slice(0, 10);
    if (!dayBuckets.has(dateKey)) {
      dayBuckets.set(dateKey, {
        date: dateKey,
        plannedUnits: 0,
        completedUnits: 0,
        orderCount: 0,
      });
    }
    const bucket = dayBuckets.get(dateKey);
    bucket.plannedUnits += o.quantity;
    if (o.status === 'Completed') {
      bucket.completedUnits += o.quantity;
    } else if (o.status === 'In Progress') {
      bucket.completedUnits += Math.round(o.quantity * 0.5);
    }
    bucket.orderCount += 1;
  }
  const productionOutputOverTime = Array.from(dayBuckets.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  // 2. Machine utilization comparison
  const machineUtilizationComparison = machines.map((m) => ({
    machineId: m.machineId,
    name: m.name,
    type: m.type,
    utilization: Number((m.utilization || 0).toFixed(1)),
    status: m.status,
    conditionScore: m.maintenanceInfo?.conditionScore ?? 90,
  }));

  // 3. Production status distribution
  const statusCounts = new Map();
  for (const o of orders) {
    statusCounts.set(o.status, (statusCounts.get(o.status) || 0) + 1);
  }
  const statusDistribution = Array.from(statusCounts.entries()).map(([status, count]) => ({
    status,
    count,
  }));

  // 4. Planned vs actual production time (only recorded actuals from completed/logged orders)
  const plannedVsActualTime = orders
    .filter((o) => o.actualProcessingTime != null)
    .slice(0, 10)
    .map((o) => ({
      orderId: o.orderId,
      productName: o.productName,
      plannedHours: Number(o.estimatedProcessingTime.toFixed(2)),
      actualHours: Number(o.actualProcessingTime.toFixed(2)),
    }));

  // 5. Delayed orders & at-risk severity
  const atRiskOrders = orders
    .filter((o) => !['Completed', 'Cancelled'].includes(o.status))
    .map((o) => {
      const hoursLeft = (new Date(o.deadline).getTime() - now) / 3600000;
      const deficitHours = Number((o.estimatedProcessingTime - hoursLeft).toFixed(1));
      let severity = 'Low';
      if (o.status === 'Delayed' || hoursLeft <= 0 || deficitHours > 4) {
        severity = 'Critical';
      } else if (deficitHours > 0 || hoursLeft < o.estimatedProcessingTime * 1.35) {
        severity = 'High';
      } else if (o.priority === 'Critical' || hoursLeft < 24) {
        severity = 'Medium';
      }
      return {
        orderId: o.orderId,
        productName: o.productName,
        priority: o.priority,
        status: o.status,
        deadline: o.deadline,
        hoursRemaining: Number(hoursLeft.toFixed(1)),
        estimatedHours: o.estimatedProcessingTime,
        deficitHours: Math.max(0, deficitHours),
        severity,
      };
    })
    .filter((item) => item.status === 'Delayed' || item.severity === 'Critical' || item.severity === 'High')
    .sort((a, b) => b.deficitHours - a.deficitHours);

  const severityCounts = ['Critical', 'High', 'Medium', 'Low'].map((sev) => ({
    severity: sev,
    count: atRiskOrders.filter((x) => x.severity === sev).length,
  }));

  const totalUnitsVolume = orders.reduce((sum, o) => sum + (o.quantity || 0), 0);
  const completedWithActual = orders.filter(
    (o) => o.status === 'Completed' && o.actualProcessingTime != null
  );
  const avgVarianceHours =
    completedWithActual.length > 0
      ? Number(
          (
            completedWithActual.reduce(
              (acc, o) => acc + (o.actualProcessingTime - o.estimatedProcessingTime),
              0
            ) / completedWithActual.length
          ).toFixed(2)
        )
      : 0;

  const machineStatusCounts = {
    Running: machines.filter((m) => m.status === 'Running').length,
    Available: machines.filter((m) => m.status === 'Available').length,
    Maintenance: machines.filter((m) => m.status === 'Maintenance').length,
    Offline: machines.filter((m) => m.status === 'Offline').length,
  };

  // Workcenter / machine cell live matrix linking active/next orders to each machine
  const workcenterStatusMatrix = machines.map((m) => {
    const activeOrder =
      orders.find(
        (o) => o.assignedMachineId === m.machineId && o.status === 'In Progress'
      ) ||
      orders.find(
        (o) =>
          o.assignedMachineId === m.machineId &&
          ['Scheduled', 'Delayed'].includes(o.status)
      ) ||
      null;

    const scheduledJob = (latestOptSchedule?.scheduledJobs || []).find(
      (j) => j.machineId === m.machineId
    );

    return {
      machineId: m.machineId,
      name: m.name,
      type: m.type,
      status: m.status,
      utilization: Number((m.utilization || 0).toFixed(1)),
      conditionScore: m.maintenanceInfo?.conditionScore ?? 90,
      processingSpeed: m.processingSpeed,
      energyConsumptionPerHour: m.energyConsumptionPerHour,
      operatingCostPerHour: m.operatingCostPerHour,
      currentOrderId: activeOrder?.orderId || scheduledJob?.orderId || null,
      currentProductName:
        activeOrder?.productName || scheduledJob?.productName || null,
    };
  });

  return {
    kpis: {
      totalOrders,
      totalUnitsVolume,
      activeJobs,
      completedJobs,
      delayedJobs,
      onTimeRatePct:
        totalOrders > 0
          ? Number((((totalOrders - delayedJobs) / totalOrders) * 100).toFixed(1))
          : 100,
      avgVarianceHours,
      totalMachines,
      availableMachines,
      machineStatusCounts,
      avgMachineUtilization,
      predictedEfficiency,
      predictionsLogged: latestPredictionCount,
    },
    charts: {
      productionOutputOverTime,
      machineUtilizationComparison,
      statusDistribution,
      plannedVsActualTime,
      delayedOrdersSeverity: severityCounts,
    },
    workcenterStatusMatrix,
    atRiskOrders,
    latestOptimizationSummary: latestOptSchedule
      ? {
          id: latestOptSchedule._id,
          createdAt: latestOptSchedule.createdAt,
          metrics: latestOptSchedule.metrics,
          baselineMetrics: latestBaseSchedule?.metrics || null,
          comparison: latestOptRun?.comparison || null,
          solverStatus: latestOptSchedule.solverStatus,
          solveTimeSeconds: latestOptSchedule.solveTimeSeconds,
        }
      : null,
  };
}

export async function getReportsData({ startDate, endDate } = {}) {
  const query = {};
  if (startDate || endDate) {
    query.orderCreationDate = {};
    if (startDate) query.orderCreationDate.$gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      query.orderCreationDate.$lte = end;
    }
  }

  const [orders, machines, latestOptSchedule, recentRuns] = await Promise.all([
    ProductionOrder.find(query).sort({ orderCreationDate: -1 }).lean(),
    Machine.find().sort({ machineId: 1 }).lean(),
    ProductionSchedule.findOne({ mode: 'AI_Optimized' }).sort({ createdAt: -1 }).lean(),
    OptimizationRun.find().sort({ createdAt: -1 }).limit(10).lean(),
  ]);

  const now = Date.now();
  const machineById = new Map(machines.map((m) => [m.machineId, m]));
  const machineByType = new Map();
  for (const m of machines) {
    if (!machineByType.has(m.type)) machineByType.set(m.type, m);
  }

  // 1. Production Efficiency Report
  const completedOrders = orders.filter((o) => o.status === 'Completed');
  const delayedOrders = orders.filter(
    (o) =>
      o.status === 'Delayed' ||
      (!['Completed', 'Cancelled'].includes(o.status) &&
        new Date(o.deadline).getTime() < now)
  );
  const totalEstimatedHours = orders.reduce((s, o) => s + o.estimatedProcessingTime, 0);
  const totalActualHours = completedOrders.reduce(
    (s, o) => s + (o.actualProcessingTime ?? o.estimatedProcessingTime),
    0
  );
  const efficiencyRows = orders.map((o) => {
    const actual = o.actualProcessingTime;
    const variance =
      actual != null ? Number((actual - o.estimatedProcessingTime).toFixed(2)) : null;
    return {
      orderId: o.orderId,
      productName: o.productName,
      quantity: o.quantity,
      priority: o.priority,
      status: o.status,
      estimatedHours: o.estimatedProcessingTime,
      actualHours: actual,
      varianceHours: variance,
      deadline: o.deadline,
    };
  });

  // 2. Machine Utilization Report
  const breakdownMap = new Map(
    (latestOptSchedule?.metrics?.machineBreakdown || []).map((b) => [
      b.machine_id || b.machineId,
      b,
    ])
  );
  const machineUtilizationReport = machines.map((m) => {
    const schedInfo = breakdownMap.get(m.machineId);
    return {
      machineId: m.machineId,
      name: m.name,
      type: m.type,
      status: m.status,
      currentUtilizationPct: m.utilization,
      scheduledBusyHours: schedInfo?.busy_hours ?? schedInfo?.busyHours ?? 0,
      scheduledIdleHours: schedInfo?.idle_hours ?? schedInfo?.idleHours ?? 0,
      assignedJobsCount: schedInfo?.assigned_jobs_count ?? schedInfo?.assignedJobsCount ?? 0,
      conditionScore: m.maintenanceInfo?.conditionScore ?? 90,
      processingSpeed: m.processingSpeed,
    };
  });

  // 3. Delayed Orders Report
  const delayedOrdersReport = delayedOrders.map((o) => {
    const hoursOverdue = Number(
      ((now - new Date(o.deadline).getTime()) / 3600000).toFixed(1)
    );
    return {
      orderId: o.orderId,
      productName: o.productName,
      priority: o.priority,
      quantity: o.quantity,
      status: o.status,
      deadline: o.deadline,
      estimatedHours: o.estimatedProcessingTime,
      hoursOverdue: Math.max(0, hoursOverdue),
      assignedMachineId: o.assignedMachineId || 'Unassigned',
    };
  });

  // 4 & 5. Production Cost & Energy Consumption Report
  const costEnergyByOrder = orders.map((o) => {
    const assigned = o.assignedMachineId ? machineById.get(o.assignedMachineId) : null;
    const fallbackType = o.requiredMachines?.[0]
      ? machineByType.get(o.requiredMachines[0])
      : null;
    const refMachine = assigned || fallbackType || machines[0];
    const hours = o.actualProcessingTime ?? o.estimatedProcessingTime;
    const hourlyCost = refMachine?.operatingCostPerHour ?? 65;
    const hourlyKwh = refMachine?.energyConsumptionPerHour ?? 18;

    return {
      orderId: o.orderId,
      productName: o.productName,
      machineId: refMachine?.machineId || 'N/A',
      machineName: refMachine?.name || 'Reference Machine',
      hours: Number(hours.toFixed(2)),
      operatingCost: Number((hours * hourlyCost).toFixed(2)),
      energyKwh: Number((hours * hourlyKwh).toFixed(2)),
      costPerUnit: Number(((hours * hourlyCost) / Math.max(1, o.quantity)).toFixed(2)),
    };
  });

  const totalCost = costEnergyByOrder.reduce((s, r) => s + r.operatingCost, 0);
  const totalEnergyKwh = costEnergyByOrder.reduce((s, r) => s + r.energyKwh, 0);

  const costEnergyByMachine = machines.map((m) => {
    const schedInfo = breakdownMap.get(m.machineId);
    const activeHours =
      schedInfo?.busy_hours ??
      schedInfo?.busyHours ??
      Number(((m.utilization / 100) * 24).toFixed(2));
    return {
      machineId: m.machineId,
      name: m.name,
      type: m.type,
      activeHours,
      operatingCostPerHour: m.operatingCostPerHour,
      energyConsumptionPerHour: m.energyConsumptionPerHour,
      totalOperatingCost: Number((activeHours * m.operatingCostPerHour).toFixed(2)),
      totalEnergyKwh: Number((activeHours * m.energyConsumptionPerHour).toFixed(2)),
    };
  });

  return {
    dateRange: {
      startDate: startDate || null,
      endDate: endDate || null,
    },
    summary: {
      totalOrders: orders.length,
      completedOrders: completedOrders.length,
      delayedOrders: delayedOrders.length,
      onTimeRatePct:
        orders.length > 0
          ? Number((((orders.length - delayedOrders.length) / orders.length) * 100).toFixed(1))
          : 100,
      totalEstimatedHours: Number(totalEstimatedHours.toFixed(2)),
      totalActualCompletedHours: Number(totalActualHours.toFixed(2)),
      totalOperatingCost: Number(totalCost.toFixed(2)),
      totalEnergyKwh: Number(totalEnergyKwh.toFixed(2)),
      optimizationRunsCount: recentRuns.length,
    },
    productionEfficiencyReport: efficiencyRows,
    machineUtilizationReport,
    delayedOrdersReport,
    productionCostReport: {
      byOrder: costEnergyByOrder,
      byMachine: costEnergyByMachine,
    },
    energyConsumptionReport: {
      byOrder: costEnergyByOrder,
      byMachine: costEnergyByMachine,
    },
  };
}
