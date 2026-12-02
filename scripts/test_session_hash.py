import urllib.request
import json
import ssl
import hashlib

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

# 1. Login verification (session)
print('--> 1. Mobile login verification...')
payload_login = {
    'email': email,
    'device_id': f'550e8400-e29b-41d4-a716-446655{did:06d}',
    'device_model': 'k6-load-engine',
    'device_brand': 'k6',
    'device_token': f'fcm-{did}',
    'battery_level': 100,
    'internet_connection': True,
    'app_version': '1.9.9'
}

req_login = urllib.request.Request(f'{direct}/drivers/mobile/login/verification', data=json.dumps(payload_login).encode('utf-8'), headers={'Content-Type': 'application/json'})
with urllib.request.urlopen(req_login, context=ctx) as r:
    login_data = json.loads(r.read().decode('utf-8'))
    sid = login_data.get('session_id')

print(f'Session ID: {sid}')

session_hash = hashlib.sha256(sid.encode('utf-8')).hexdigest()
print(f'Computed session_hash: {session_hash}')

driver_headers = headers.copy()
driver_headers['x-driver-session'] = sid

# 2. Driver Working Status
print('--> 2. Set driver working status...')
make_req(f'{gateway}/driver/drivers/{did}/driver-working-status', method='PUT', hdrs=driver_headers, body={'driver_working': True})

# 3. Check-in
print('--> 3. Check-in...')
make_req(f'{gateway}/driver/drivers/{did}/check-in/{branch}', method='PUT', hdrs=driver_headers, body={'connected': True})

# 4. Location with session_hash!
print('--> 4. Send location with session_hash to location-service...')
loc_body = {
    'latitude': 14.799631,
    'longitude': -90.197498,
    'session_hash': session_hash,
    'status': 'available'
}
status, res = make_req(f'{gateway}/location/locations/driver/{did}', method='POST', hdrs=headers, body=loc_body)
print(f'Location post status: {status}, res: {res}')

# 5. Check assignment available for branch 133
print('\n--> 5. Checking assignment-available for branch 133...')
status, res = make_req(f'{gateway}/driver/drivers/assignment-available/branch/{branch}')
print(f'Status: {status}')
if isinstance(res, list):
    for d in res:
        if d.get('id') == did:
            print(f"Driver {did} Availability:")
            print(f"  name: {d.get('name')}")
            print(f"  available: {d.get('available')}")
            print(f"  is_checked_in: {d.get('is_checked_in')}")
            print(f"  driver_working: {d.get('driver_working')}")
            print(f"  block_reason: {d.get('assignment_block_reason')}")
            print(f"  last_location: {d.get('last_location')}")
            print(f"  operational_status: {d.get('operational_status')}")

# 6. Check order 72134
print('\n--> 6. Checking assignment-available for order 72134...')
status, res = make_req(f'{gateway}/driver/drivers/assignment-available/order/72134')
if isinstance(res, list):
    for d in res:
        if d.get('id') == did:
            print(f"Driver {did} in order 72134:")
            print(f"  available: {d.get('available')}")
            print(f"  block_reason: {d.get('assignment_block_reason')}")
            print(f"  last_location: {d.get('last_location')}")

# 7. Check candidates for branch 133
print('\n--> 7. Checking /assignment/assignments/candidate/branch/133...')
status, res = make_req(f'{gateway}/assignment/assignments/candidate/{branch}')
print(f'Candidate status: {status}, res: {res}')
