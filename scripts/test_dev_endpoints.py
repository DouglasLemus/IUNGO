import urllib.request
import json
import ssl

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

token = ''
with open('env.conf', 'r', encoding='utf-8') as f:
    for line in f:
        if line.startswith('ACCESS_TOKEN='):
            token = line.strip().split('=', 1)[1]

gateway = 'https://dev.api.sv.gonau.com'
direct = 'https://driver-service-578126443434.us-central1.run.app'

headers = {'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'}

def make_req(url, method='GET', hdrs=None, body=None):
    if hdrs is None:
        hdrs = headers.copy()
    data = json.dumps(body).encode('utf-8') if body else None
    req = urllib.request.Request(url, data=data, headers=hdrs, method=method)
    try:
        with urllib.request.urlopen(req, context=ctx) as r:
            res = r.read().decode('utf-8')
            return r.status, json.loads(res) if res else {}
    except urllib.error.HTTPError as e:
        res = e.read().decode('utf-8', errors='ignore')
        try:
            return e.code, json.loads(res)
        except:
            return e.code, res

did = 339
branch = 133
email = 'test8@gmail.com'

print(f'=== Simulating Session for Driver {did} ({email}) ===')

# 1. Login verification (session)
status, res = make_req(
    f'{direct}/drivers/mobile/login/verification',
    method='POST',
    hdrs={'Content-Type': 'application/json'},
    body={
        'email': email,
        'device_id': f'550e8400-e29b-41d4-a716-446655{did:06d}',
        'device_model': 'k6-load-engine',
        'device_brand': 'k6',
        'device_token': f'fcm-{did}',
        'battery_level': 100,
        'internet_connection': True,
        'app_version': '1.9.9'
    }
)
sid = res.get('session_id')
print(f'1. Login Verification -> status={status}, session_id={sid}')

if sid:
    driver_headers = headers.copy()
    driver_headers['x-driver-session'] = sid

    # 2. Driver Working Status = True
    status, res = make_req(
        f'{gateway}/driver/drivers/{did}/driver-working-status',
        method='PUT',
        hdrs=driver_headers,
        body={'driver_working': True}
    )
    print(f'2. Driver Working Status -> status={status}')

    # 3. Check-in to Branch 133
    status, res = make_req(
        f'{gateway}/driver/drivers/{did}/check-in/{branch}',
        method='PUT',
        hdrs=driver_headers,
        body={'connected': True}
    )
    print(f'3. Check-in to branch {branch} -> status={status}')

    # 4. Location update
    status, res = make_req(
        f'{gateway}/location/locations/driver/{did}',
        method='POST',
        hdrs=headers,
        body={'latitude': 14.799631, 'longitude': -90.197498, 'status': 'available'}
    )
    print(f'4. Location update -> status={status}')

print('\n=== Verifying with the 3 Endpoints mentioned by DEV ===')

# Endpoint 1: check-in-status
status, res = make_req(f'{gateway}/driver/drivers/{did}/check-in-status')
print(f'GET /driver/drivers/{did}/check-in-status -> status={status}')
print('  Response:', res)

# Endpoint 2: connection-events
status, res = make_req(f'{gateway}/driver/drivers/{did}/connection-events?limit=3')
print(f'GET /driver/drivers/{did}/connection-events -> status={status}')
if isinstance(res, list):
    for ev in res:
        print('  Event:', ev)

# Endpoint 3: assignment-available/branch/133
status, res = make_req(f'{gateway}/driver/drivers/assignment-available/branch/{branch}')
print(f'GET /driver/drivers/assignment-available/branch/{branch} -> status={status}')
if isinstance(res, list):
    for d in res:
        if d.get('id') == did:
            print(f"  Driver {did} Availability:")
            print(f"    is_checked_in: {d.get('is_checked_in')}")
            print(f"    driver_working: {d.get('driver_working')}")
            print(f"    block_reason: {d.get('assignment_block_reason')}")
            print(f"    last_location: {d.get('last_location')}")
            print(f"    operational_status: {d.get('operational_status')}")
