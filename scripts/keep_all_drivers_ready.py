import urllib.request
import json
import ssl
import hashlib
import time
import sys

ctx = ssl._create_unverified_context()

token = ''
with open('env.conf', 'r', encoding='utf-8') as f:
    for line in f:
        if line.startswith('ACCESS_TOKEN='):
            token = line.strip().split('=', 1)[1]

gateway = 'https://dev.api.sv.gonau.com'
driver_direct = 'https://driver-service-578126443434.us-central1.run.app'
headers = {'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'}

BRANCH_COORDINATES = {
    133: {'latitude': 14.799631, 'longitude': -90.197498},
    137: {'latitude': 14.802990, 'longitude': -90.192700},
    139: {'latitude': 14.794805, 'longitude': -90.197334},
    140: {'latitude': 14.787385, 'longitude': -90.198478}
}

def make_req(url, method='GET', body=None, extra_headers=None, timeout=10):
    h = headers.copy()
    if extra_headers:
        h.update(extra_headers)
    data = json.dumps(body).encode('utf-8') if body else None
    req = urllib.request.Request(url, data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, context=ctx, timeout=timeout) as r:
            res = r.read().decode('utf-8')
            return r.status, json.loads(res) if res else {}
    except urllib.error.HTTPError as e:
        res = e.read().decode('utf-8', errors='ignore')
        try:
            return e.code, json.loads(res)
        except:
            return e.code, res
    except Exception as ex:
        return 0, str(ex)

# Load drivers: 5 per branch
with open('data/drivers.json', 'r', encoding='utf-8') as f:
    all_drivers = json.load(f)

by_branch = {}
for d in all_drivers:
    b = d.get('branch')
    if b not in by_branch:
        by_branch[b] = []
    if len(by_branch[b]) < 5:
        by_branch[b].append(d)

drivers = [d for sub in by_branch.values() for d in sub]
print(f'Selected {len(drivers)} drivers across branches {list(by_branch.keys())}', flush=True)

# 1. Skip completing orders to let test neuFlow manage lifecycle
print('\n[1/3] Fleet presence monitor starting...', flush=True)

# 2. Login, check-in, and initial location
print('\n[2/3] Authenticating, checking-in, and sending location for all drivers...', flush=True)
active_sessions = {}

for d in drivers:
    did = d['id']
    bid = d['branch']
    email = d.get('email') or f"driver_{bid}_{did}@testmail.com"
    coords = BRANCH_COORDINATES.get(bid, {'latitude': 14.799631, 'longitude': -90.197498})

    # Mobile login directly on driver-service
    dev_payload = {
        'email': email,
        'device_id': f'550e8400-e29b-41d4-a716-446655{str(did).zfill(6)}',
        'device_model': 'k6-load-engine',
        'device_brand': 'k6',
        'device_token': f'fcm-{did}',
        'battery_level': 100,
        'internet_connection': True,
        'app_version': '1.9.9'
    }
    st_l, res_l = make_req(f'{driver_direct}/drivers/mobile/login/verification', method='POST', body=dev_payload, extra_headers={'Content-Type': 'application/json'})
    if st_l not in [200, 201] or not isinstance(res_l, dict) or 'session_id' not in res_l:
        print(f'  Driver {did} login failed: {st_l} {res_l}', flush=True)
        continue

    sid = res_l['session_id']
    sh = hashlib.sha256(sid.encode('utf-8')).hexdigest()
    active_sessions[did] = {
        'driver': d,
        'session_id': sid,
        'session_hash': sh,
        'branch': bid,
        'coords': coords
    }

    # Set working status
    make_req(f'{gateway}/driver/drivers/{did}/driver-working-status', method='PUT', body={'driver_working': True}, extra_headers={'x-driver-session': sid})

    # Check-in
    make_req(f'{gateway}/driver/drivers/{did}/check-in/{bid}', method='PUT', body={'connected': True}, extra_headers={'x-driver-session': sid})

    # Update location
    loc_body = {
        'latitude': coords['latitude'],
        'longitude': coords['longitude'],
        'session_hash': sh,
        'status': 'available'
    }
    make_req(f'{gateway}/location/locations/driver/{did}', method='POST', body=loc_body, extra_headers={'x-driver-session': sid})

print(f'\n[2/3] Successfully activated {len(active_sessions)} / {len(drivers)} drivers!', flush=True)

# 3. Verify availability on all branches
print('\n[3/3] Current assignment-available status by branch:', flush=True)
for bid in [133, 137, 139, 140]:
    st_a, res_a = make_req(f'{gateway}/driver/drivers/assignment-available/branch/{bid}')
    if st_a == 200 and isinstance(res_a, list):
        print(f'\n--- Branch {bid} ({len(res_a)} drivers) ---', flush=True)
        for d in res_a:
            if d['id'] in active_sessions:
                print(f"  [OK] ID: {d['id']:3d} | {d['name'][:25]:25s} | Avail: {d['available']} | Reason: {d['assignment_block_reason']} | Orders: {d['active_orders']}", flush=True)

# 4. Continuous heartbeat loop
print('\n>>> Entering continuous presence and telemetry loop (every 25s). <<<', flush=True)
loop_count = 0
while True:
    time.sleep(25)
    loop_count += 1
    sys.stdout.write(f'\r[Heartbeat #{loop_count}] Keeping 20 drivers checked-in and reporting GPS... ')
    sys.stdout.flush()
    for did, info in active_sessions.items():
        sid = info['session_id']
        bid = info['branch']
        sh = info['session_hash']
        coords = info['coords']
        
        # 1. Telemetría GPS con session_hash
        loc_body = {
            'latitude': coords['latitude'],
            'longitude': coords['longitude'],
            'session_hash': sh,
            'status': 'available'
        }
        make_req(f'{gateway}/location/locations/driver/{did}', method='POST', body=loc_body, extra_headers={'x-driver-session': sid}, timeout=5)

        # 2. Re-asegurar driver_working y check-in cada 3 ciclos (~75s) para que nunca caduquen
        if loop_count % 3 == 0:
            make_req(f'{gateway}/driver/drivers/{did}/driver-working-status', method='PUT', body={'driver_working': True}, extra_headers={'x-driver-session': sid}, timeout=5)
            make_req(f'{gateway}/driver/drivers/{did}/check-in/{bid}', method='PUT', body={'connected': True}, extra_headers={'x-driver-session': sid}, timeout=5)

    print('Done.', flush=True)
