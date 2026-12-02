import urllib.request
import ssl
import json

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

with open('env.conf') as f:
    lines = dict(line.strip().split('=', 1) for line in f if '=' in line)

token = lines.get('ACCESS_TOKEN', '')
gateway = lines.get('GATEWAY_URL', 'https://dev.api.sv.gonau.com')
direct = lines.get('DRIVER_SERVICE_DIRECT_URL', 'https://driver-service-578126443434.us-central1.run.app')

# 1. Login driver 339
req_login = urllib.request.Request(direct + '/drivers/mobile/login/verification', 
    data=json.dumps({
        'email': 'test8@gmail.com',
        'device_id': '550e8400-e29b-41d4-a716-446655000339',
        'device_model': 'k6-load-engine',
        'device_brand': 'k6',
        'device_token': 'fcm-339',
        'battery_level': 100,
        'internet_connection': True,
        'app_version': '1.9.9'
    }).encode('utf-8'),
    headers={'Content-Type': 'application/json'}
)
with urllib.request.urlopen(req_login, context=ctx) as resp:
    sid = json.loads(resp.read().decode('utf-8')).get('session_id')
    print('Session ID:', sid)

# 2. Check-in at branch 133
req_ci = urllib.request.Request(f'{gateway}/driver/drivers/339/check-in/133',
    data=json.dumps({'connected': True}).encode('utf-8'),
    headers={'Authorization': f'Bearer {token}', 'Content-Type': 'application/json', 'x-driver-session': sid},
    method='PUT'
)
try:
    with urllib.request.urlopen(req_ci, context=ctx) as resp:
        print('Check-in status:', resp.status)
except Exception as e:
    print('Check-in err:', e)

# 3. PATCH /drivers/mobile/location (on direct and on gateway)
payload_loc = {
    'driverId': 339,
    'lat': 14.799631,
    'lng': -90.197498
}

req_patch = urllib.request.Request(f'{direct}/drivers/mobile/location',
    data=json.dumps(payload_loc).encode('utf-8'),
    headers={'Authorization': f'Bearer {token}', 'Content-Type': 'application/json', 'x-driver-session': sid},
    method='PATCH'
)
try:
    with urllib.request.urlopen(req_patch, context=ctx) as resp:
        print('PATCH /drivers/mobile/location on direct:', resp.status, resp.read().decode('utf-8')[:100])
except Exception as e:
    print('PATCH on direct err:', e)

# 4. Check assignment available for branch 133
req_avail = urllib.request.Request(f'{gateway}/driver/drivers/assignment-available/branch/133',
    headers={'Authorization': f'Bearer {token}'}
)
with urllib.request.urlopen(req_avail, context=ctx) as resp:
    data = json.loads(resp.read().decode('utf-8'))
    for d in data:
        if d.get('id') == 339:
            print(f"DRIVER 339: operational_status={d.get('operational_status')}, last_location={d.get('last_location')}, available={d.get('available')}, reason={d.get('assignment_block_reason')}")
