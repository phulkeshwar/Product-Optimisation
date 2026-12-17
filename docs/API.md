# OptiFactory AI — API Documentation

## Backend REST API (`http://localhost:5000/api`)

All routes except `/api/health`, `/api/auth/login`, and `/api/auth/register` require `Authorization: Bearer <jwt_token>`.

### System & Auth
- `GET /api/health` — Returns backend, MongoDB, and Python AI service health status.
- `POST /api/auth/login` — Authenticates user (`{ email, password }`) and returns `{ token, user }`.
- `POST /api/auth/register` — Registers a new user account.
- `GET /api/auth/me` — Returns current authenticated user.
- `PUT /api/auth/settings` — Updates manager name, solver weights, and alert thresholds.
- `POST /api/system/reseed` — Resets and seeds the default 16-order / 7-machine demo dataset.

### Dashboard
- `GET /api/dashboard` — Returns live KPIs, 5 chart datasets, and at-risk orders computed from MongoDB.

### Production Orders
- `GET /api/orders?search=&priority=&status=` — Lists filtered production orders.
- `GET /api/orders/:id` — Retrieves single order by MongoDB `_id` or `orderId`.
- `POST /api/orders` — Creates a validated production order.
- `PUT /api/orders/:id` — Updates an existing production order.
- `DELETE /api/orders/:id` — Deletes a production order.

### Machine Management
- `GET /api/machines?status=&type=&search=` — Lists machines.
- `GET /api/machines/:id` — Retrieves machine details.
- `POST /api/machines` — Registers a new machine.
- `PUT /api/machines/:id` — Updates machine specifications/maintenance info.
- `PATCH /api/machines/:id/status` — Updates availability (`Available`, `Running`, `Maintenance`, `Offline`).
- `DELETE /api/machines/:id` — Deletes a machine.

### AI Predictions
- `GET /api/predictions/model-info` — Returns ML model training metrics (R², MAE, RMSE) & synthetic dataset disclosure.
- `GET /api/predictions` — Lists saved `PredictionResult` records.
- `POST /api/predictions/predict` — Runs ML duration & delay-risk prediction and saves result to MongoDB.

### Production Optimization
- `GET /api/optimization/latest` — Returns latest Baseline & AI Optimized schedules and comparison metrics.
- `GET /api/optimization/history` — Returns recent `OptimizationRun` records.
- `POST /api/optimization/baseline` — Runs Mode 1 deterministic baseline (`EDD` or `FIFO`).
- `POST /api/optimization/run` — Runs Mode 1 Baseline vs Mode 2 OR-Tools CP-SAT optimization and persists results.

### What-If Simulation
- `POST /api/simulation/run` — Runs OR-Tools CP-SAT against mutated scenario parameters (`unavailableMachineIds`, `maintenanceAdditions`, `speedOverrides`, `quantityOverrides`, `deadlineOverridesHours`, `urgentOrders`) without modifying live orders/machines.
- `GET /api/simulation/history` — Lists saved simulation runs.

### Reports & Notifications
- `GET /api/reports?startDate=&endDate=` — Returns Efficiency, Machine Utilization, Delayed Orders, Production Cost, and Energy Consumption reports.
- `GET /api/reports/export?reportType=efficiency|utilization|delayed|cost|energy` — Streams downloadable CSV file.
- `GET /api/notifications?refresh=true` — Lists alerts and optionally re-evaluates live conditions.
- `POST /api/notifications/evaluate` — Runs alert evaluation rules.
- `PATCH /api/notifications/:id/read` — Marks single alert read.
- `PATCH /api/notifications/read-all` — Marks all alerts read.

---

## Python FastAPI AI Service (`http://127.0.0.1:8000`)
- `GET /health` — Service & loaded model check.
- `GET /model-info` — Model evaluation metrics & synthetic dataset metadata.
- `POST /predict` — Single job duration + uncertainty interval + delay risk prediction.
- `POST /predict/batch` — Batch job duration predictions.
- `POST /baseline` — Deterministic `FIFO` / `EDD` baseline scheduler.
- `POST /optimize` — Runs both Baseline and Google OR-Tools CP-SAT scheduler with ML-predicted durations.
- `POST /simulate` — Runs Original vs Mutated Scenario CP-SAT optimization and returns measurable deltas.
