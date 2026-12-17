"""
ML Training Pipeline for Production Processing Time Prediction
--------------------------------------------------------------
Trains and compares Random Forest and XGBoost regressors on the
synthetic manufacturing dataset, saves the winning scikit-learn pipeline
along with residual standard error for uncertainty intervals.
"""

import json
from datetime import datetime, timezone
from pathlib import Path
import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from app.ml.generate_data import generate_synthetic_dataset
from app.ml.wrappers import CompatibleXGBRegressor

CATEGORICAL_FEATURES = ["machine_type", "product_type"]
NUMERIC_FEATURES = [
    "quantity",
    "processing_speed",
    "job_complexity",
    "historical_processing_time",
    "machine_utilization",
    "maintenance_condition",
]
TARGET_COLUMN = "actual_processing_time"


def build_preprocessor() -> ColumnTransformer:
    return ColumnTransformer(
        transformers=[
            (
                "cat",
                OneHotEncoder(handle_unknown="ignore", sparse_output=False),
                CATEGORICAL_FEATURES,
            ),
            ("num", StandardScaler(), NUMERIC_FEATURES),
        ]
    )


def train_and_save_model(
    data_path: Path | None = None,
    models_dir: Path | None = None,
) -> dict:
    root_dir = Path(__file__).resolve().parents[2]
    csv_path = data_path or (root_dir / "data" / "synthetic_manufacturing_data.csv")
    out_dir = models_dir or (root_dir / "models")
    out_dir.mkdir(parents=True, exist_ok=True)

    if not csv_path.exists():
        df = generate_synthetic_dataset(output_dir=csv_path.parent)
    else:
        df = pd.read_csv(csv_path)

    X = df[CATEGORICAL_FEATURES + NUMERIC_FEATURES]
    y = df[TARGET_COLUMN]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42
    )

    candidates = {
        "XGBoostRegressor": Pipeline(
            steps=[
                ("preprocessor", build_preprocessor()),
                (
                    "regressor",
                    CompatibleXGBRegressor(
                        n_estimators=220,
                        max_depth=5,
                        learning_rate=0.06,
                        subsample=0.9,
                        colsample_bytree=0.9,
                        random_state=42,
                        n_jobs=1,
                    ),
                ),
            ]
        ),
        "RandomForestRegressor": Pipeline(
            steps=[
                ("preprocessor", build_preprocessor()),
                (
                    "regressor",
                    RandomForestRegressor(
                        n_estimators=180,
                        max_depth=14,
                        min_samples_leaf=2,
                        random_state=42,
                        n_jobs=1,
                    ),
                ),
            ]
        ),
    }

    evaluations = {}
    best_name = None
    best_rmse = float("inf")
    best_pipeline = None
    best_residuals = None

    for name, pipe in candidates.items():
        pipe.fit(X_train, y_train)
        preds = pipe.predict(X_test)
        mae = float(mean_absolute_error(y_test, preds))
        rmse = float(np.sqrt(mean_squared_error(y_test, preds)))
        r2 = float(r2_score(y_test, preds))
        evaluations[name] = {
            "mae_hours": round(mae, 4),
            "rmse_hours": round(rmse, 4),
            "r2_score": round(r2, 4),
        }
        if rmse < best_rmse:
            best_rmse = rmse
            best_name = name
            best_pipeline = pipe
            best_residuals = y_test.to_numpy() - preds

    residual_std = float(np.std(best_residuals))
    relative_std = float(
        np.std((best_residuals) / np.maximum(y_test.to_numpy(), 0.5))
    )

    # Save both best pipeline and RF companion for tree-spread uncertainty if XGB wins
    rf_pipeline = candidates["RandomForestRegressor"]

    artifact = {
        "best_model_name": best_name,
        "pipeline": best_pipeline,
        "rf_pipeline": rf_pipeline,
        "residual_std": residual_std,
        "relative_std": relative_std,
        "feature_columns": CATEGORICAL_FEATURES + NUMERIC_FEATURES,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "is_synthetic_training_data": True,
    }

    model_path = out_dir / "duration_model.joblib"
    joblib.dump(artifact, model_path)

    metrics = {
        "selected_model": best_name,
        "is_synthetic_training_data": True,
        "training_disclaimer": (
            "Model trained on synthetic demonstration data (2,500 samples). "
            "Predictions reflect learned synthetic manufacturing patterns and require "
            "calibration with real factory records for production accuracy."
        ),
        "dataset_rows": int(len(df)),
        "train_rows": int(len(X_train)),
        "test_rows": int(len(X_test)),
        "candidate_metrics": evaluations,
        "residual_std_hours": round(residual_std, 4),
        "relative_error_std": round(relative_std, 4),
        "trained_at": artifact["trained_at"],
    }

    metrics_path = out_dir / "model_metrics.json"
    metrics_path.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    return metrics


if __name__ == "__main__":
    result = train_and_save_model()
    print(json.dumps(result, indent=2))
