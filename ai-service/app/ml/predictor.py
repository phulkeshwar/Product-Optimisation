"""
Runtime ML Predictor for Processing Time, Uncertainty & Delay Risk
"""

from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import joblib
import numpy as np
import pandas as pd

from app.ml.train_model import (
    CATEGORICAL_FEATURES,
    NUMERIC_FEATURES,
    train_and_save_model,
)


class DurationPredictor:
    def __init__(self, models_dir: Path | None = None):
        root_dir = Path(__file__).resolve().parents[2]
        self.models_dir = models_dir or (root_dir / "models")
        self.model_path = self.models_dir / "duration_model.joblib"
        self.metrics_path = self.models_dir / "model_metrics.json"
        self.artifact = None
        self.metrics = None
        self._load_or_train()

    def _load_or_train(self) -> None:
        if not self.model_path.exists() or not self.metrics_path.exists():
            train_and_save_model(models_dir=self.models_dir)
        self.artifact = joblib.load(self.model_path)
        self.metrics = json.loads(self.metrics_path.read_text(encoding="utf-8"))

    def get_model_info(self) -> dict:
        return self.metrics

    def predict_one(self, payload: dict) -> dict:
        row = pd.DataFrame(
            [
                {
                    "machine_type": payload["machine_type"],
                    "product_type": payload["product_type"],
                    "quantity": int(payload["quantity"]),
                    "processing_speed": float(payload["processing_speed"]),
                    "job_complexity": int(payload["job_complexity"]),
                    "historical_processing_time": float(
                        payload["historical_processing_time"]
                    ),
                    "machine_utilization": float(payload["machine_utilization"]),
                    "maintenance_condition": float(payload["maintenance_condition"]),
                }
            ]
        )[CATEGORICAL_FEATURES + NUMERIC_FEATURES]

        pipeline = self.artifact["pipeline"]
        rf_pipeline = self.artifact.get("rf_pipeline", pipeline)
        pred_hours = float(pipeline.predict(row)[0])
        pred_hours = max(0.25, round(pred_hours, 2))

        # Compute tree-level dispersion from RF ensemble + calibrated relative residual std
        rf_pre = rf_pipeline.named_steps["preprocessor"].transform(row)
        rf_reg = rf_pipeline.named_steps["regressor"]
        if hasattr(rf_reg, "estimators_"):
            tree_preds = np.array([est.predict(rf_pre)[0] for est in rf_reg.estimators_])
            tree_std = float(np.std(tree_preds))
        else:
            tree_std = 0.0

        rel_std = float(self.artifact.get("relative_std", 0.06))
        combined_std = max(tree_std, pred_hours * rel_std, 0.15)
        margin = round(1.645 * combined_std, 2)  # ~90% interval half-width
        min_hours = max(0.25, round(pred_hours - margin, 2))
        max_hours = round(pred_hours + margin, 2)

        # Confidence decreases if uncertainty is wide relative to prediction or condition is degraded
        cv = combined_std / max(pred_hours, 0.5)
        condition_factor = 1.0 if payload["maintenance_condition"] >= 70 else 0.92
        oob_penalty = 0.90 if payload["quantity"] > 500 or payload["quantity"] < 10 else 1.0
        confidence = round(
            float(np.clip((1.0 - min(0.45, cv * 1.4)) * condition_factor * oob_penalty, 0.52, 0.97)),
            3,
        )

        # Delay risk evaluation relative to historical nominal or target deadline
        hist = max(float(payload["historical_processing_time"]), 0.25)
        overrun_ratio = pred_hours / hist
        deadline_hours = payload.get("deadline_hours")

        if deadline_hours is not None and deadline_hours > 0:
            slack_ratio = (deadline_hours - pred_hours) / deadline_hours
            if slack_ratio < 0.05 or overrun_ratio >= 1.25:
                delay_risk = "High"
            elif slack_ratio < 0.22 or overrun_ratio >= 1.10 or payload["maintenance_condition"] < 65:
                delay_risk = "Medium"
            else:
                delay_risk = "Low"
        else:
            if overrun_ratio >= 1.22 or (
                payload["maintenance_condition"] < 60 and payload["machine_utilization"] > 80
            ):
                delay_risk = "High"
            elif overrun_ratio >= 1.08 or payload["maintenance_condition"] < 72 or payload["machine_utilization"] > 85:
                delay_risk = "Medium"
            else:
                delay_risk = "Low"

        start_dt = datetime.now(timezone.utc)
        if payload.get("scheduled_start_iso"):
            try:
                start_dt = datetime.fromisoformat(
                    payload["scheduled_start_iso"].replace("Z", "+00:00")
                )
            except ValueError:
                pass
        est_completion = (start_dt + timedelta(hours=pred_hours)).isoformat()

        return {
            "predicted_processing_time": pred_hours,
            "estimated_completion_time": est_completion,
            "delay_risk": delay_risk,
            "confidence": confidence,
            "uncertainty_range": {
                "min_hours": min_hours,
                "max_hours": max_hours,
            },
            "model_used": self.artifact["best_model_name"],
            "is_synthetic_model": True,
            "data_notice": self.metrics["training_disclaimer"],
        }

    def predict_batch(self, items: list[dict]) -> list[dict]:
        return [self.predict_one(item) for item in items]
