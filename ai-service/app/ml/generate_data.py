"""
Synthetic Manufacturing Dataset Generator (Demonstration Data)
--------------------------------------------------------------
Generates realistic synthetic manufacturing production logs for training
the AI processing-time prediction model in OptiFactory AI.
Clearly labeled as synthetic demonstration data.
"""

import json
from datetime import datetime, timezone
from pathlib import Path
import numpy as np
import pandas as pd

MACHINE_TYPES = [
    "CNC Milling",
    "Industrial Lathe",
    "Injection Molding",
    "Laser Cutter",
    "Assembly Robot",
    "Quality Inspection",
]

PRODUCT_TYPES = [
    "Aerospace Bracket",
    "Hydraulic Valve",
    "Polymer Housing",
    "Sheet Chassis",
    "Gearbox Assembly",
    "Precision Shaft",
    "Sensor Module",
]

# Base unit processing hours per 100 units by product type
PRODUCT_BASE_HOURS_PER_100 = {
    "Aerospace Bracket": 4.8,
    "Hydraulic Valve": 5.5,
    "Polymer Housing": 2.6,
    "Sheet Chassis": 3.1,
    "Gearbox Assembly": 6.4,
    "Precision Shaft": 3.9,
    "Sensor Module": 2.9,
}

# Setup time (hours) and speed efficiency factor by machine type
MACHINE_BASE_SETUP = {
    "CNC Milling": 1.1,
    "Industrial Lathe": 0.9,
    "Injection Molding": 1.6,
    "Laser Cutter": 0.6,
    "Assembly Robot": 0.8,
    "Quality Inspection": 0.4,
}


def generate_synthetic_dataset(
    n_samples: int = 2500,
    seed: int = 42,
    output_dir: Path | None = None,
) -> pd.DataFrame:
    """Generate synthetic manufacturing job dataset and save CSV + metadata."""
    rng = np.random.default_rng(seed)
    base_dir = output_dir or Path(__file__).resolve().parents[2] / "data"
    base_dir.mkdir(parents=True, exist_ok=True)

    machine_types = rng.choice(MACHINE_TYPES, size=n_samples)
    product_types = rng.choice(PRODUCT_TYPES, size=n_samples)
    quantities = rng.integers(15, 450, size=n_samples)
    processing_speeds = np.round(rng.uniform(0.75, 1.45, size=n_samples), 2)
    job_complexities = rng.integers(1, 6, size=n_samples)
    machine_utilizations = np.round(rng.uniform(25.0, 96.0, size=n_samples), 1)
    maintenance_conditions = np.round(rng.uniform(48.0, 100.0, size=n_samples), 1)

    historical_times = np.zeros(n_samples)
    actual_times = np.zeros(n_samples)

    for i in range(n_samples):
        m_type = machine_types[i]
        p_type = product_types[i]
        qty = quantities[i]
        speed = processing_speeds[i]
        comp = job_complexities[i]
        util = machine_utilizations[i]
        cond = maintenance_conditions[i]

        setup = MACHINE_BASE_SETUP[m_type]
        unit_rate = PRODUCT_BASE_HOURS_PER_100[p_type] / 100.0
        complexity_mult = 0.78 + 0.16 * comp  # 0.94 to 1.58

        # Historical nominal estimate (without live congestion/wear effects)
        nominal = setup + (qty * unit_rate * complexity_mult) / speed
        historical_times[i] = round(max(0.5, nominal * rng.normal(1.0, 0.05)), 2)

        # Nonlinear real-world degradation from high utilization & low maintenance health
        congestion_penalty = 1.0 + max(0.0, (util - 75.0) / 100.0) * 0.42
        wear_penalty = 1.0 + max(0.0, (80.0 - cond) / 100.0) * 0.55
        interaction = 1.0 + (0.04 if (comp >= 4 and cond < 68.0) else 0.0)

        true_mean = nominal * congestion_penalty * wear_penalty * interaction
        noisy_actual = true_mean * rng.normal(1.0, 0.055)
        actual_times[i] = round(max(0.5, noisy_actual), 2)

    df = pd.DataFrame(
        {
            "machine_type": machine_types,
            "product_type": product_types,
            "quantity": quantities,
            "processing_speed": processing_speeds,
            "job_complexity": job_complexities,
            "historical_processing_time": historical_times,
            "machine_utilization": machine_utilizations,
            "maintenance_condition": maintenance_conditions,
            "actual_processing_time": actual_times,
        }
    )

    csv_path = base_dir / "synthetic_manufacturing_data.csv"
    df.to_csv(csv_path, index=False)

    metadata = {
        "is_synthetic": True,
        "dataset_label": "Synthetic Demonstration Manufacturing Dataset",
        "disclaimer": (
            "This dataset is synthetically generated for prototype modeling and demonstration. "
            "Replace with real MES/ERP historical job telemetry before production deployment."
        ),
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "row_count": int(len(df)),
        "features": list(df.columns[:-1]),
        "target": "actual_processing_time",
        "summary_stats": {
            "mean_actual_hours": round(float(df["actual_processing_time"].mean()), 2),
            "min_actual_hours": round(float(df["actual_processing_time"].min()), 2),
            "max_actual_hours": round(float(df["actual_processing_time"].max()), 2),
        },
    }
    meta_path = base_dir / "dataset_metadata.json"
    meta_path.write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    return df


if __name__ == "__main__":
    data = generate_synthetic_dataset()
    print(f"Generated {len(data)} synthetic manufacturing rows.")
