from typing import Optional
from pydantic import BaseModel, EmailStr, Field, model_validator


# --- Authentication ---
class UserRegister(BaseModel):
    name: str = Field(..., min_length=2, max_length=80)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)

    @model_validator(mode="after")
    def passwords_match(self):
        if self.password != self.confirm_password:
            raise ValueError("Passwords do not match")
        return self


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class UserPublic(BaseModel):
    id: int
    name: str
    email: EmailStr
    role: str
    organization: str = ""
    region: str = "Metro Basin"
    is_active: bool = True
    created_at: str


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserPublic


# --- Ambulances ---
class AmbulanceCreate(BaseModel):
    vehicle_id: str = Field(..., min_length=2, max_length=40)
    location: str = Field(..., min_length=2, max_length=120)
    region: str = Field(..., min_length=2, max_length=60)
    availability: str = Field(default="Available", min_length=2, max_length=40)
    assigned_to: str = Field(default="Unassigned", max_length=120)
    notes: str = Field(default="", max_length=300)
    is_demo: bool = False


class AmbulanceUpdate(BaseModel):
    location: Optional[str] = Field(default=None, min_length=2, max_length=120)
    region: Optional[str] = Field(default=None, min_length=2, max_length=60)
    availability: Optional[str] = Field(default=None, min_length=2, max_length=40)
    assigned_to: Optional[str] = Field(default=None, max_length=120)
    notes: Optional[str] = Field(default=None, max_length=300)


# --- Hospitals ---
class HospitalCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    region: str = Field(..., min_length=2, max_length=60)
    address: str = Field(..., min_length=2, max_length=180)
    total_beds: int = Field(..., ge=0, le=5000)
    available_beds: int = Field(..., ge=0, le=5000)
    icu_total: int = Field(..., ge=0, le=1000)
    icu_available: int = Field(..., ge=0, le=1000)
    availability: str = Field(default="Available", min_length=2, max_length=40)
    contact_demo: str = Field(default="Ext. 000", max_length=60)
    is_demo: bool = False

    @model_validator(mode="after")
    def validate_capacities(self):
        if self.available_beds > self.total_beds:
            raise ValueError("available_beds cannot exceed total_beds")
        if self.icu_available > self.icu_total:
            raise ValueError("icu_available cannot exceed icu_total")
        return self


class HospitalUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    region: Optional[str] = Field(default=None, min_length=2, max_length=60)
    address: Optional[str] = Field(default=None, min_length=2, max_length=180)
    total_beds: Optional[int] = Field(default=None, ge=0, le=5000)
    available_beds: Optional[int] = Field(default=None, ge=0, le=5000)
    icu_total: Optional[int] = Field(default=None, ge=0, le=1000)
    icu_available: Optional[int] = Field(default=None, ge=0, le=1000)
    availability: Optional[str] = Field(default=None, min_length=2, max_length=40)
    contact_demo: Optional[str] = Field(default=None, max_length=60)


# --- Fire & Rescue Teams ---
class FireTeamCreate(BaseModel):
    team_code: str = Field(..., min_length=2, max_length=40)
    name: str = Field(..., min_length=2, max_length=120)
    station: str = Field(..., min_length=2, max_length=120)
    region: str = Field(..., min_length=2, max_length=60)
    members_count: int = Field(..., ge=1, le=200)
    availability: str = Field(default="Available", min_length=2, max_length=40)
    deployment_status: str = Field(default="Standby", min_length=2, max_length=60)
    assigned_zone: str = Field(default="Standby Base", max_length=120)
    is_demo: bool = False


class FireTeamUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    station: Optional[str] = Field(default=None, min_length=2, max_length=120)
    region: Optional[str] = Field(default=None, min_length=2, max_length=60)
    members_count: Optional[int] = Field(default=None, ge=1, le=200)
    availability: Optional[str] = Field(default=None, min_length=2, max_length=40)
    deployment_status: Optional[str] = Field(default=None, min_length=2, max_length=60)
    assigned_zone: Optional[str] = Field(default=None, max_length=120)


# --- Emergency Resource Allocation ---
class ResourceCreate(BaseModel):
    resource_name: str = Field(..., min_length=2, max_length=120)
    category: str = Field(..., min_length=2, max_length=60)
    region: str = Field(..., min_length=2, max_length=60)
    total_quantity: int = Field(..., ge=1, le=100000)
    allocated_quantity: int = Field(default=0, ge=0, le=100000)
    allocated_to: str = Field(default="Central Reserve", max_length=120)
    availability: Optional[str] = Field(default=None, max_length=40)
    unit: str = Field(default="units", min_length=1, max_length=30)
    is_demo: bool = False

    @model_validator(mode="after")
    def validate_quantities(self):
        if self.allocated_quantity > self.total_quantity:
            raise ValueError("allocated_quantity cannot exceed total_quantity")
        return self


class ResourceUpdate(BaseModel):
    resource_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    category: Optional[str] = Field(default=None, min_length=2, max_length=60)
    region: Optional[str] = Field(default=None, min_length=2, max_length=60)
    total_quantity: Optional[int] = Field(default=None, ge=1, le=100000)
    allocated_quantity: Optional[int] = Field(default=None, ge=0, le=100000)
    allocated_to: Optional[str] = Field(default=None, max_length=120)
    availability: Optional[str] = Field(default=None, max_length=40)
    unit: Optional[str] = Field(default=None, min_length=1, max_length=30)


class ResourceAllocateRequest(BaseModel):
    quantity: int = Field(..., ge=1, le=100000)
    allocated_to: str = Field(..., min_length=2, max_length=120)


# --- Admin: User & Rescue Authority Management ---
ALLOWED_USER_ROLES = {"ADMIN", "RESCUE_AUTHORITY", "responder", "USER"}


class AdminUserCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=80)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    role: str = Field(default="RESCUE_AUTHORITY", min_length=2, max_length=40)
    organization: str = Field(default="", max_length=120)
    region: str = Field(default="Metro Basin", min_length=2, max_length=60)
    is_active: bool = True

    @model_validator(mode="after")
    def validate_role(self):
        cleaned = self.role.strip()
        if cleaned not in ALLOWED_USER_ROLES:
            raise ValueError(
                f"Role must be one of: {', '.join(sorted(ALLOWED_USER_ROLES))}"
            )
        self.role = cleaned
        return self


class AdminUserUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=80)
    email: Optional[EmailStr] = None
    password: Optional[str] = Field(default=None, min_length=8, max_length=128)
    role: Optional[str] = Field(default=None, min_length=2, max_length=40)
    organization: Optional[str] = Field(default=None, max_length=120)
    region: Optional[str] = Field(default=None, min_length=2, max_length=60)
    is_active: Optional[bool] = None

    @model_validator(mode="after")
    def validate_role(self):
        if self.role is not None:
            cleaned = self.role.strip()
            if cleaned not in ALLOWED_USER_ROLES:
                raise ValueError(
                    f"Role must be one of: {', '.join(sorted(ALLOWED_USER_ROLES))}"
                )
            self.role = cleaned
        return self


# --- Admin: Disaster Alerts ---
class AlertCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=160)
    severity: str = Field(default="High", min_length=2, max_length=30)
    region: str = Field(..., min_length=2, max_length=60)
    status: str = Field(default="Active", min_length=2, max_length=30)
    summary: str = Field(..., min_length=3, max_length=500)
    is_demo: bool = False


class AlertUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=3, max_length=160)
    severity: Optional[str] = Field(default=None, min_length=2, max_length=30)
    region: Optional[str] = Field(default=None, min_length=2, max_length=60)
    status: Optional[str] = Field(default=None, min_length=2, max_length=30)
    summary: Optional[str] = Field(default=None, min_length=3, max_length=500)


# --- Admin: System Settings ---
class SettingsUpdateRequest(BaseModel):
    settings: dict[str, str] = Field(..., min_length=1)


# --- Rescue Authority ---
class RescueRequestCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=160)
    description: str = Field(..., min_length=3, max_length=600)
    location: str = Field(..., min_length=2, max_length=160)
    region: Optional[str] = Field(default=None, min_length=2, max_length=60)
    severity: str = Field(default="High", min_length=2, max_length=30)
    priority: str = Field(default="High", min_length=2, max_length=30)
    affected_people: int = Field(default=0, ge=0, le=1000000)
    requested_by: str = Field(default="Field Dispatch", min_length=2, max_length=120)


class RescueRequestStatusUpdate(BaseModel):
    status: str = Field(..., min_length=2, max_length=30)
    assigned_team_id: Optional[int] = Field(default=None, ge=1)
    notes: Optional[str] = Field(default=None, max_length=400)


class RescueMissionUpdate(BaseModel):
    status: Optional[str] = Field(default=None, min_length=2, max_length=30)
    assigned_team_id: Optional[int] = Field(default=None, ge=1)
    notes: Optional[str] = Field(default=None, max_length=400)


class RescueIncidentStatusUpdate(BaseModel):
    status: str = Field(..., min_length=2, max_length=30)


class RescueTeamStatusUpdate(BaseModel):
    availability: Optional[str] = Field(default=None, min_length=2, max_length=40)
    deployment_status: Optional[str] = Field(default=None, min_length=2, max_length=60)
    assigned_zone: Optional[str] = Field(default=None, min_length=2, max_length=120)


# --- Real-Time Disaster Monitoring ---
ALLOWED_ALERT_LEVELS = {"Critical", "High", "Moderate", "Low"}
ALLOWED_DISASTER_STATUSES = {
    "Active",
    "Escalating",
    "Monitoring",
    "Contained",
    "Resolved",
}


class MonitoringIncidentCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=160)
    disaster_type: str = Field(..., min_length=2, max_length=40)
    disaster_status: str = Field(default="Active", min_length=2, max_length=30)
    alert_level: str = Field(default="High", min_length=2, max_length=30)
    affected_area: str = Field(..., min_length=2, max_length=160)
    region: str = Field(default="Metro Basin", min_length=2, max_length=60)
    latitude: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    magnitude_or_metric: str = Field(default="", max_length=120)
    summary: str = Field(default="", max_length=500)

    @model_validator(mode="after")
    def validate_enums(self):
        if self.alert_level not in ALLOWED_ALERT_LEVELS:
            raise ValueError(
                f"alert_level must be one of: {', '.join(sorted(ALLOWED_ALERT_LEVELS))}"
            )
        if self.disaster_status not in ALLOWED_DISASTER_STATUSES:
            raise ValueError(
                f"disaster_status must be one of: {', '.join(sorted(ALLOWED_DISASTER_STATUSES))}"
            )
        return self


class MonitoringIncidentUpdate(BaseModel):
    disaster_status: Optional[str] = Field(default=None, min_length=2, max_length=30)
    alert_level: Optional[str] = Field(default=None, min_length=2, max_length=30)
    affected_area: Optional[str] = Field(default=None, min_length=2, max_length=160)
    region: Optional[str] = Field(default=None, min_length=2, max_length=60)
    magnitude_or_metric: Optional[str] = Field(default=None, max_length=120)
    summary: Optional[str] = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def validate_enums(self):
        if self.alert_level is not None and self.alert_level not in ALLOWED_ALERT_LEVELS:
            raise ValueError(
                f"alert_level must be one of: {', '.join(sorted(ALLOWED_ALERT_LEVELS))}"
            )
        if (
            self.disaster_status is not None
            and self.disaster_status not in ALLOWED_DISASTER_STATUSES
        ):
            raise ValueError(
                f"disaster_status must be one of: {', '.join(sorted(ALLOWED_DISASTER_STATUSES))}"
            )
        return self


# --- AI Risk Prediction ---
class RiskPredictionRunRequest(BaseModel):
    region: str = Field(default="Metro Basin", min_length=2, max_length=60)
    timeframe: str = Field(default="24h", min_length=2, max_length=10)
    precipitation_mm: Optional[float] = Field(default=None, ge=0.0, le=500.0)
    cum_24h_precip_mm: Optional[float] = Field(default=None, ge=0.0, le=1500.0)
    wind_speed_kmh: Optional[float] = Field(default=None, ge=0.0, le=350.0)
    wind_gusts_kmh: Optional[float] = Field(default=None, ge=0.0, le=450.0)
    temperature_c: Optional[float] = Field(default=None, ge=-40.0, le=65.0)
    humidity_pct: Optional[float] = Field(default=None, ge=0.0, le=100.0)
    surface_pressure_hpa: Optional[float] = Field(default=None, ge=850.0, le=1060.0)
    seismic_index: Optional[float] = Field(default=None, ge=0.0, le=10.0)

    @model_validator(mode="after")
    def validate_timeframe(self):
        if self.timeframe not in {"24h", "72h", "7d"}:
            raise ValueError("timeframe must be one of: 24h, 72h, 7d")
        return self


# --- Emergency Alerts & SOS ---
class SosRequestCreate(BaseModel):
    category: str = Field(..., min_length=2, max_length=60)
    location: str = Field(..., min_length=2, max_length=160)
    region: str = Field(default="Metro Basin", min_length=2, max_length=60)
    notes: str = Field(default="", max_length=500)
    affected_people: int = Field(default=1, ge=1, le=100000)
