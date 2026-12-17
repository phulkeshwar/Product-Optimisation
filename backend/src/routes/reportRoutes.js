import express from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { getReportsData } from '../services/analyticsService.js';

const router = express.Router();

function toCsv(rows) {
  if (!rows || rows.length === 0) return 'No data available\n';
  const headers = Object.keys(rows[0]);
  const escapeCell = (val) => {
    const s = val == null ? '' : String(val);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(headers.map((h) => escapeCell(r[h])).join(','));
  }
  return lines.join('\n');
}

router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { startDate, endDate } = req.query;
    if (startDate && endDate && new Date(startDate) > new Date(endDate)) {
      return res.status(400).json({ error: 'Start date cannot be after end date.' });
    }
    const reports = await getReportsData({ startDate, endDate });
    res.json(reports);
  })
);

router.get(
  '/export',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { reportType = 'efficiency', startDate, endDate } = req.query;
    const reports = await getReportsData({ startDate, endDate });

    let rows = [];
    let filename = 'optifactory-report.csv';
    switch (reportType) {
      case 'utilization':
        rows = reports.machineUtilizationReport;
        filename = 'machine-utilization-report.csv';
        break;
      case 'delayed':
        rows = reports.delayedOrdersReport;
        filename = 'delayed-orders-report.csv';
        break;
      case 'cost':
        rows = reports.productionCostReport.byOrder;
        filename = 'production-cost-report.csv';
        break;
      case 'energy':
        rows = reports.energyConsumptionReport.byMachine;
        filename = 'energy-consumption-report.csv';
        break;
      default:
        rows = reports.productionEfficiencyReport;
        filename = 'production-efficiency-report.csv';
    }

    const csv = toCsv(rows);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  })
);

export default router;
