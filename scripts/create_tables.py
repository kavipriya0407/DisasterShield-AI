import sqlite3
import sys
sys.path.insert(0, 'backend')

conn = sqlite3.connect('backend/disastershield.db')
cursor = conn.cursor()

# Create rescue_requests table
cursor.execute('''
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
    is_demo INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (assigned_authority_id) REFERENCES users(id)
)
''')

# Create rescue_missions table
cursor.execute('''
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
    is_demo INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (request_id) REFERENCES rescue_requests(id),
    FOREIGN KEY (assigned_team_id) REFERENCES fire_rescue_teams(id),
    FOREIGN KEY (assigned_authority_id) REFERENCES users(id)
)
''')

conn.commit()
print('Tables created successfully')

# Insert seed data
from datetime import datetime, timezone
now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")

cursor.executemany('''
INSERT INTO rescue_requests
(title, description, location, region, severity, status, requested_by, affected_people, priority, is_demo, created_at, updated_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
''', [
    (
        "Flash Flood Evacuation - Lower River Basin (Demo)",
        "Residents trapped in flooded homes near riverbank. Water level rising rapidly.",
        "Lower River Basin, Sector 7",
        "Metro Basin",
        "Critical",
        "Pending",
        "Metro Basin Emergency Ops",
        45,
        "High",
        now,
        now,
    ),
    (
        "Cyclone Shelter Assistance - Coastal Zone B-4 (Demo)",
        "Families seeking shelter at Harbor Relief Hub. Need medical assistance and supplies.",
        "Harbor Relief Hub #2, East Pier",
        "Coastal Zone",
        "High",
        "Pending",
        "Coastal Guard Command",
        120,
        "High",
        now,
        now,
    ),
    (
        "Wildfire Evacuation Support - North Ridge (Demo)",
        "Smoke inhalation cases reported. Evacuation routes compromised by fallen trees.",
        "North Ridge Timber Corridor",
        "Highland Sector",
        "Critical",
        "Accepted",
        "Highland Fire Command",
        28,
        "Critical",
        now,
        now,
    ),
    (
        "Landslide Road Clearance - Highway 9 (Demo)",
        "Debris blocking Highway 9 corridor. Vehicles stranded, need clearance team.",
        "Highway 9, Mile Marker 42",
        "Highland Sector",
        "Moderate",
        "In Progress",
        "Highland Transport Authority",
        15,
        "Medium",
        now,
        now,
    ),
])

conn.commit()
print('Seed data inserted')

# Check tables
cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'rescue%'")
print('Rescue tables:', cursor.fetchall())

cursor.execute("SELECT COUNT(*) FROM rescue_requests")
print('Rescue requests count:', cursor.fetchone()[0])

conn.close()
print('Done')
