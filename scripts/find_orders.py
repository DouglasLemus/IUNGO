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

for status in ['sorted', 'pending', 'received']:
    url = f'https://dev.api.sv.gonau.com/order/orders?page=1&pageSize=10&status={status}'
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, context=ctx) as r:
            data = json.loads(r.read().decode())
            orders = data.get('data', []) if isinstance(data, dict) else data
            print(f"Status '{status}': found {len(orders)} orders")
            for o in orders[:3]:
                print(f"  ID: {o.get('id')} | Status: {o.get('status')} | Branch: {o.get('branch', {}).get('id')} | Driver: {o.get('driver_id')}")
    except Exception as e:
        print(f"Status '{status}': {e}")
