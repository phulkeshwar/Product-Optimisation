"""
OptiFactory AI - FastAPI Machine Learning & Optimization Service
"""

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.ml.predictor import DurationPredictor
from app.optimizer.baseline import run_baseline_schedule
from app.optimizer.cpsat_scheduler import run_cpsat_optimization
from app.schemas import (
    BatchPredictRequest,
    OptimizeRequest,
    PredictRequest,
    SimulateRequest,
)

app = FastAPI(
    title="OptiFactory AI Service",
    description="ML Processing-Time Prediction & Google OR-Tools CP-SAT Scheduling Engine",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

predictor = DurationPredictor()


def _enrich_jobs_with_ml(jobs: list[dict], machines: list[dict]) -> list[dict]:
    """Use the trained ML model to predict nominal processing time (at speed=1.0) per job."""
    avg_util = (
        sum(m.get("utilization", 60.0) for m in machines) / len(machines)
        if machines
        else 60.0
    )
    avg_cond = (
        sum(m.get("maintenance_condition", 88.0) for m in machines) / len(machines)
        if machines
        else 88.0
    )
    enriched = []
    for job in jobs:
        j = dict(job)
        req = j.get("required_machines") or []
        matching = [
            m
            for m in machines
            if m.get("status") in ("Available", "Running")
            and (
                not req
                or m.get("type") in req
                or m.get("machine_id") in req
                or bool(set(m.get("capabilities") or []) & set(req))
            )
        ]
        ref_machine = matching[0] if matching else (machines[0] if machines else None)
        m_type = ref_machine["type"] if ref_machine else "CNC Milling"
        m_util = ref_machine.get("utilization", avg_util) if ref_machine else avg_util
        m_cond = (
            ref_machine.get("maintenance_condition", avg_cond)
            if ref_machine
            else avg_cond
        )

        # Predict at nominal speed 1.0 so CP-SAT scales fairly per candidate machine speed
        pred = predictor.predict_one(
            {
                "machine_type": m_type,
                "product_type": j.get("product_type", "Aerospace Bracket"),
                "quantity": j["quantity"],
                "processing_speed": 1.0,
                "job_complexity": j.get("complexity", 3),
                "historical_processing_time": j["estimated_processing_time"],
                "machine_utilization": m_util,
                "maintenance_condition": m_cond,
                "deadline_hours": j.get("deadline_hours"),
            }
        )
        j["predicted_duration_hours"] = pred["predicted_processing_time"]
        j["ml_delay_risk"] = pred["delay_risk"]
        enriched.append(j)
    return enriched


def _compute_comparison(baseline: dict, optimized: dict) -> dict:
    bm = baseline["metrics"]
    om = optimized["metrics"]
    return {
        "makespan_delta_hours": round(om["makespan_hours"] - bm["makespan_hours"], 2),
        "tardiness_delta_hours": round(
            om["total_tardiness_hours"] - bm["total_tardiness_hours"], 2
        ),
        "late_orders_delta": om["late_orders_count"] - bm["late_orders_count"],
        "utilization_delta_pct": round(
            om["average_machine_utilization_pct"]
            - bm["average_machine_utilization_pct"],
            1,
        ),
        "cost_delta": round(
            om["estimated_operating_cost"] - bm["estimated_operating_cost"], 2
        ),
        "energy_delta_kwh": round(
            om["estimated_energy_kwh"] - bm["estimated_energy_kwh"], 2
        ),
    }


@app.get("/health")
def health():
    info = predictor.get_model_info()
    return {
        "status": "ok",
        "service": "optifactory-ai-service",
        "model": info.get("selected_model"),
        "is_synthetic_training_data": info.get("is_synthetic_training_data", True),
    }


@app.get("/model-info")
def model_info():
    return predictor.get_model_info()


@app.post("/predict")
def predict(req: PredictRequest):
    return predictor.predict_one(req.model_dump())


@app.post("/predict/batch")
def predict_batch(req: BatchPredictRequest):
    return {
        "predictions": predictor.predict_batch([item.model_dump() for item in req.items])
    }


@app.post("/baseline")
def baseline_schedule(req: OptimizeRequest):
    jobs = [j.model_dump() for j in req.jobs]
    machines = [m.model_dump() for m in req.machines]
    return run_baseline_schedule(jobs, machines, strategy=req.baseline_strategy)


@app.post("/optimize")
def optimize(req: OptimizeRequest):
    jobs = [j.model_dump() for j in req.jobs]
    machines = [m.model_dump() for m in req.machines]

    if not jobs:
        raise HTTPException(status_code=400, detail="At least one job is required.")
    if not machines:
        raise HTTPException(status_code=400, detail="At least one machine is required.")

    # Baseline uses historical/estimated durations without CP-SAT lookahead
    baseline = run_baseline_schedule(jobs, machines, strategy=req.baseline_strategy)

    # AI Optimized enriches durations with ML prediction (if enabled) and solves with OR-Tools CP-SAT
    opt_jobs = _enrich_jobs_with_ml(jobs, machines) if req.use_ml_predictions else jobs
    try:
        optimized = run_cpsat_optimization(
            opt_jobs,
            machines,
            weights=req.weights.model_dump(),
            time_limit_seconds=req.time_limit_seconds,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    return {
        "baseline": baseline,
        "optimized": optimized,
        "comparison": _compute_comparison(baseline, optimized),
    }


@app.post("/simulate")
def simulate(req: SimulateRequest):
    orig_jobs = [j.model_dump() for j in req.jobs]
    orig_machines = [m.model_dump() for m in req.machines]

    if not orig_jobs or not orig_machines:
        raise HTTPException(
            status_code=400, detail="Jobs and machines are required for simulation."
        )

    orig_enriched = _enrich_jobs_with_ml(orig_jobs, orig_machines)
    try:
        original_schedule = run_cpsat_optimization(
            orig_enriched,
            orig_machines,
            weights=req.weights.model_dump(),
            time_limit_seconds=req.time_limit_seconds,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    # Apply scenario mutations cleanly on deep copies
    scenario = req.scenario
    mod_machines = [dict(m) for m in orig_machines]
    for m in mod_machines:
        m["maintenance_windows"] = list(m.get("maintenance_windows") or [])
        if m["machine_id"] in scenario.unavailable_machine_ids:
            m["status"] = "Offline"
        if m["machine_id"] in scenario.speed_overrides:
            m["processing_speed"] = max(
                0.25, float(scenario.speed_overrides[m["machine_id"]])
            )

    for mw in scenario.maintenance_additions:
        target_id = mw.get("machine_id")
        for m in mod_machines:
            if m["machine_id"] == target_id:
                s_h = float(mw.get("start_hours", 0))
                e_h = float(mw.get("end_hours", s_h + 4))
                if e_h <= s_h:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Maintenance end_hours ({e_h}) must exceed start_hours ({s_h}).",
                    )
                m["maintenance_windows"].append(
                    {
                        "start_hours": s_h,
                        "end_hours": e_h,
                        "reason": mw.get("reason", "Simulated Maintenance"),
                    }
                )

    mod_jobs = []
    for j in orig_jobs:
        mj = dict(j)
        oid = mj["order_id"]
        if oid in scenario.quantity_overrides:
            new_qty = max(1, int(scenario.quantity_overrides[oid]))
            ratio = new_qty / max(1, mj["quantity"])
            mj["quantity"] = new_qty
            mj["estimated_processing_time"] = round(
                mj["estimated_processing_time"] * ratio, 2
            )
        if oid in scenario.deadline_overrides_hours:
            mj["deadline_hours"] = max(0.5, float(scenario.deadline_overrides_hours[oid]))
        mod_jobs.append(mj)

    for uo in scenario.urgent_orders:
        mod_jobs.append(uo.model_dump())

    mod_enriched = _enrich_jobs_with_ml(mod_jobs, mod_machines)
    try:
        modified_schedule = run_cpsat_optimization(
            mod_enriched,
            mod_machines,
            weights=req.weights.model_dump(),
            time_limit_seconds=req.time_limit_seconds,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    return {
        "original": original_schedule,
        "modified": modified_schedule,
        "impact": _compute_comparison(original_schedule, modified_schedule),
    }
