"""
Automated tests for OptiFactory AI FastAPI Service:
- Synthetic data generation & model training
- ML prediction output contract & uncertainty bounds
- OR-Tools CP-SAT no-overlap, machine availability, maintenance windows, and precedence constraints
- Baseline vs Optimized comparison and What-If simulation
"""

from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def _sample_machines():
    return [
        {
            "machine_id": "M-CNC-01",
            "name": "Haas VF-4 CNC Mill",
            "type": "CNC Milling",
            "capabilities": ["Aerospace Bracket", "Hydraulic Valve"],
            "status": "Available",
            "processing_speed": 1.25,
            "operating_cost_per_hour": 85.0,
            "energy_consumption_per_hour": 24.0,
            "utilization": 65.0,
            "maintenance_condition": 92.0,
            "maintenance_windows": [],
        },
        {
            "machine_id": "M-CNC-02",
            "name": "DMG Mori 5-Axis CNC",
            "type": "CNC Milling",
            "capabilities": ["Aerospace Bracket", "Gearbox Assembly"],
            "status": "Available",
            "processing_speed": 1.0,
            "operating_cost_per_hour": 70.0,
            "energy_consumption_per_hour": 20.0,
            "utilization": 50.0,
            "maintenance_condition": 88.0,
            "maintenance_windows": [{"start_hours": 0.0, "end_hours": 2.0, "reason": "Calibration"}],
        },
        {
            "machine_id": "M-LTH-01",
            "name": "Mazak Quick Turn Lathe",
            "type": "Industrial Lathe",
            "capabilities": ["Precision Shaft", "Hydraulic Valve"],
            "status": "Offline",
            "processing_speed": 1.1,
            "operating_cost_per_hour": 65.0,
            "energy_consumption_per_hour": 18.0,
            "utilization": 0.0,
            "maintenance_condition": 55.0,
            "maintenance_windows": [],
        },
    ]


def _sample_jobs():
    return [
        {
            "order_id": "ORD-101",
            "product_name": "Wing Spar Bracket",
            "product_type": "Aerospace Bracket",
            "quantity": 120,
            "priority": "Critical",
            "created_at_hours": 0.0,
            "deadline_hours": 10.0,
            "estimated_processing_time": 4.5,
            "complexity": 4,
            "required_machines": ["CNC Milling"],
            "dependencies": [],
        },
        {
            "order_id": "ORD-102",
            "product_name": "Turbine Mount Housing",
            "product_type": "Aerospace Bracket",
            "quantity": 80,
            "priority": "High",
            "created_at_hours": 1.0,
            "deadline_hours": 14.0,
            "estimated_processing_time": 3.5,
            "complexity": 3,
            "required_machines": ["CNC Milling"],
            "dependencies": ["ORD-101"],
        },
        {
            "order_id": "ORD-103",
            "product_name": "Gearbox Casing B2",
            "product_type": "Gearbox Assembly",
            "quantity": 60,
            "priority": "Medium",
            "created_at_hours": 2.0,
            "deadline_hours": 18.0,
            "estimated_processing_time": 4.0,
            "complexity": 3,
            "required_machines": ["CNC Milling"],
            "dependencies": [],
        },
    ]


def test_health_and_model_info():
    resp = client.get("/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["is_synthetic_training_data"] is True

    info = client.get("/model-info").json()
    assert "selected_model" in info
    assert info["candidate_metrics"][info["selected_model"]]["r2_score"] > 0.85


def test_ml_prediction():
    resp = client.post(
        "/predict",
        json={
            "machine_type": "CNC Milling",
            "product_type": "Aerospace Bracket",
            "quantity": 150,
            "processing_speed": 1.15,
            "job_complexity": 4,
            "historical_processing_time": 6.5,
            "machine_utilization": 82.0,
            "maintenance_condition": 70.0,
            "deadline_hours": 8.0,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["predicted_processing_time"] > 0
    assert data["uncertainty_range"]["min_hours"] <= data["predicted_processing_time"]
    assert data["uncertainty_range"]["max_hours"] >= data["predicted_processing_time"]
    assert data["delay_risk"] in ("Low", "Medium", "High")
    assert data["is_synthetic_model"] is True


def test_optimize_respects_no_overlap_dependencies_and_offline_machines():
    resp = client.post(
        "/optimize",
        json={
            "jobs": _sample_jobs(),
            "machines": _sample_machines(),
            "baseline_strategy": "FIFO",
            "use_ml_predictions": True,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    opt = data["optimized"]
    assert opt["solver_status"] in ("OPTIMAL", "FEASIBLE")
    scheduled = opt["scheduled_jobs"]
    assert len(scheduled) == 3

    # Offline machine M-LTH-01 must never be assigned
    assert all(item["machine_id"] != "M-LTH-01" for item in scheduled)

    # Dependency: ORD-102 must start >= end of ORD-101
    by_id = {item["order_id"]: item for item in scheduled}
    assert by_id["ORD-102"]["start_hours"] >= by_id["ORD-101"]["end_hours"] - 0.02

    # Maintenance window on M-CNC-02 (0..2h) must not overlap any job on M-CNC-02
    for item in scheduled:
        if item["machine_id"] == "M-CNC-02":
            assert item["end_hours"] <= 0.01 or item["start_hours"] >= 1.99

    # Strict NoOverlap per machine
    by_machine = {}
    for item in scheduled:
        by_machine.setdefault(item["machine_id"], []).append(item)
    for m_id, items in by_machine.items():
        items.sort(key=lambda x: x["start_hours"])
        for i in range(len(items) - 1):
            assert items[i]["end_hours"] <= items[i + 1]["start_hours"] + 0.02


def test_simulation_machine_becomes_unavailable():
    resp = client.post(
        "/simulate",
        json={
            "jobs": _sample_jobs(),
            "machines": _sample_machines(),
            "scenario": {
                "unavailable_machine_ids": ["M-CNC-01"],
            },
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    mod_jobs = data["modified"]["scheduled_jobs"]
    assert all(j["machine_id"] != "M-CNC-01" for j in mod_jobs)
    # With only M-CNC-02 available (and slower), makespan should increase
    assert data["impact"]["makespan_delta_hours"] > 0


def test_cyclic_dependency_rejected():
    jobs = [
        {
            "order_id": "ORD-A",
            "product_name": "Part A",
            "product_type": "Aerospace Bracket",
            "quantity": 50,
            "priority": "High",
            "deadline_hours": 10.0,
            "estimated_processing_time": 3.0,
            "required_machines": ["CNC Milling"],
            "dependencies": ["ORD-B"],
        },
        {
            "order_id": "ORD-B",
            "product_name": "Part B",
            "product_type": "Aerospace Bracket",
            "quantity": 50,
            "priority": "High",
            "deadline_hours": 10.0,
            "estimated_processing_time": 3.0,
            "required_machines": ["CNC Milling"],
            "dependencies": ["ORD-A"],
        },
    ]
    resp = client.post(
        "/optimize",
        json={"jobs": jobs, "machines": _sample_machines()},
    )
    assert resp.status_code == 422
    assert "Cyclic dependency" in resp.json()["detail"]
