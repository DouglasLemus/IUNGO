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

headers = {'Authorization': f'Bearer {token}'}

for oid in [72022, 72023, 72071]:
    req = urllib.request.Request(f'https://dev.api.sv.gonau.com/order/orders/{oid}', headers=headers)
    try:
        with urllib.request.urlopen(req, context=ctx) as r:
            o = json.loads(r.read().decode())
            print(f"Order {oid}: status={o.get('status')}, driver_id={o.get('driver_id')}, branch={o.get('branch', {}).get('id')}")
    except Exception as e:
        print(f"Order {oid}: {e}")
