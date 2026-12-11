import os
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

DEFAULT_DB_PATH = Path(__file__).resolve().parent.parent / "disastershield.db"


def get_db_path() -> Path:
    env_path = os.getenv("DISASTERSHIELD_DB_PATH")
    if env_path:
        return Path(env_path)
    return DEFAULT_DB_PATH


def get_connection() -> sqlite3.Connection:
    db_path = get_db_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")


def init_db() -> None:
    conn = get_connection()
    try:
        cursor = conn.cursor()

        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'USER',
                organization TEXT NOT NULL DEFAULT '',
                region TEXT NOT NULL DEFAULT 'Metro Basin',
                is_active INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL
            )
            """
        )

        # Safe column migration for existing SQLite databases
        existing_user_cols = {
            row[1]
            for row in cursor.execute("PRAGMA table_info(users)").fetchall()
        }
        if "organization" not in existing_user_cols:
            cursor.execute(
                "ALTER TABLE users ADD COLUMN organization TEXT NOT NULL DEFAULT ''"
            )
        if "region" not in existing_user_cols:
            cursor.execute(
                "ALTER TABLE users ADD COLUMN region TEXT NOT NULL DEFAULT 'Metro Basin'"
            )
        if "is_active" not in existing_user_cols:
            cursor.execute(
                "ALTER TABLE users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1"
            )

        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS disaster_alerts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                severity TEXT NOT NULL,
                region TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'Active',
                summary TEXT NOT NULL,
                is_demo INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )

        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS system_settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )

        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS revoked_tokens (
                jti TEXT PRIMARY KEY,
                revoked_at TEXT NOT NULL
            )
            """
        )

        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS ambulances (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                vehicle_id TEXT NOT NULL UNIQUE,
                location TEXT NOT NULL,
                region TEXT NOT NULL,
                availability TEXT NOT NULL,
                assigned_to TEXT NOT NULL DEFAULT 'Unassigned',
                notes TEXT NOT NULL DEFAULT '',
                is_demo INTEGER NOT NULL DEFAULT 0,
                updated_at TEXT NOT NULL
            )
            """
        )

        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS hospitals (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                region TEXT NOT NULL,
                address TEXT NOT NULL,
                total_beds INTEGER NOT NULL,
                available_beds INTEGER NOT NULL,
                icu_total INTEGER NOT NULL,
                icu_available INTEGER NOT NULL,
                availability TEXT NOT NULL,
                contact_demo TEXT NOT NULL DEFAULT 'Ext. 000',
                is_demo INTEGER NOT NULL DEFAULT 0,
                updated_at TEXT NOT NULL
            )
            """
        )

        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS fire_rescue_teams (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                team_code TEXT NOT NULL UNIQUE,
                name TEXT NOT NULL,
                station TEXT NOT NULL,
                region TEXT NOT NULL,
                members_count INTEGER NOT NULL,
                availability TEXT NOT NULL,
                deployment_status TEXT NOT NULL,
                assigned_zone TEXT NOT NULL DEFAULT 'Standby Base',
                is_demo INTEGER NOT NULL DEFAULT 0,
                updated_at TEXT NOT NULL
            )
            """
        )

        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS emergency_resources (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                resource_name TEXT NOT NULL,
                category TEXT NOT NULL,
                region TEXT NOT NULL,
                total_quantity INTEGER NOT NULL,
                allocated_quantity INTEGER NOT NULL DEFAULT 0,
                allocated_to TEXT NOT NULL DEFAULT 'Central Reserve',
                availability TEXT NOT NULL,
                unit TEXT NOT NULL DEFAULT 'units',
                is_demo INTEGER NOT NULL DEFAULT 0,
                updated_at TEXT NOT NULL
            )
            """
        )

        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS rescue_requests (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                description TEXT NOT NULL,
                location TEXT NOT NULL,
                region TEXT NOT NULL,
                severity TEXT NOT NULL DEFAULT 'High',
                status TEXT NOT NULL DEFAULT 'Pending',
                requested_by TEXT NOT NULL DEFAULT 'System',
                assigned_authority_id INTEGER,
                assigned_authority_name TEXT DEFAULT '',
                affected_people INTEGER NOT NULL DEFAULT 0,
                priority TEXT NOT NULL DEFAULT 'Medium',
                is_demo INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (assigned_authority_id) REFERENCES users(id)
            )
            """
        )

        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS rescue_missions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                request_id INTEGER NOT NULL,
                mission_code TEXT NOT NULL UNIQUE,
                title TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'Accepted',
                assigned_team_id INTEGER,
                assigned_team_name TEXT DEFAULT '',
                assigned_authority_id INTEGER,
                assigned_authority_name TEXT DEFAULT '',
                location TEXT NOT NULL,
                region TEXT NOT NULL,
                started_at TEXT,
                completed_at TEXT,
                notes TEXT DEFAULT '',
                is_demo INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (request_id) REFERENCES rescue_requests(id),
                FOREIGN KEY (assigned_team_id) REFERENCES fire_rescue_teams(id),
                FOREIGN KEY (assigned_authority_id) REFERENCES users(id)
            )
            """
        )

        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS monitoring_incidents (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                external_id TEXT UNIQUE,
                source TEXT NOT NULL,
                title TEXT NOT NULL,
                disaster_type TEXT NOT NULL,
                disaster_status TEXT NOT NULL DEFAULT 'Active',
                alert_level TEXT NOT NULL DEFAULT 'Moderate',
                affected_area TEXT NOT NULL,
                region TEXT NOT NULL DEFAULT 'Global Feed',
                latitude REAL,
                longitude REAL,
                magnitude_or_metric TEXT NOT NULL DEFAULT '',
                summary TEXT NOT NULL DEFAULT '',
                source_url TEXT NOT NULL DEFAULT '',
                occurred_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )

        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS monitoring_sync_log (
                source TEXT PRIMARY KEY,
                status TEXT NOT NULL,
                fetched_count INTEGER NOT NULL DEFAULT 0,
                message TEXT NOT NULL DEFAULT '',
                last_synced_at TEXT NOT NULL
            )
            """
        )

        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS risk_predictions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                region TEXT NOT NULL,
                hazard_type TEXT NOT NULL,
                timeframe TEXT NOT NULL,
                risk_score REAL NOT NULL,
                risk_level TEXT NOT NULL,
                confidence REAL NOT NULL,
                model_name TEXT NOT NULL,
                model_accuracy REAL NOT NULL,
                data_source TEXT NOT NULL,
                input_features_json TEXT NOT NULL,
                drivers_json TEXT NOT NULL,
                trajectory_json TEXT NOT NULL,
                summary TEXT NOT NULL,
                created_by TEXT NOT NULL DEFAULT 'System',
                created_at TEXT NOT NULL
            )
            """
        )

        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS alert_acknowledgements (
                alert_id INTEGER NOT NULL,
                user_id INTEGER NOT NULL,
                acknowledged_at TEXT NOT NULL,
                PRIMARY KEY (alert_id, user_id),
                FOREIGN KEY (alert_id) REFERENCES disaster_alerts(id) ON DELETE CASCADE,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
            """
        )

        cols = {
            row[1]
            for row in cursor.execute("PRAGMA table_info(rescue_requests)").fetchall()
        }
        if "user_id" not in cols:
            cursor.execute("ALTER TABLE rescue_requests ADD COLUMN user_id INTEGER")

        conn.commit()
        cleanup_legacy_demo_markers(conn)
        seed_initial_data(conn)
    finally:
        conn.close()


def cleanup_legacy_demo_markers(conn: sqlite3.Connection) -> None:
    """Normalize existing seeded operational rows to remove legacy demo labels while preserving records and users."""
    cursor = conn.cursor()
    cursor.execute(
        """
        UPDATE ambulances
        SET vehicle_id = REPLACE(vehicle_id, '-DEMO-', '-'),
            notes = TRIM(REPLACE(notes, '(Demo)', '')),
            is_demo = 0
        WHERE is_demo != 0
           OR vehicle_id LIKE '%-DEMO-%'
           OR notes LIKE '%(Demo)%'
        """
    )
    cursor.execute(
        """
        UPDATE hospitals
        SET name = TRIM(REPLACE(name, '(Demo)', '')),
            contact_demo = REPLACE(contact_demo, 'Demo Ext.', 'Ext.'),
            is_demo = 0
        WHERE is_demo != 0
           OR name LIKE '%(Demo)%'
           OR contact_demo LIKE '%Demo Ext.%'
        """
    )
    cursor.execute(
        """
        UPDATE fire_rescue_teams
        SET team_code = REPLACE(team_code, '-DEMO-', '-'),
            name = TRIM(REPLACE(name, '(Demo)', '')),
            is_demo = 0
        WHERE is_demo != 0
           OR team_code LIKE '%-DEMO-%'
           OR name LIKE '%(Demo)%'
        """
    )
    cursor.execute(
        """
        UPDATE emergency_resources
        SET resource_name = TRIM(REPLACE(resource_name, '(Demo)', '')),
            allocated_to = REPLACE(allocated_to, '-DEMO-', '-'),
            is_demo = 0
        WHERE is_demo != 0
           OR resource_name LIKE '%(Demo)%'
           OR allocated_to LIKE '%-DEMO-%'
        """
    )
    cursor.execute(
        """
        UPDATE disaster_alerts
        SET title = TRIM(REPLACE(title, '(Demo)', '')),
            summary = TRIM(REPLACE(REPLACE(summary, 'Simulated ', ''), 'Sample ', '')),
            is_demo = 0
        WHERE is_demo != 0
           OR title LIKE '%(Demo)%'
           OR summary LIKE 'Simulated %'
           OR summary LIKE 'Sample %'
        """
    )
    cursor.execute(
        """
        UPDATE rescue_requests
        SET title = TRIM(REPLACE(title, '(Demo)', '')),
            is_demo = 0
        WHERE is_demo != 0
           OR title LIKE '%(Demo)%'
        """
    )
    cursor.execute("DELETE FROM system_settings WHERE key = 'demo_simulation_mode'")
    conn.commit()


def seed_initial_data(conn: sqlite3.Connection) -> None:
    """Seed baseline operational records only when each table is empty."""
    now = utc_now_iso()
    cursor = conn.cursor()

    if cursor.execute("SELECT COUNT(*) FROM ambulances").fetchone()[0] == 0:
        cursor.executemany(
            """
            INSERT INTO ambulances
            (vehicle_id, location, region, availability, assigned_to, notes, is_demo, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, 0, ?)
            """,
            [
                (
                    "AMB-101",
                    "Sector 4 Civic Avenue",
                    "Metro Basin",
                    "Available",
                    "Standby — Metro General",
                    "ALS unit equipped for flood evacuation",
                    now,
                ),
                (
                    "AMB-104",
                    "East Harbor Boulevard",
                    "Coastal Zone",
                    "Deployed",
                    "Coastal Care Staging",
                    "Supporting Cyclone Watch Zone B-4",
                    now,
                ),
                (
                    "AMB-109",
                    "North Ridge Junction",
                    "Highland Sector",
                    "Available",
                    "Standby — Highland Hub",
                    "4x4 mountain rescue ambulance",
                    now,
                ),
                (
                    "AMB-112",
                    "Riverfront Depot",
                    "Metro Basin",
                    "Maintenance",
                    "Depot Bay 2",
                    "Routine telemetry check",
                    now,
                ),
            ],
        )

    if cursor.execute("SELECT COUNT(*) FROM hospitals").fetchone()[0] == 0:
        cursor.executemany(
            """
            INSERT INTO hospitals
            (name, region, address, total_beds, available_beds, icu_total, icu_available, availability, contact_demo, is_demo, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
            """,
            [
                (
                    "Metro General Trauma Hospital",
                    "Metro Basin",
                    "Sector 4 Civic Avenue, Metro Basin",
                    180,
                    34,
                    28,
                    8,
                    "Available",
                    "Ext. 201",
                    now,
                ),
                (
                    "Coastal Care Emergency Medical",
                    "Coastal Zone",
                    "East Harbor Boulevard, Coastal Zone",
                    140,
                    14,
                    22,
                    3,
                    "High Load",
                    "Ext. 312",
                    now,
                ),
                (
                    "Highland Valley Medical Center",
                    "Highland Sector",
                    "Upper Valley Transit Plaza",
                    95,
                    29,
                    14,
                    6,
                    "Available",
                    "Ext. 509",
                    now,
                ),
            ],
        )

    if cursor.execute("SELECT COUNT(*) FROM fire_rescue_teams").fetchone()[0] == 0:
        cursor.executemany(
            """
            INSERT INTO fire_rescue_teams
            (team_code, name, station, region, members_count, availability, deployment_status, assigned_zone, is_demo, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
            """,
            [
                (
                    "FRT-04",
                    "Rapid Wildfire & Tanker Squad",
                    "Fire Station 04",
                    "Highland Sector",
                    14,
                    "Deployed",
                    "Active Containment",
                    "North Ridge Timber Corridor",
                    now,
                ),
                (
                    "FRT-07",
                    "Swiftwater & Flood Rescue Unit",
                    "Central Fire & Hazmat Command",
                    "Metro Basin",
                    12,
                    "Available",
                    "Standby",
                    "Lower River Basin Staging",
                    now,
                ),
                (
                    "FRT-11",
                    "Coastal Search & Heavy Extraction",
                    "East Pier Rescue Base",
                    "Coastal Zone",
                    10,
                    "Standby",
                    "En Route Staging",
                    "Harbor Relief Hub #2",
                    now,
                ),
            ],
        )

    if cursor.execute("SELECT COUNT(*) FROM emergency_resources").fetchone()[0] == 0:
        cursor.executemany(
            """
            INSERT INTO emergency_resources
            (resource_name, category, region, total_quantity, allocated_quantity, allocated_to, availability, unit, is_demo, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
            """,
            [
                (
                    "Inflatable Rescue Boats",
                    "Water Rescue",
                    "Metro Basin",
                    16,
                    9,
                    "FRT-07 • Lower River Basin",
                    "Available",
                    "boats",
                    now,
                ),
                (
                    "Mobile Oxygen & Trauma Kits",
                    "Medical",
                    "Coastal Zone",
                    80,
                    68,
                    "Coastal Care Emergency Medical",
                    "Low Stock",
                    "kits",
                    now,
                ),
                (
                    "Portable Diesel Generators",
                    "Power & Shelter",
                    "Coastal Zone",
                    24,
                    14,
                    "Harbor Relief Hub #2",
                    "Available",
                    "units",
                    now,
                ),
                (
                    "Thermal Drone & Comms Packs",
                    "Search & Recon",
                    "Highland Sector",
                    12,
                    12,
                    "FRT-04 • North Ridge",
                    "Fully Allocated",
                    "packs",
                    now,
                ),
            ],
        )

    if cursor.execute("SELECT COUNT(*) FROM disaster_alerts").fetchone()[0] == 0:
        cursor.executemany(
            """
            INSERT INTO disaster_alerts
            (title, severity, region, status, summary, is_demo, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, 0, ?, ?)
            """,
            [
                (
                    "Flash Flood Warning — Lower River Basin",
                    "Critical",
                    "Metro Basin",
                    "Active",
                    "River gauge crossed 4.2m caution mark.",
                    now,
                    now,
                ),
                (
                    "Cyclone Gale Advisory — Coastal Zone B-4",
                    "Critical",
                    "Coastal Zone",
                    "Active",
                    "Meteorological telemetry indicates sustained gusts up to 96 km/h.",
                    now,
                    now,
                ),
                (
                    "Wildfire Smoke & Perimeter Alert — North Ridge",
                    "High",
                    "Highland Sector",
                    "Active",
                    "Elevated thermal anomaly near Highland Timber Reserve.",
                    now,
                    now,
                ),
                (
                    "Slope Saturation Watch — Highway 9 Corridor",
                    "Moderate",
                    "Highland Sector",
                    "Monitoring",
                    "Soil moisture index exceeded 82% threshold.",
                    now,
                    now,
                ),
            ],
        )

    default_settings = [
        ("default_region", "All Regions"),
        ("alert_threshold_score", "75"),
        ("maintenance_banner", "false"),
    ]
    for k, v in default_settings:
        cursor.execute(
            "INSERT OR IGNORE INTO system_settings (key, value, updated_at) VALUES (?, ?, ?)",
            (k, v, now),
        )

    from app.security import hash_password

    admin_count = cursor.execute(
        "SELECT COUNT(*) FROM users WHERE UPPER(role) = 'ADMIN'"
    ).fetchone()[0]
    if admin_count == 0:
        admin_email = (
            os.getenv("DISASTERSHIELD_ADMIN_EMAIL", "admin@disastershield.ai")
            .strip()
            .lower()
        )
        admin_password = os.getenv("DISASTERSHIELD_ADMIN_PASSWORD", "Admin@12345")
        existing_admin_email = cursor.execute(
            "SELECT id FROM users WHERE LOWER(email) = ?", (admin_email,)
        ).fetchone()
        if not existing_admin_email:
            cursor.execute(
                """
                INSERT INTO users (name, email, password_hash, role, organization, region, is_active, created_at)
                VALUES (?, ?, ?, 'ADMIN', ?, ?, 1, ?)
                """,
                (
                    "System Administrator",
                    admin_email,
                    hash_password(admin_password),
                    "DisasterShield Command HQ",
                    "All Regions",
                    now,
                ),
            )

    authority_count = cursor.execute(
        "SELECT COUNT(*) FROM users WHERE UPPER(role) = 'RESCUE_AUTHORITY'"
    ).fetchone()[0]
    if authority_count == 0:
        default_authorities = [
            (
                "Capt. Elena Vance",
                "elena.vance@coastal-rescue.demo",
                "AuthorityDemo@123",
                "RESCUE_AUTHORITY",
                "Coastal Guard & Cyclone Command",
                "Coastal Zone",
            ),
            (
                "Cmdr. Vikram Rao",
                "vikram.rao@metro-rescue.demo",
                "AuthorityDemo@123",
                "RESCUE_AUTHORITY",
                "Metro Basin Emergency Authority",
                "Metro Basin",
            ),
            (
                "Chief Maya Lin",
                "maya.lin@highland-sar.demo",
                "AuthorityDemo@123",
                "RESCUE_AUTHORITY",
                "Highland Search & Rescue Command",
                "Highland Sector",
            ),
        ]
        for name, email, raw_pw, role, org, region in default_authorities:
            exists = cursor.execute(
                "SELECT id FROM users WHERE LOWER(email) = ?", (email,)
            ).fetchone()
            if not exists:
                cursor.execute(
                    """
                    INSERT INTO users (name, email, password_hash, role, organization, region, is_active, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, 1, ?)
                    """,
                    (name, email, hash_password(raw_pw), role, org, region, now),
                )


    if cursor.execute("SELECT COUNT(*) FROM rescue_requests").fetchone()[0] == 0:
        cursor.executemany(
            """
            INSERT INTO rescue_requests
            (title, description, location, region, severity, status, requested_by, affected_people, priority, is_demo, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
            """,
            [
                ("Flash Flood Evacuation - Lower River Basin", "Residents trapped in flooded homes near riverbank. Water level rising rapidly.", "Lower River Basin, Sector 7", "Metro Basin", "Critical", "Pending", "Metro Basin Emergency Ops", 45, "High", now, now),
                ("Cyclone Shelter Assistance - Coastal Zone B-4", "Families seeking shelter at Harbor Relief Hub. Need medical assistance and supplies.", "Harbor Relief Hub #2, East Pier", "Coastal Zone", "High", "Pending", "Coastal Guard Command", 120, "High", now, now),
                ("Wildfire Evacuation Support - North Ridge", "Smoke inhalation cases reported. Evacuation routes compromised by fallen trees.", "North Ridge Timber Corridor", "Highland Sector", "Critical", "Accepted", "Highland Fire Command", 28, "Critical", now, now),
                ("Landslide Road Clearance - Highway 9", "Debris blocking Highway 9 corridor. Vehicles stranded, need clearance team.", "Highway 9, Mile Marker 42", "Highland Sector", "Moderate", "In Progress", "Highland Transport Authority", 15, "Medium", now, now),
            ],
        )

    conn.commit()


seed_demo_data = seed_initial_data
