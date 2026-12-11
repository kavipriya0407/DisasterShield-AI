from fastapi.testclient import TestClient
import sys
sys.path.insert(0, 'backend')
from app.main import app

client = TestClient(app)

# Login as rescue authority
r = client.post('/api/auth/login', json={'email': 'elena.vance@coastal-rescue.demo', 'password': 'AuthorityDemo@123'})
print('Login:', r.status_code)
token = r.json()['access_token']
headers = {'Authorization': f'Bearer {token}'}

# Test overview
r2 = client.get('/api/rescue/overview', headers=headers)
print('Overview:', r2.status_code)
if r2.status_code == 200:
    data = r2.json()
    print('  Incidents:', data['incidents'])
    print('  Requests:', data['requests'])
    print('  Missions:', data['missions'])
    print('  Teams:', data['teams'])

# Test requests
r3 = client.get('/api/rescue/requests', headers=headers)
print('Requests:', r3.status_code, 'count:', len(r3.json()) if r3.status_code == 200 else r3.text)

# Test incidents
r4 = client.get('/api/rescue/incidents', headers=headers)
print('Incidents:', r4.status_code, 'count:', len(r4.json()) if r4.status_code == 200 else r4.text)

# Test teams
r5 = client.get('/api/rescue/teams', headers=headers)
print('Teams:', r5.status_code, 'count:', len(r5.json()) if r5.status_code == 200 else r5.text)

# Test missions
r6 = client.get('/api/rescue/missions', headers=headers)
print('Missions:', r6.status_code, 'count:', len(r6.json()) if r6.status_code == 200 else r6.text)

# Test unauthorized access (USER role)
r7 = client.post('/api/auth/register', json={'name': 'Test User', 'email': 'test@test.com', 'password': 'TestPass123', 'confirm_password': 'TestPass123'})
if r7.status_code == 201:
    user_token = r7.json()['access_token']
    user_headers = {'Authorization': f'Bearer {user_token}'}
    r8 = client.get('/api/rescue/overview', headers=user_headers)
    print('USER access to rescue (should be 403):', r8.status_code)

print('Tests complete')
