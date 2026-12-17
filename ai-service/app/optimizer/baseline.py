"""
Baseline Schedulers (FIFO and Earliest Due Date)
------------------------------------------------
Provides deterministic non-AI baseline schedules for fair comparison
against the Google OR-Tools CP-SAT optimizer.
"""

from collections import defaultdict


def _is_machine_eligible(job: dict, machine: dict) -> bool:
    if machine.get("status") not in ("Available", "Running"):
        return False
    req = job.get("required_machines") or []
    if not req:
        return True
    m_type = machine.get("type", "")
    m_id = machine.get("machine_id", "")
    caps = set(machine.get("capabilities") or [])
    return any(r == m_type or r == m_id or r in caps for r in req)


def _next_valid_start(
    earliest_min: int,
    duration_min: int,
    occupied_intervals: list[tuple[int, int]],
) -> int:
    """Find earliest start >= earliest_min that does not overlap occupied_intervals."""
    candidate = earliest_min
    for occ_start, occ_end in sorted(occupied_intervals):
        if candidate + duration_min <= occ_start:
            break
        if candidate < occ_end:
            candidate = occ_end
    return candidate


def compute_schedule_metrics(
    scheduled_items: list[dict],
    unassigned_jobs: list[dict],
    machines: list[dict],
) -> dict:
    active_machines = [
        m for m in machines if m.get("status") in ("Available", "Running")
    ]
    if not scheduled_items:
        return {
            "makespan_hours": 0.0,
            "total_processing_hours": 0.0,
            "total_tardiness_hours": 0.0,
            "late_orders_count": len(unassigned_jobs),
            "on_time_orders_count": 0,
            "average_machine_utilization_pct": 0.0,
            "estimated_operating_cost": 0.0,
            "estimated_energy_kwh": 0.0,
            "machine_breakdown": [],
        }

    makespan = max(item["end_hours"] for item in scheduled_items)
    total_proc = sum(item["duration_hours"] for item in scheduled_items)
    total_tardiness = sum(item["tardiness_hours"] for item in scheduled_items)
    late_count = sum(1 for item in scheduled_items if item["is_late"]) + len(
        unassigned_jobs
    )
    on_time_count = sum(1 for item in scheduled_items if not item["is_late"])
    total_cost = sum(item["operating_cost"] for item in scheduled_items)
    total_energy = sum(item["energy_kwh"] for item in scheduled_items)

    busy_by_machine = defaultdict(float)
    jobs_by_machine = defaultdict(int)
    for item in scheduled_items:
        busy_by_machine[item["machine_id"]] += item["duration_hours"]
        jobs_by_machine[item["machine_id"]] += 1

    machine_breakdown = []
    util_values = []
    for m in machines:
        m_id = m["machine_id"]
        busy = round(busy_by_machine[m_id], 2)
        if m.get("status") in ("Available", "Running") and makespan > 0:
            util = round(min(100.0, (busy / makespan) * 100.0), 1)
            util_values.append(util)
        else:
            util = 0.0
        machine_breakdown.append(
            {
                "machine_id": m_id,
                "machine_name": m["name"],
                "machine_type": m["type"],
                "status": m["status"],
                "busy_hours": busy,
                "idle_hours": round(max(0.0, makespan - busy), 2)
                if m.get("status") in ("Available", "Running")
                else 0.0,
                "utilization_pct": util,
                "assigned_jobs_count": jobs_by_machine[m_id],
            }
        )

    avg_util = (
        round(sum(util_values) / len(util_values), 1) if util_values else 0.0
    )

    return {
        "makespan_hours": round(makespan, 2),
        "total_processing_hours": round(total_proc, 2),
        "total_tardiness_hours": round(total_tardiness, 2),
        "late_orders_count": int(late_count),
        "on_time_orders_count": int(on_time_count),
        "average_machine_utilization_pct": avg_util,
        "estimated_operating_cost": round(total_cost, 2),
        "estimated_energy_kwh": round(total_energy, 2),
        "machine_breakdown": machine_breakdown,
    }


def run_baseline_schedule(
    jobs: list[dict],
    machines: list[dict],
    strategy: str = "EDD",
) -> dict:
    """
    Deterministic baseline scheduler.
    - 'FIFO': Orders processed in arrival/creation order, assigned to first available eligible machine.
    - 'EDD': Orders sorted by earliest deadline, assigned to earliest-finishing eligible machine.
    """
    strategy_upper = strategy.upper()
    job_map = {j["order_id"]: j for j in jobs}

    # Topological-aware sorting
    if strategy_upper == "FIFO":
        ordered_jobs = sorted(
            jobs, key=lambda x: (x.get("created_at_hours", 0.0), x["order_id"])
        )
    else:
        ordered_jobs = sorted(
            jobs, key=lambda x: (x.get("deadline_hours", 9999.0), x["order_id"])
        )

    # Track occupied intervals (maintenance windows + scheduled jobs) per machine in minutes
    machine_intervals: dict[str, list[tuple[int, int]]] = {}
    machine_map = {m["machine_id"]: m for m in machines}
    for m in machines:
        wins = []
        for w in m.get("maintenance_windows") or []:
            s_m = max(0, int(round(w["start_hours"] * 60)))
            e_m = max(s_m, int(round(w["end_hours"] * 60)))
            if e_m > s_m:
                wins.append((s_m, e_m))
        machine_intervals[m["machine_id"]] = wins

    remaining = list(ordered_jobs)
    completed_end_min: dict[str, int] = {}
    scheduled_items: list[dict] = []
    unassigned_jobs: list[dict] = []

    # Iteratively schedule jobs whose dependencies are satisfied
    max_passes = len(remaining) + 2
    for _ in range(max_passes):
        if not remaining:
            break
        progressed = False
        next_remaining = []
        for job in remaining:
            deps = [d for d in (job.get("dependencies") or []) if d in job_map]
            if any(d not in completed_end_min for d in deps):
                # Check if any dependency already failed as unassigned
                if any(
                    d in {u["order_id"] for u in unassigned_jobs} for d in deps
                ):
                    unassigned_jobs.append(
                        {
                            "order_id": job["order_id"],
                            "product_name": job["product_name"],
                            "reason": "Prerequisite dependency order could not be scheduled.",
                        }
                    )
                    progressed = True
                else:
                    next_remaining.append(job)
                continue

            dep_ready_min = max((completed_end_min[d] for d in deps), default=0)
            eligible = [m for m in machines if _is_machine_eligible(job, m)]
            if not eligible:
                unassigned_jobs.append(
                    {
                        "order_id": job["order_id"],
                        "product_name": job["product_name"],
                        "reason": f"No available machine matching required {job.get('required_machines', [])}.",
                    }
                )
                progressed = True
                continue

            base_hours = float(
                job.get("predicted_duration_hours")
                or job.get("estimated_processing_time")
                or 2.0
            )

            best_choice = None
            for m in eligible:
                speed = max(float(m.get("processing_speed", 1.0)), 0.25)
                dur_min = max(15, int(round((base_hours / speed) * 60)))
                start_min = _next_valid_start(
                    dep_ready_min, dur_min, machine_intervals[m["machine_id"]]
                )
                end_min = start_min + dur_min
                if best_choice is None or end_min < best_choice[0]:
                    best_choice = (end_min, start_min, dur_min, m)

            end_min, start_min, dur_min, chosen_m = best_choice
            machine_intervals[chosen_m["machine_id"]].append((start_min, end_min))
            completed_end_min[job["order_id"]] = end_min

            start_h = round(start_min / 60.0, 2)
            end_h = round(end_min / 60.0, 2)
            dur_h = round(dur_min / 60.0, 2)
            deadline_h = float(job.get("deadline_hours", 48.0))
            tardiness_h = round(max(0.0, end_h - deadline_h), 2)
            is_late = end_h > deadline_h + 0.01

            scheduled_items.append(
                {
                    "order_id": job["order_id"],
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
                        dur_h * float(chosen_m.get("energy_consumption_per_hour", 15.0)),
                        2,
                    ),
                }
            )
            progressed = True

        remaining = next_remaining
        if not progressed and remaining:
            for job in remaining:
                unassigned_jobs.append(
                    {
                        "order_id": job["order_id"],
                        "product_name": job["product_name"],
                        "reason": "Cyclic or unresolvable dependency detected.",
                    }
                )
            break

    scheduled_items.sort(key=lambda x: (x["start_hours"], x["machine_id"]))
    metrics = compute_schedule_metrics(scheduled_items, unassigned_jobs, machines)

    return {
        "mode": f"Baseline ({strategy_upper})",
        "solver_status": "DETERMINISTIC_BASELINE",
        "solve_time_seconds": 0.001,
        "scheduled_jobs": scheduled_items,
        "unassigned_jobs": unassigned_jobs,
        "metrics": metrics,
        "explainability": {
            "algorithm": f"{strategy_upper} heuristic (non-ML, non-CP-SAT)",
            "description": (
                "Sorts orders by due date (EDD) or arrival order (FIFO) and greedily "
                "assigns each job to the earliest-finishing eligible machine without global lookahead."
            ),
            "constraints_enforced": [
                "Machine capability matching",
                "Machine status availability (Available / Running only)",
                "Non-overlapping job intervals per machine",
                "Maintenance window avoidance",
                "Job dependency precedence",
            ],
            "objective_terms": [],
        },
    }
