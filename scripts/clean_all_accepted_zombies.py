import urllib.request
import json
import ssl

ctx = ssl._create_unverified_context()
token = ''
with open('env.conf', 'r', encoding='utf-8') as f:
    for line in f:
        if line.startswith('ACCESS_TOKEN='):
            token = line.strip().split('=', 1)[1]

headers = {'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'}

# Get all accepted orders
url = 'https://dev.api.sv.gonau.com/order/orders?page=1&pageSize=100&status=accepted'
req = urllib.request.Request(url, headers=headers)
with urllib.request.urlopen(req, context=ctx) as r:
    res = json.loads(r.read().decode())
    items = res.get('data') or res.get('items') or []

print(f'Completando {len(items)} órdenes acumuladas en accepted...')
for o in items:
    oid = o.get('id')
    did = o.get('driver_id')
    payload = {'status': 'completed', 'orderId': oid, 'userId': 105}
    req2 = urllib.request.Request('https://dev.api.sv.gonau.com/order/orders/statusupdate', data=json.dumps(payload).encode(), headers=headers)
    try:
        with urllib.request.urlopen(req2, context=ctx) as r2:
            print(f'  Orden {oid} (driver {did}) -> completed (status {r2.status})')
    except Exception as e:
        print(f'  Orden {oid} error: {e}')

print('\nLimpieza de órdenes en accepted terminada.')
