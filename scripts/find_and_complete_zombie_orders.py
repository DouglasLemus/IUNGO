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

print('Buscando todas las órdenes en accepted...')
url = 'https://dev.api.sv.gonau.com/order/orders?page=1&pageSize=100&status=accepted'
req = urllib.request.Request(url, headers=headers)
with urllib.request.urlopen(req, context=ctx) as r:
    res = json.loads(r.read().decode())
    items = res.get('data') or res.get('items') or []
    print(f'Total de órdenes en accepted: {len(items)}')
    
    old_orders = []
    today_orders = []
    
    for o in items:
        oid = o.get('id')
        created = o.get('created_at', '')
        bid = o.get('branch_id')
        did = o.get('driver_id')
        if not created.startswith('2026-11-23'):
            old_orders.append((oid, bid, did, created))
        else:
            today_orders.append((oid, bid, did, created))
            
    print(f'\nÓrdenes ZOMBIE (anteriores a hoy): {len(old_orders)}')
    for oid, bid, did, cr in old_orders:
        print(f'  Zombie Order {oid} | Sucursal {bid} | Driver {did} | Creada: {cr}')
        
    print(f'\nÓrdenes de HOY: {len(today_orders)}')
    for oid, bid, did, cr in today_orders:
        print(f'  Today Order {oid} | Sucursal {bid} | Driver {did} | Creada: {cr}')
