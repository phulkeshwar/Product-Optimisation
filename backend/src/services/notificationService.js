import { Machine } from '../models/Machine.js';
import { Notification } from '../models/Notification.js';
import { ProductionOrder } from '../models/ProductionOrder.js';

async function upsertAlert({ type, severity, title, message, relatedEntityType, relatedEntityId, dedupKey }) {
  const existing = await Notification.findOne({ dedupKey, isRead: false });
  if (existing) {
    existing.severity = severity;
    existing.title = title;
    existing.message = message;
    await existing.save();
    return existing;
  }
  return Notification.create({
    type,
    severity,
    title,
    message,
    relatedEntityType,
    relatedEntityId,
    dedupKey,
    isRead: false,
  });
}

export async function evaluateSystemAlerts({
  lowUtilThreshold = 40,
  maintThreshold = 70,
} = {}) {
  const [orders, machines] = await Promise.all([
    ProductionOrder.find({ status: { $nin: ['Completed', 'Cancelled'] } }),
    Machine.find(),
  ]);

  const now = Date.now();
  const createdOrUpdated = [];

  for (const order of orders) {
    const hoursLeft = (new Date(order.deadline).getTime() - now) / 3600000;
    if (order.status === 'Delayed' || hoursLeft < order.estimatedProcessingTime) {
      const severity = hoursLeft <= 0 || order.priority === 'Critical' ? 'critical' : 'warning';
      createdOrUpdated.push(
        await upsertAlert({
          type: 'DELAY_RISK',
          severity,
          title: `Deadline Risk: ${order.orderId}`,
          message: `${order.productName} (${order.priority}) has ${Math.max(0, hoursLeft).toFixed(1)}h until deadline with ${order.estimatedProcessingTime}h estimated processing.`,
          relatedEntityType: 'ProductionOrder',
          relatedEntityId: order.orderId,
          dedupKey: `delay:${order.orderId}`,
        })
      );
    }
  }

  for (const m of machines) {
    if (m.status === 'Offline') {
      createdOrUpdated.push(
        await upsertAlert({
          type: 'MACHINE_BREAKDOWN',
          severity: 'critical',
          title: `Machine Offline: ${m.machineId}`,
          message: `${m.name} (${m.type}) is Offline and unavailable for scheduling.`,
          relatedEntityType: 'Machine',
          relatedEntityId: m.machineId,
          dedupKey: `offline:${m.machineId}`,
        })
      );
    }

    const cond = m.maintenanceInfo?.conditionScore ?? 100;
    if (m.status === 'Maintenance' || cond < maintThreshold) {
      createdOrUpdated.push(
        await upsertAlert({
          type: 'MAINTENANCE_REQUIRED',
          severity: cond < 60 ? 'critical' : 'warning',
          title: `Maintenance Alert: ${m.machineId}`,
          message: `${m.name} condition score is ${cond}/100 (status: ${m.status}).`,
          relatedEntityType: 'Machine',
          relatedEntityId: m.machineId,
          dedupKey: `maint:${m.machineId}`,
        })
      );
    }

    if (
      (m.status === 'Available' || m.status === 'Running') &&
      m.utilization < lowUtilThreshold
    ) {
      createdOrUpdated.push(
        await upsertAlert({
          type: 'LOW_UTILIZATION',
          severity: 'info',
          title: `Low Utilization: ${m.machineId}`,
          message: `${m.name} utilization is ${m.utilization}% (below ${lowUtilThreshold}% target).`,
          relatedEntityType: 'Machine',
          relatedEntityId: m.machineId,
          dedupKey: `lowutil:${m.machineId}`,
        })
      );
    }
  }

  return createdOrUpdated;
}

export async function emitOptimizationNotification({ makespanHours, lateOrdersCount, solverStatus }) {
  return Notification.create({
    type: 'OPTIMIZATION_COMPLETE',
    severity: 'success',
    title: 'AI Schedule Optimization Completed',
    message: `OR-Tools CP-SAT (${solverStatus}) generated schedule: ${makespanHours}h makespan, ${lateOrdersCount} late order(s).`,
    relatedEntityType: 'OptimizationRun',
    relatedEntityId: null,
    dedupKey: null,
    isRead: false,
  });
}
