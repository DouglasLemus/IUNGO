import urllib.request
import json
import ssl
import time

ctx = ssl._create_unverified_context()
token = ''
with open('env.conf', 'r', encoding='utf-8') as f:
    for line in f:
        if line.startswith('ACCESS_TOKEN='):
            token = line.strip().split('=', 1)[1]

headers = {'Authorization': f'Bearer {token}'}

print('=== Diagnóstico de Órdenes QADL ===')
for st in ['pending', 'accepted', 'sorted', 'in_transit', 'on_site', 'completed']:
    url = f'https://dev.api.sv.gonau.com/order/orders?page=1&pageSize=50&status={st}&searchTerm=QADL'
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, context=ctx) as r:
            res = json.loads(r.read().decode())
            items = res.get('data') or res.get('items') or []
            total = res.get('total', len(items))
            print(f"\nStatus [{st.upper()}]: Total = {total} (mostrando {len(items)})")
            for o in items[:8]:
                oid = o.get('id')
                did = o.get('driver_id')
                dname = o.get('driver', {}).get('name') if o.get('driver') else 'None'
                bid = o.get('branch_id')
                updated = o.get('updated_at')
                created = o.get('created_at')
                print(f"  Order {oid} | Branch: {bid} | Driver: {did} ({dname}) | Updated: {updated}")
    except Exception as e:
        print(f"Status [{st.upper()}]: Error {e}")
