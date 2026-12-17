import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { connectDB, disconnectDB } from '../config/db.js';
import { createApp } from '../app.js';
import { seedDatabase } from '../seed/seedData.js';

let app;
let token;

test.before(async () => {
  await connectDB({ forceMemory: true });
  await seedDatabase({ forceReset: true });
  app = createApp();
});

test.after(async () => {
  await disconnectDB();
});

test('Auth: demo login succeeds and rejects bad password', async () => {
  const bad = await request(app)
    .post('/api/auth/login')
    .send({ email: 'manager@optifactory.ai', password: 'wrong' });
  assert.equal(bad.status, 401);

  const res = await request(app)
    .post('/api/auth/login')
    .send({ email: 'manager@optifactory.ai', password: 'OptiDemo2026!' });
  assert.equal(res.status, 200);
  assert.ok(res.body.token);
  assert.equal(res.body.user.email, 'manager@optifactory.ai');
  token = res.body.token;
});

test('Orders: seeded >= 15 orders, CRUD and validation work', async () => {
  const listRes = await request(app)
    .get('/api/orders')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(listRes.status, 200);
  assert.ok(listRes.body.orders.length >= 15);

  const badCreate = await request(app)
    .post('/api/orders')
    .set('Authorization', `Bearer ${token}`)
    .send({ orderId: '', productName: 'Test' });
  assert.equal(badCreate.status, 400);

  const created = await request(app)
    .post('/api/orders')
    .set('Authorization', `Bearer ${token}`)
    .send({
      orderId: 'ORD-TEST-999',
      productName: 'Test Titanium Flange',
      productType: 'Aerospace Bracket',
      quantity: 50,
      priority: 'High',
      deadline: new Date(Date.now() + 24 * 3600000).toISOString(),
      estimatedProcessingTime: 3.5,
      requiredMachines: ['CNC Milling'],
    });
  assert.equal(created.status, 201);
  assert.equal(created.body.order.orderId, 'ORD-TEST-999');

  const updated = await request(app)
    .put('/api/orders/ORD-TEST-999')
    .set('Authorization', `Bearer ${token}`)
    .send({ priority: 'Critical' });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.order.priority, 'Critical');

  const del = await request(app)
    .delete('/api/orders/ORD-TEST-999')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(del.status, 200);
});

test('Machines: seeded >= 6 machines, add and status toggle work', async () => {
  const res = await request(app)
    .get('/api/machines')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(res.status, 200);
  assert.ok(res.body.machines.length >= 6);

  const created = await request(app)
    .post('/api/machines')
    .set('Authorization', `Bearer ${token}`)
    .send({
      machineId: 'M-TEST-01',
      name: 'Okuma Genos M560',
      type: 'CNC Milling',
      capabilities: ['Aerospace Bracket'],
      status: 'Available',
      processingSpeed: 1.2,
      operatingCostPerHour: 80,
      energyConsumptionPerHour: 20,
    });
  assert.equal(created.status, 201);

  const statusRes = await request(app)
    .patch('/api/machines/M-TEST-01/status')
    .set('Authorization', `Bearer ${token}`)
    .send({ status: 'Offline', notes: 'Test breakdown' });
  assert.equal(statusRes.status, 200);
  assert.equal(statusRes.body.machine.status, 'Offline');

  await request(app)
    .delete('/api/machines/M-TEST-01')
    .set('Authorization', `Bearer ${token}`);
});

test('Dashboard, Reports, CSV export, and Notifications compute from DB', async () => {
  const dash = await request(app)
    .get('/api/dashboard')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(dash.status, 200);
  assert.equal(dash.body.kpis.totalOrders, 17);
  assert.equal(dash.body.kpis.totalMachines, 7);
  assert.ok(dash.body.charts.machineUtilizationComparison.length === 7);
  assert.equal(dash.body.charts.plannedVsActualTime.length, 4);
  assert.equal(dash.body.workcenterStatusMatrix.length, 7);

  const reports = await request(app)
    .get('/api/reports')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(reports.status, 200);
  assert.ok(reports.body.productionEfficiencyReport.length === 17);

  const badRange = await request(app)
    .get('/api/reports?startDate=2026-12-20&endDate=2026-12-01')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(badRange.status, 400);

  const csvRes = await request(app)
    .get('/api/reports/export?reportType=utilization')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(csvRes.status, 200);
  assert.match(csvRes.headers['content-type'], /text\/csv/);
  assert.ok(csvRes.text.includes('machineId'));

  const notifRes = await request(app)
    .get('/api/notifications?refresh=true')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(notifRes.status, 200);
  assert.ok(notifRes.body.notifications.length > 0);
});
