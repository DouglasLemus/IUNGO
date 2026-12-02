import urllib.request
import json
import ssl

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

with open('env.conf') as f:
    lines = dict(line.strip().split('=', 1) for line in f if '=' in line)

token = lines.get('ACCESS_TOKEN', '')
gateway = lines.get('GATEWAY_URL', 'https://dev.api.sv.gonau.com')
direct = lines.get('DRIVER_SERVICE_DIRECT_URL', 'https://driver-service-578126443434.us-central1.run.app')

def test_driver(did, email, branch):
    print(f'=== Testing driver {did} ({email}) ===')
    # 1. Login
    url_login = direct + '/drivers/mobile/login/verification'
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
    req_login = urllib.request.Request(url_login, data=json.dumps(payload_login).encode('utf-8'), headers={'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req_login, context=ctx) as resp:
            sid = json.loads(resp.read().decode('utf-8')).get('session_id')
            print('Session ID:', sid)
    except Exception as e:
        print('Login err:', e)
        return

    # 2. Working status
    req_ws = urllib.request.Request(f'{gateway}/driver/drivers/{did}/driver-working-status',
        data=json.dumps({'driver_working': True}).encode('utf-8'),
        headers={'Authorization': f'Bearer {token}', 'Content-Type': 'application/json', 'x-driver-session': sid},
        method='PUT'
    )
    with urllib.request.urlopen(req_ws, context=ctx) as resp:
        print('Working status:', resp.status)

    # 3. Check-in
    req_ci = urllib.request.Request(f'{gateway}/driver/drivers/{did}/check-in/{branch}',
        data=json.dumps({'connected': True}).encode('utf-8'),
        headers={'Authorization': f'Bearer {token}', 'Content-Type': 'application/json', 'x-driver-session': sid},
        method='PUT'
    )
    try:
        with urllib.request.urlopen(req_ci, context=ctx) as resp:
            print('Check-in status:', resp.status)
    except urllib.error.HTTPError as e:
        print('Check-in response:', e.code, e.read().decode('utf-8')[:120])

    # 4. Location (<5m from branch 133: 14.799631, -90.197498)
    req_loc = urllib.request.Request(f'{gateway}/location/locations/driver/{did}',
        data=json.dumps({'latitude': 14.799631, 'longitude': -90.197498, 'status': 'active'}).encode('utf-8'),
        headers={'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'},
        method='POST'
    )
    with urllib.request.urlopen(req_loc, context=ctx) as resp:
        print('Location status:', resp.status)

test_driver(339, 'test8@gmail.com', 133)
test_driver(340, 'driver_133_554293_1848@testmail.com', 133)

# 5. Check order 72022 availability
req_check = urllib.request.Request(f'{gateway}/driver/drivers/assignment-available/order/72022', headers={'Authorization': f'Bearer {token}'})
with urllib.request.urlopen(req_check, context=ctx) as resp:
    data = json.loads(resp.read().decode('utf-8'))
    for d in data:
        if d.get('id') in [339, 340]:
            print(f"DRIVER {d.get('id')} ({d.get('name')}): available={d.get('available')}, active={d.get('active')}, reason={d.get('assignment_block_reason')}")
