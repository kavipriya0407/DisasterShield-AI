import sys
sys.path.insert(0, "backend")
from fastapi.testclient import TestClient
from app.main import app
from app.database import init_db
init_db()
c = TestClient(app)
def login(email, pw):
    r = c.post("/api/auth/login", json={"email": email, "password": pw})
    print(email, "login", r.status_code)
    return r.json().get("access_token") if r.status_code == 200 else None
ra = login("elena.vance@coastal-rescue.demo", "AuthorityDemo@123")
admin = login("admin@disastershield.ai", "Admin@12345")
user = login("verify.user@example.com", "StrongPassword123!")
if not user:
    print("create via admin", c.post("/api/admin/users", headers={"Authorization": f"Bearer {admin}"}, json={"name": "Verify User", "email": "verify.user@example.com", "password": "StrongPassword123!", "role": "USER"}).status_code)
    user = login("verify.user@example.com", "StrongPassword123!")
def h(t):
    return {"Authorization": f"Bearer {t}"}
print("RA overview", c.get("/api/rescue/overview", headers=h(ra)).status_code)
print("ADMIN rescue (expect 403)", c.get("/api/rescue/overview", headers=h(admin)).status_code)
print("USER rescue (expect 403)", c.get("/api/rescue/overview", headers=h(user)).status_code)
reqs = c.get("/api/rescue/requests", headers=h(ra)).json()
print("RA requests", len(reqs), [r["status"] for r in reqs])
pending = [r for r in reqs if r["status"] == "Pending"]
if pending:
    rid = pending[0]["id"]
    r1 = c.patch(f"/api/rescue/requests/{rid}/status", headers=h(ra), json={"status": "Accepted"})
    print("PATCH request Accepted", r1.status_code, r1.json().get("status"))
    missions = c.get("/api/rescue/missions", headers=h(ra)).json()
    print("missions after accept", len(missions), [m["status"] for m in missions])
    if missions:
        mid = missions[0]["id"]
        r2 = c.patch(f"/api/rescue/missions/{mid}/status", headers=h(ra), json={"status": "In Progress"})
        print("PATCH mission In Progress", r2.status_code, r2.json().get("status"))
        r3 = c.patch(f"/api/rescue/missions/{mid}/status", headers=h(ra), json={"status": "Completed"})
        print("PATCH mission Completed", r3.status_code, r3.json().get("status"))
print("incidents", c.get("/api/rescue/incidents", headers=h(ra)).status_code)
print("teams", c.get("/api/rescue/teams", headers=h(ra)).status_code)
print("VERIFY DONE")
