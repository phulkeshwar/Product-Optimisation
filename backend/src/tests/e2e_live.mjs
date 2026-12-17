import assert from 'node:assert/strict';

const BASE = 'http://127.0.0.1:5000/api';

async function req(path, { method = 'GET', token = null, body = null } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, data: json };
}

async function waitForHealth() {
  for (let i = 0; i < 20; i++) {
    try {
      const h = await req('/health');
      if (h.status === 200 && h.data.database?.connected && h.data.aiService?.status === 'ok') {
        return h.data;
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error('Services did not become healthy in time.');
}

function assertNoOverlaps(scheduledJobs) {
  const byMachine = new Map();
  for (const j of scheduledJobs) {
    if (!byMachine.has(j.machineId)) byMachine.set(j.machineId, []);
    byMachine.get(j.machineId).push(j);
  }
  for (const [mId, list] of byMachine.entries()) {
    list.sort((a, b) => a.startHours - b.startHours);
    for (let i = 0; i < list.length - 1; i++) {
      assert.ok(
        list[i].endHours <= list[i + 1].startHours + 0.02,
        `Overlap on ${mId}: ${list[i].orderId} ends ${list[i].endHours}, ${list[i + 1].orderId} starts ${list[i + 1].startHours}`
      );
    }
  }
}

async function run() {
  const health = await waitForHealth();
  console.log('1. Health OK:', JSON.stringify(health));

  const login = await req('/auth/login', {
    method: 'POST',
    body: { email: 'manager@optifactory.ai', password: 'OptiDemo2026!' },
  });
  assert.equal(login.status, 200);
  const token = login.data.token;

  // Scenario 1: Create a new production order
  const ord = await req('/orders', {
    method: 'POST',
    token,
    body: {
      orderId: 'ORD-E2E-100',
      productName: 'E2E Turbine Casing',
      productType: 'Aerospace Bracket',
      quantity: 120,
      priority: 'Critical',
      deadline: new Date(Date.now() + 14 * 3600000).toISOString(),
      estimatedProcessingTime: 4.5,
      complexity: 4,
      requiredMachines: ['CNC Milling'],
    },
  });
  assert.equal(ord.status, 201);
  console.log('2. Scenario 1 passed: Created order', ord.data.order.orderId);

  // Scenario 2: Add a new machine
  const mach = await req('/machines', {
    method: 'POST',
    token,
    body: {
      machineId: 'M-CNC-E2E',
      name: 'Okuma MU-5000V',
      type: 'CNC Milling',
      capabilities: ['Aerospace Bracket', 'Hydraulic Valve'],
      status: 'Available',
      processingSpeed: 1.25,
      operatingCostPerHour: 88,
      energyConsumptionPerHour: 22,
    },
  });
  assert.equal(mach.status, 201);
  console.log('3. Scenario 2 passed: Added machine', mach.data.machine.machineId);

  // Scenario 3: Generate AI processing-time prediction
  const pred = await req('/predictions/predict', {
    method: 'POST',
    token,
    body: {
      orderId: 'ORD-E2E-100',
      machineType: 'CNC Milling',
      productType: 'Aerospace Bracket',
      quantity: 120,
      processingSpeed: 1.25,
      jobComplexity: 4,
      historicalProcessingTime: 4.5,
      machineUtilization: 72,
      maintenanceCondition: 90,
      deadlineHours: 14,
    },
  });
  assert.equal(pred.status, 201);
  assert.ok(pred.data.prediction.predictedProcessingTime > 0);
  console.log(
    '4. Scenario 3 passed: ML prediction =',
    pred.data.prediction.predictedProcessingTime,
    'h, risk =',
    pred.data.prediction.delayRisk
  );

  // Scenario 4, 5, 6: Run baseline, run optimized, compare both
  const baseOnly = await req('/optimization/baseline', {
    method: 'POST',
    token,
    body: { strategy: 'FIFO' },
  });
  assert.equal(baseOnly.status, 201);

  const opt1 = await req('/optimization/run', {
    method: 'POST',
    token,
    body: { baselineStrategy: 'FIFO', useMlPredictions: true },
  });
  assert.equal(opt1.status, 201);
  assert.ok(['OPTIMAL', 'FEASIBLE'].includes(opt1.data.optimized.solverStatus));
  assertNoOverlaps(opt1.data.optimized.scheduledJobs);
  console.log(
    '5. Scenarios 4-6 passed: Baseline makespan =',
    opt1.data.baseline.metrics.makespanHours,
    'h vs AI Optimized makespan =',
    opt1.data.optimized.metrics.makespanHours,
    'h | Tardiness delta =',
    opt1.data.comparison.tardinessDeltaHours
  );

  // Scenario 7, 8, 9: Make one machine unavailable, re-run optimizer, verify availability & no overlaps
  const offRes = await req('/machines/M-CNC-01/status', {
    method: 'PATCH',
    token,
    body: { status: 'Offline', notes: 'E2E breakdown test' },
  });
  assert.equal(offRes.status, 200);

  const opt2 = await req('/optimization/run', {
    method: 'POST',
    token,
    body: { baselineStrategy: 'EDD', useMlPredictions: true },
  });
  assert.equal(opt2.status, 201);
  const scheduledAfter = opt2.data.optimized.scheduledJobs;
  assert.ok(
    scheduledAfter.every((j) => j.machineId !== 'M-CNC-01' && j.machineId !== 'M-QC-01'),
    'Offline/Maintenance machines must not receive jobs!'
  );
  assertNoOverlaps(scheduledAfter);
  console.log('6. Scenarios 7-9 passed: M-CNC-01 excluded, zero overlaps verified.');

  // What-If Simulation check
  const sim = await req('/simulation/run', {
    method: 'POST',
    token,
    body: {
      scenario: {
        unavailableMachineIds: ['M-CNC-E2E'],
        urgentOrders: [
          {
            orderId: 'URG-E2E',
            productName: 'Urgent Bracket',
            productType: 'Aerospace Bracket',
            quantity: 40,
            priority: 'Critical',
            deadlineHours: 6,
            estimatedProcessingTime: 2.5,
            requiredMachines: ['CNC Milling'],
          },
        ],
      },
    },
  });
  assert.equal(sim.status, 201);
  assertNoOverlaps(sim.data.modified.scheduledJobs);
  console.log('7. What-If Simulation passed: impact delta =', JSON.stringify(sim.data.impact));

  // Scenario 10: Generate production report + CSV export
  const rep = await req('/reports', { token });
  assert.equal(rep.status, 200);
  assert.ok(rep.data.productionEfficiencyReport.length >= 17);

  const csvRes = await fetch(`${BASE}/reports/export?reportType=cost`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(csvRes.status, 200);
  const csvText = await csvRes.text();
  assert.ok(csvText.includes('operatingCost'));
  console.log('8. Scenario 10 passed: Production report & CSV export verified.');

  // Restore clean seeded state for user demo
  const reseed = await req('/system/reseed', { method: 'POST', token });
  assert.equal(reseed.status, 200);
  await req('/optimization/run', {
    method: 'POST',
    token,
    body: { baselineStrategy: 'EDD', useMlPredictions: true },
  });
  console.log('9. Restored clean demo seed + initial optimization schedule.');
}

run().catch((err) => {
  console.error('E2E FAILED:', err);
  process.exit(1);
});
