import sys
from pathlib import Path
from fastapi.testclient import TestClient

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT / "backend"))

from app.main import app
from app.database import init_db

init_db()
client = TestClient(app)
results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond), detail))
    print(("PASS" if cond else "FAIL"), name, detail)
def login(email, pw):
    r = c.post("/api/auth/login", json={"email": email, "password": pw})
    return r
def h(t):
    return {"Authorization": f"Bearer {t}"}
# --- accounts ---
r = login("admin@disastershield.ai", "Admin@12345")
check("ADMIN login", r.status_code == 200 and r.json()["user"]["role"] == "ADMIN", f"status={r.status_code}")
admin = r.json()["access_token"]
r = login("elena.vance@coastal-rescue.demo", "AuthorityDemo@123")
check("RESCUE_AUTHORITY login (Elena)", r.status_code == 200 and r.json()["user"]["role"] == "RESCUE_AUTHORITY", f"status={r.status_code} region={r.json().get('user',{}).get('region')}")
ra = r.json()["access_token"]
r = login("vikram.rao@metro-rescue.demo", "AuthorityDemo@123")
check("RESCUE_AUTHORITY login (Vikram)", r.status_code == 200, f"status={r.status_code}")
ra2 = r.json()["access_token"]
# USER account via admin API (idempotent)
c.post("/api/admin/users", headers=h(admin), json={"name": "Verify User", "email": "verify.user@example.com", "password": "StrongPassword123!", "role": "USER"})
r = login("verify.user@example.com", "StrongPassword123!")
check("USER login", r.status_code == 200, f"status={r.status_code}")
user = r.json()["access_token"] if r.status_code == 200 else ""
# --- RBAC matrix ---
for label, tok, path, expect in [
    ("USER->ADMIN overview 403", user, "/api/admin/overview", 403),
    ("USER->ADMIN users 403", user, "/api/admin/users", 403),
    ("USER->RESCUE overview 403", user, "/api/rescue/overview", 403),
    ("USER->RESCUE requests 403", user, "/api/rescue/requests", 403),
    ("ADMIN->RESCUE overview 403", admin, "/api/rescue/overview", 403),
    ("ADMIN->RESCUE requests 403", admin, "/api/rescue/requests", 403),
    ("RA->ADMIN overview 403", ra, "/api/admin/overview", 403),
    ("ADMIN->ADMIN overview 200", admin, "/api/admin/overview", 200),
    ("RA->RESCUE overview 200", ra, "/api/rescue/overview", 200),
    ("USER->services summary 200", user, "/api/services/summary", 200),
    ("no-token rescue 401", "", "/api/rescue/overview", 401),
]:
    resp = c.get(path, headers=h(tok) if tok else {})
    check(label, resp.status_code == expect, f"got={resp.status_code} expect={expect}")
# --- rescue flow ---
reqs = c.get("/api/rescue/requests", headers=h(ra)).json()
pending = [x for x in reqs if x["status"] == "Pending"]
check("RA sees pending requests", len(pending) >= 1, f"pending={len(pending)} total={len(reqs)}")
if pending:
    rid = pending[0]["id"]
    resp = c.patch(f"/api/rescue/requests/{rid}/status", headers=h(ra), json={"status": "Accepted"})
    check("Accept request", resp.status_code == 200 and resp.json().get("status") == "Accepted", f"status={resp.status_code}")
    missions = c.get("/api/rescue/missions", headers=h(ra)).json()
    mine = [m for m in missions if m["request_id"] == rid]
    check("Mission auto-created on accept", len(mine) == 1, f"missions={len(missions)}")
    if mine:
        mid = mine[0]["id"]
        resp = c.patch(f"/api/rescue/missions/{mid}/status", headers=h(ra), json={"status": "In Progress"})
        check("Mission -> In Progress", resp.status_code == 200 and resp.json().get("status") == "In Progress", f"status={resp.status_code}")
        resp = c.patch(f"/api/rescue/missions/{mid}/status", headers=h(ra), json={"status": "Completed"})
        check("Mission -> Completed", resp.status_code == 200 and resp.json().get("status") == "Completed", f"status={resp.status_code}")
        after = c.get("/api/rescue/requests", headers=h(ra)).json()
        linked = [x for x in after if x["id"] == rid]
        check("Linked request Completed", linked and linked[0]["status"] == "Completed", f"{linked[0]['status'] if linked else 'missing'}")
    resp = c.patch(f"/api/rescue/requests/{rid}/status", headers=h(ra), json={"status": "Bogus"})
    check("Invalid status rejected", resp.status_code == 422, f"status={resp.status_code}")
for label, path in [("incidents", "/api/rescue/incidents"), ("teams", "/api/rescue/teams"), ("missions", "/api/rescue/missions")]:
    resp = c.get(path, headers=h(ra))
    check(f"RA {label} 200", resp.status_code == 200, f"count={len(resp.json()) if resp.status_code==200 else resp.status_code}")
passed = sum(1 for _, ok, _ in results if ok)
print(f"TOTAL {passed}/{len(results)} passed")
print("VERIFY_FULL_DONE")
