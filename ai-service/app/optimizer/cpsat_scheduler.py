"""
Google OR-Tools CP-SAT Production Scheduling Optimizer
-----------------------------------------------------
Formulates the Flexible Job-Shop Scheduling Problem with:
- Machine eligibility & status constraints
- Machine speed-adjusted processing durations
- NoOverlap constraints per machine (preventing concurrent jobs)
- Fixed maintenance unavailability intervals per machine
- Job precedence / dependency constraints
- Multi-objective weighted minimization:
  1. Makespan (total schedule completion time)
  2. Priority-weighted tardiness (late delivery penalty)
  3. Machine operating cost & speed efficiency tie-breaker
"""

import time
from ortools.sat.python import cp_model
from app.optimizer.baseline import (
    _is_machine_eligible,
    compute_schedule_metrics,
)

PRIORITY_WEIGHTS = {
    "Low": 1,
    "Medium": 2,
    "High": 4,
    "Critical": 8,
}


def run_cpsat_optimization(
    jobs: list[dict],
    machines: list[dict],
    weights: dict | None = None,
    time_limit_seconds: float = 10.0,
) -> dict:
    t0 = time.perf_counter()
    w = weights or {}
    w_makespan = int(w.get("makespan_weight", 10))
    w_tardiness = int(w.get("tardiness_weight", 25))
    w_cost = int(w.get("cost_weight", 1))

    job_map = {j["order_id"]: j for j in jobs}
    machine_map = {m["machine_id"]: m for m in machines}

    # Filter out jobs that have no eligible machine or blocked dependencies upfront
    eligible_machines_by_job: dict[str, list[dict]] = {}
    schedulable_jobs: list[dict] = []
    unassigned_jobs: list[dict] = []
    blocked_ids: set[str] = set()

    for job in jobs:
        elig = [m for m in machines if _is_machine_eligible(job, m)]
        if not elig:
            blocked_ids.add(job["order_id"])
            unassigned_jobs.append(
                {
                    "order_id": job["order_id"],
                    "product_name": job["product_name"],
                    "reason": f"No available machine matching required {job.get('required_machines', [])}.",
                }
            )
        else:
            eligible_machines_by_job[job["order_id"]] = elig
            schedulable_jobs.append(job)

    # Cascade blocked dependencies
    changed = True
    while changed:
        changed = False
        next_sched = []
        for job in schedulable_jobs:
            deps = [d for d in (job.get("dependencies") or []) if d in job_map]
            if any(d in blocked_ids for d in deps):
                blocked_ids.add(job["order_id"])
                unassigned_jobs.append(
                    {
                        "order_id": job["order_id"],
                        "product_name": job["product_name"],
                        "reason": "Blocked because a prerequisite dependency order has no available machine.",
                    }
                )
                changed = True
            else:
                next_sched.append(job)
        schedulable_jobs = next_sched

    # Detect cyclic dependencies upfront before building CP-SAT model
    sched_ids = {j["order_id"] for j in schedulable_jobs}
    adj = {
        j["order_id"]: [d for d in (j.get("dependencies") or []) if d in sched_ids]
        for j in schedulable_jobs
    }
    visiting = set()
    visited = set()

    def _has_cycle(node: str) -> bool:
        if node in visiting:
            return True
        if node in visited:
            return False
        visiting.add(node)
        for nxt in adj.get(node, []):
            if _has_cycle(nxt):
                return True
        visiting.remove(node)
        visited.add(node)
        return False

    for oid in sched_ids:
        if _has_cycle(oid):
            raise ValueError(
                f"Cyclic dependency detected involving order {oid}. Remove circular dependencies before optimizing."
            )

    if not schedulable_jobs:
        metrics = compute_schedule_metrics([], unassigned_jobs, machines)
        return {
            "mode": "AI Optimized (OR-Tools CP-SAT)",
            "solver_status": "NO_SCHEDULABLE_JOBS",
            "solve_time_seconds": round(time.perf_counter() - t0, 4),
            "scheduled_jobs": [],
            "unassigned_jobs": unassigned_jobs,
            "metrics": metrics,
            "explainability": {
                "algorithm": "Google OR-Tools CP-SAT Constraint Programming",
                "objective_value": 0,
                "weights": {
                    "makespan_weight": w_makespan,
                    "tardiness_weight": w_tardiness,
                    "cost_weight": w_cost,
                },
                "constraints_enforced": [],
                "objective_terms": [],
            },
        }

    # Compute safe upper horizon in minutes
    max_job_sum_min = 0
    for job in schedulable_jobs:
        base_h = float(
            job.get("predicted_duration_hours")
            or job.get("estimated_processing_time")
            or 2.0
        )
        slowest_speed = min(
            max(float(m.get("processing_speed", 1.0)), 0.25)
            for m in eligible_machines_by_job[job["order_id"]]
        )
        max_job_sum_min += max(15, int(round((base_h / slowest_speed) * 60)))

    max_maint_end = 0
    for m in machines:
        for mw in m.get("maintenance_windows") or []:
            max_maint_end = max(max_maint_end, int(round(mw["end_hours"] * 60)))

    horizon = max(max_job_sum_min + max_maint_end + 600, 1440)

    model = cp_model.CpModel()

    machine_intervals: dict[str, list] = {m["machine_id"]: [] for m in machines}
    # Add fixed maintenance unavailability intervals to each machine
    for m in machines:
        m_id = m["machine_id"]
        for idx, mw in enumerate(m.get("maintenance_windows") or []):
            s_m = max(0, int(round(mw["start_hours"] * 60)))
            e_m = max(s_m, int(round(mw["end_hours"] * 60)))
            if e_m > s_m:
                maint_interval = model.NewFixedSizeIntervalVar(
                    s_m, e_m - s_m, f"maint_{m_id}_{idx}"
                )
                machine_intervals[m_id].append(maint_interval)

    job_starts = {}
    job_ends = {}
    job_tardiness = {}
    job_machine_choices = {}  # (order_id, machine_id) -> (pres_var, start_var, end_var, dur_min, cost_cents)
    objective_terms = []

    for job in schedulable_jobs:
        oid = job["order_id"]
        base_h = float(
            job.get("predicted_duration_hours")
            or job.get("estimated_processing_time")
            or 2.0
        )
        deadline_min = max(0, int(round(float(job.get("deadline_hours", 48.0)) * 60)))
        prio_w = PRIORITY_WEIGHTS.get(job.get("priority", "Medium"), 2)

        j_start = model.NewIntVar(0, horizon, f"start_{oid}")
        j_end = model.NewIntVar(0, horizon, f"end_{oid}")
        j_tard = model.NewIntVar(0, horizon, f"tard_{oid}")

        job_starts[oid] = j_start
        job_ends[oid] = j_end
        job_tardiness[oid] = j_tard

        # Tardiness >= max(0, end - deadline)
        model.Add(j_tard >= j_end - deadline_min)
        if w_tardiness > 0:
            objective_terms.append(prio_w * w_tardiness * j_tard)

        pres_vars = []
        for m in eligible_machines_by_job[oid]:
            mid = m["machine_id"]
            speed = max(float(m.get("processing_speed", 1.0)), 0.25)
            dur_min = max(15, int(round((base_h / speed) * 60)))

            pres = model.NewBoolVar(f"pres_{oid}_{mid}")
            m_start = model.NewIntVar(0, horizon, f"mstart_{oid}_{mid}")
            m_end = model.NewIntVar(0, horizon, f"mend_{oid}_{mid}")
            opt_interval = model.NewOptionalIntervalVar(
                m_start, dur_min, m_end, pres, f"int_{oid}_{mid}"
            )
            machine_intervals[mid].append(opt_interval)
            pres_vars.append(pres)

            # Link job start/end to selected machine interval
            model.Add(j_start == m_start).OnlyEnforceIf(pres)
            model.Add(j_end == m_end).OnlyEnforceIf(pres)

            # Operating cost scaled to integer penalty (encourages cost-efficient & faster machines)
            hourly_cost = float(m.get("operating_cost_per_hour", 50.0))
            cost_penalty = max(1, int(round((dur_min / 60.0) * hourly_cost * w_cost * 0.2)))
            if w_cost > 0:
                objective_terms.append(cost_penalty * pres)

            job_machine_choices[(oid, mid)] = (pres, m_start, m_end, dur_min)

        model.AddExactlyOne(pres_vars)

    # Machine non-overlap constraints
    for m_id, intervals in machine_intervals.items():
        if len(intervals) > 1:
            model.AddNoOverlap(intervals)

    # Job dependency precedence constraints
    for job in schedulable_jobs:
        oid = job["order_id"]
        for dep in job.get("dependencies") or []:
            if dep in job_ends and dep != oid:
                model.Add(job_starts[oid] >= job_ends[dep])

    # Makespan objective term
    makespan = model.NewIntVar(0, horizon, "makespan")
    model.AddMaxEquality(makespan, list(job_ends.values()))
    if w_makespan > 0:
        objective_terms.append(w_makespan * makespan)

    model.Minimize(sum(objective_terms))

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = float(time_limit_seconds)
    solver.parameters.num_search_workers = 4

    status = solver.Solve(model)
    solve_time = round(time.perf_counter() - t0, 4)
    status_name = solver.StatusName(status)

    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        # Clean fallback if cyclic dependencies or extreme horizon caused infeasibility
        raise ValueError(
            f"CP-SAT solver could not find a feasible schedule (status={status_name}). "
            "Check for cyclic order dependencies."
        )

    scheduled_items = []
    for job in schedulable_jobs:
        oid = job["order_id"]
        chosen_mid = None
        chosen_start = 0
        chosen_end = 0
        chosen_dur = 0
        for (j_id, m_id), (pres, m_start, m_end, dur_min) in job_machine_choices.items():
            if j_id == oid and solver.Value(pres) == 1:
                chosen_mid = m_id
                chosen_start = solver.Value(m_start)
                chosen_end = solver.Value(m_end)
                chosen_dur = dur_min
                break

        chosen_m = machine_map[chosen_mid]
        start_h = round(chosen_start / 60.0, 2)
        end_h = round(chosen_end / 60.0, 2)
        dur_h = round(chosen_dur / 60.0, 2)
        deadline_h = float(job.get("deadline_hours", 48.0))
        tardiness_h = round(max(0.0, end_h - deadline_h), 2)
        is_late = end_h > deadline_h + 0.01

        scheduled_items.append(
            {
                "order_id": oid,
                "product_name": job["product_name"],
                "product_type": job.get("product_type", "Custom"),
                "quantity": int(job.get("quantity", 1)),
                "priority": job.get("priority", "Medium"),
                "machine_id": chosen_m["machine_id"],
                "machine_name": chosen_m["name"],
                "machine_type": chosen_m["type"],
                "start_hours": start_h,
                "end_hours": end_h,
                "duration_hours": dur_h,
                "deadline_hours": round(deadline_h, 2),
                "tardiness_hours": tardiness_h,
                "is_late": is_late,
                "predicted_delay_status": "Delayed" if is_late else "On Time",
                "operating_cost": round(
                    dur_h * float(chosen_m.get("operating_cost_per_hour", 50.0)), 2
                ),
                "energy_kwh": round(
                    dur_h * float(chosen_m.get("energy_consumption_per_hour", 15.0)), 2
                ),
            }
        )

    scheduled_items.sort(key=lambda x: (x["start_hours"], x["machine_id"]))
    metrics = compute_schedule_metrics(scheduled_items, unassigned_jobs, machines)

    return {
        "mode": "AI Optimized (OR-Tools CP-SAT)",
        "solver_status": status_name,
        "solve_time_seconds": solve_time,
        "scheduled_jobs": scheduled_items,
        "unassigned_jobs": unassigned_jobs,
        "metrics": metrics,
        "explainability": {
            "algorithm": "Google OR-Tools CP-SAT (Constraint Programming SAT Solver)",
            "objective_value": int(round(solver.ObjectiveValue())),
            "makespan_minutes": int(solver.Value(makespan)),
            "weights": {
                "makespan_weight": w_makespan,
                "tardiness_weight": w_tardiness,
                "cost_weight": w_cost,
            },
            "constraints_enforced": [
                "Exactly one eligible available machine assigned per schedulable order",
                "Strict NoOverlap per machine (prevents simultaneous jobs on any machine)",
                "Fixed maintenance windows blocked inside machine NoOverlap intervals",
                "Speed-scaled durations: duration = round((predicted_hours / machine_speed) * 60) min",
                "Order precedence constraints: start(dependent) >= end(prerequisite)",
            ],
            "objective_terms": [
                f"{w_makespan} * makespan_minutes (minimizes total completion time)",
                f"sum(priority_weight[j] * {w_tardiness} * tardiness_minutes[j]) (minimizes late delivery penalties)",
                f"sum(cost_penalty[j,m] * assigned[j,m]) (prefers cost-effective & faster machines)",
            ],
        },
    }
