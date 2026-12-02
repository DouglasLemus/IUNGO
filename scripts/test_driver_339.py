import urllib.request
import json
import ssl
import hashlib

ctx = ssl._create_unverified_context()
token = ''
with open('env.conf', 'r', encoding='utf-8') as f:
    for line in f:
        if line.startswith('ACCESS_TOKEN='):
            token = line.strip().split('=', 1)[1]

headers = {'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'}

# 1. Login
login_payload = {
    'email': 'test8@gmail.com',
    'device_id': '550e8400-e29b-41d4-a716-446655000339',
    'device_model': 'k6',
    'device_brand': 'k6',
    'device_token': 'fcm-339',
    'battery_level': 100,
    'internet_connection': True,
    'app_version': '1.9.9'
}
req1 = urllib.request.Request('https://dev.api.sv.gonau.com/driver/drivers/mobile/login/verification', data=json.dumps(login_payload).encode(), headers=headers)
try:
    with urllib.request.urlopen(req1, context=ctx) as r:
        data = json.loads(r.read().decode())
        sid = data['session_id']
        sh = hashlib.sha256(sid.encode()).hexdigest()
        print('Login success! SID:', sid, 'Hash:', sh)
except urllib.error.HTTPError as e:
    print('Gateway login failed:', e.code, e.read().decode())
    # Try direct Cloud Run
    req1_direct = urllib.request.Request('https://driver-service-578126443434.us-central1.run.app/drivers/mobile/login/verification', data=json.dumps(login_payload).encode(), headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req1_direct, context=ctx) as r:
        data = json.loads(r.read().decode())
        sid = data['session_id']
        sh = hashlib.sha256(sid.encode()).hexdigest()
        print('Direct login success! SID:', sid, 'Hash:', sh)

# 2. Check-in
headers['x-driver-session'] = sid
req2 = urllib.request.Request('https://dev.api.sv.gonau.com/driver/drivers/339/check-in/133', data=json.dumps({'connected': True}).encode(), headers=headers, method='PUT')
with urllib.request.urlopen(req2, context=ctx) as r:
    print('Checkin status:', r.status)

# 3. Location
loc_payload = {
    'latitude': 14.799631,
    'longitude': -90.197498,
    'session_hash': sh,
    'status': 'available'
}
req3 = urllib.request.Request('https://dev.api.sv.gonau.com/location/locations/driver/339', data=json.dumps(loc_payload).encode(), headers=headers)
with urllib.request.urlopen(req3, context=ctx) as r:
    print('Location status:', r.status)

# 4. Check assignment available
req4 = urllib.request.Request('https://dev.api.sv.gonau.com/driver/drivers/assignment-available/branch/133', headers=headers)
with urllib.request.urlopen(req4, context=ctx) as r:
    drivers = json.loads(r.read().decode())
    d339 = next((d for d in drivers if d['id'] == 339), None)
    print('Driver 339 status in assignment-available:')
    print(json.dumps(d339, indent=2))
