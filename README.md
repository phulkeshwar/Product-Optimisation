# OptiFactory AI

**Intelligent Production. Optimized Performance.**

OptiFactory AI is a full-stack enterprise manufacturing scheduling and optimization prototype combining React, Node.js/Express, MongoDB, Scikit-learn/XGBoost processing-time prediction, and a Google OR-Tools CP-SAT constraint-programming scheduler.

---

## 1. System Architecture

OptiFactory AI uses a decoupled three-tier architecture:

```
┌───────────────────────────┐      REST / JSON       ┌─────────────────────────────┐
│  React + Vite Frontend    │ ◄────────────────────► │  Node.js + Express Backend  │
│  Tailwind CSS + Recharts  │       (Port 5000)      │  Mongoose ODM + JWT Auth    │
│       (Port 5173)         │                        └──────────────┬──────────────┘
└───────────────────────────┘                                       │
                                                      HTTP / JSON   │   MongoDB
                                                      (Port 8000)   │   (or local
                                                                    ▼    MemoryServer)
┌───────────────────────────────────────────────────────────────────┴──────────────┐
│  Python FastAPI AI & Optimization Service (Port 8000)                            │
│  • ML Module: XGBoost & RandomForest Regressor (Processing Time & Delay Risk)    │
│  • Optimization Engine: Google OR-Tools CP-SAT + Baseline FIFO/EDD Schedulers    │
└──────────────────────────────────────────────────────────────────────────────────┘
```

## 2. Technologies Used

- **Frontend:** React 18, Vite, Tailwind CSS, Recharts, Lucide React, React Router
- **Backend:** Node.js, Express.js, Mongoose, JWT (`jsonwebtoken`), `bcryptjs`, `mongodb-memory-server` (automatic fallback when local `mongod` is not running)
- **AI / ML & Optimization:** Python 3.12, FastAPI, Uvicorn, Pandas, NumPy, Scikit-learn, XGBoost, Google OR-Tools CP-SAT
- **Testing:** `pytest` (Python AI service), Node built-in test runner + `supertest` (Backend API)

## 3. Folder Structure

```
ProductOptimisation/
├── ai-service/        # FastAPI service, synthetic dataset generator, ML trainer, OR-Tools optimizer
├── backend/           # Express REST API, Mongoose schemas, analytics, notifications, seed script
├── frontend/          # React + Vite industrial SaaS dashboard
├── docs/API.md        # Detailed API reference
├── .env.example       # Root environment variable template
└── start-all.ps1      # One-command Windows PowerShell launcher
```

## 4. Installation & Setup

### Prerequisites
- Node.js 20+ and npm
- Python 3.12 (configured in `ai-service/.venv`)
- MongoDB (optional — if `mongodb://127.0.0.1:27017` is not running, the backend automatically starts a local `mongodb-memory-server` instance in development mode)

### Step-by-Step Installation
```powershell
# 1. Install Backend & Frontend dependencies
cd backend; npm install
cd ..\frontend; npm install

# 2. Setup Python AI Service virtual environment & train ML model
cd ..\ai-service
uv venv .venv --python 3.12
uv pip install --python .venv\Scripts\python.exe -r requirements.txt
.venv\Scripts\python.exe -m app.ml.generate_data
.venv\Scripts\python.exe -m app.ml.train_model
```

## 5. Running the Application

### Single-Command Startup (Recommended on Windows)
```powershell
.\start-all.ps1
```

### Or Run Each Service Manually
1. **Python FastAPI AI Service (Port 8000):**
   ```powershell
   cd ai-service
   .venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000
   ```
2. **Node.js Backend (Port 5000):**
   ```powershell
   cd backend
   npm start
   ```
3. **React Frontend (Port 5173):**
   ```powershell
   cd frontend
   npm run dev
   ```

Open **http://localhost:5173** and log in with the seeded demo account:
- **Email:** `manager@optifactory.ai`
- **Password:** `OptiDemo2026!`

## 6. How the ML Prediction Module Works

- **Synthetic Training Data Disclosure:** Because this is a self-contained prototype without live factory MES telemetry, `app/ml/generate_data.py` generates `data/synthetic_manufacturing_data.csv` (2,500 labeled demonstration samples) modeling setup time, batch quantity, job complexity, machine speed, high-utilization congestion penalties, and maintenance wear degradation.
- **Model Training (`app/ml/train_model.py`):** Trains both `XGBoostRegressor` and `RandomForestRegressor` using an 80/20 split with `OneHotEncoder` + `StandardScaler` preprocessing, evaluates MAE / RMSE / R², and saves the best pipeline (`models/duration_model.joblib`).
- **Outputs:** Predicted processing time (hours), 90% uncertainty interval (`min_hours`–`max_hours`), confidence score, estimated completion timestamp, and `Low`/`Medium`/`High` delay risk.

## 7. How the Optimization Algorithm Works

The Google OR-Tools CP-SAT optimizer (`app/optimizer/cpsat_scheduler.py`) models production scheduling at 1-minute resolution:
- **Decision Variables:** Optional machine assignment intervals `(pres[j,m], start[j,m], end[j,m])` per eligible machine `m`, job start/end variables, tardiness `tard[j] >= end[j] - deadline[j]`, and global `makespan = max(end[j])`.
- **Hard Constraints:**
  1. Each schedulable order is assigned to exactly one eligible `Available` or `Running` machine (`Offline` and `Maintenance` machines are excluded).
  2. `AddNoOverlap` per machine guarantees no two jobs execute simultaneously on the same machine.
  3. Fixed maintenance windows are included in each machine's `NoOverlap` intervals.
  4. Order dependencies enforce `start[dependent] >= end[prerequisite]`.
- **Weighted Multi-Objective:**
  $$\text{Minimize } w_{\text{makespan}} \cdot \text{makespan} + \sum_j (\text{priority\_weight}_j \cdot w_{\text{tardiness}} \cdot \text{tardiness}_j) + \sum_{j,m} \text{cost\_penalty}_{j,m} \cdot \text{pres}_{j,m}$$
- **Explainability:** Every schedule includes solver status (`OPTIMAL` / `FEASIBLE`), solve time, objective value, enforced constraints, and any unassignable/blocked jobs with explicit reasons.

## 8. Running Automated Tests

```powershell
# Python AI & OR-Tools tests
cd ai-service
.venv\Scripts\pytest.exe -v

# Node.js Backend API tests
cd ..\backend
npm test
```

## 9. Current Limitations & Future Improvements

- **Synthetic ML Training Data:** Current ML model weights are trained on synthetic demonstration records and must be retrained on real historical MES/ERP logs before production use.
- **Database Persistence Fallback:** When no external `mongod` server is available on port 27017, `backend/src/config/db.js` falls back to `mongodb-memory-server` (configured with local `.data/mongodb` storage).
- **Future Enhancements:** Multi-operation routing per order (multi-stage bill-of-operations), real-time MQTT/OPC-UA machine telemetry ingestion, and shift calendar modeling.
