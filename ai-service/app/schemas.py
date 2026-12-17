"""
Pydantic request/response schemas for OptiFactory FastAPI AI Service
"""

from typing import Literal, Optional
from pydantic import BaseModel, Field


class PredictRequest(BaseModel):
    machine_type: str = Field(..., min_length=1)
    product_type: str = Field(..., min_length=1)
    quantity: int = Field(..., ge=1, le=50000)
    processing_speed: float = Field(1.0, gt=0.1, le=5.0)
    job_complexity: int = Field(3, ge=1, le=5)
    historical_processing_time: float = Field(..., gt=0.05)
    machine_utilization: float = Field(65.0, ge=0.0, le=100.0)
    maintenance_condition: float = Field(85.0, ge=0.0, le=100.0)
    deadline_hours: Optional[float] = Field(None, gt=0)
    scheduled_start_iso: Optional[str] = None


class BatchPredictRequest(BaseModel):
    items: list[PredictRequest] = Field(..., min_length=1)


class MaintenanceWindow(BaseModel):
    start_hours: float = Field(..., ge=0)
    end_hours: float = Field(..., gt=0)
    reason: Optional[str] = "Scheduled Maintenance"


class MachineInput(BaseModel):
    machine_id: str
    name: str
    type: str
    capabilities: list[str] = []
    status: Literal["Available", "Running", "Maintenance", "Offline"] = "Available"
    processing_speed: float = Field(1.0, gt=0.1, le=5.0)
    operating_cost_per_hour: float = Field(60.0, ge=0)
    energy_consumption_per_hour: float = Field(18.0, ge=0)
    utilization: float = Field(50.0, ge=0, le=100)
    maintenance_condition: float = Field(90.0, ge=0, le=100)
    maintenance_windows: list[MaintenanceWindow] = []


class JobInput(BaseModel):
    order_id: str
    product_name: str
    product_type: str = "Aerospace Bracket"
    quantity: int = Field(..., ge=1)
    priority: Literal["Low", "Medium", "High", "Critical"] = "Medium"
    created_at_hours: float = 0.0
    deadline_hours: float = Field(48.0, ge=0)
    estimated_processing_time: float = Field(..., gt=0.05)
    predicted_duration_hours: Optional[float] = None
    complexity: int = Field(3, ge=1, le=5)
    required_machines: list[str] = []
    dependencies: list[str] = []


class OptimizationWeights(BaseModel):
    makespan_weight: int = Field(10, ge=0, le=100)
    tardiness_weight: int = Field(25, ge=0, le=100)
    cost_weight: int = Field(1, ge=0, le=50)


class OptimizeRequest(BaseModel):
    jobs: list[JobInput]
    machines: list[MachineInput]
    baseline_strategy: Literal["EDD", "FIFO"] = "EDD"
    use_ml_predictions: bool = True
    weights: OptimizationWeights = OptimizationWeights()
    time_limit_seconds: float = Field(10.0, ge=1.0, le=60.0)


class SimulationScenario(BaseModel):
    unavailable_machine_ids: list[str] = []
    maintenance_additions: list[dict] = []  # {"machine_id": str, "start_hours": float, "end_hours": float}
    speed_overrides: dict[str, float] = {}  # machine_id -> new speed
    quantity_overrides: dict[str, int] = {}  # order_id -> new quantity
    deadline_overrides_hours: dict[str, float] = {}  # order_id -> new deadline_hours
    urgent_orders: list[JobInput] = []


class SimulateRequest(BaseModel):
    jobs: list[JobInput]
    machines: list[MachineInput]
    scenario: SimulationScenario
    weights: OptimizationWeights = OptimizationWeights()
    time_limit_seconds: float = Field(10.0, ge=1.0, le=60.0)
