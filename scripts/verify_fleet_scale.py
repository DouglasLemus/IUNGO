import urllib.request
import json
import ssl

ctx = ssl._create_unverified_context()
token = ''
with open('env.conf', 'r', encoding='utf-8') as f:
    for line in f:
        if line.startswith('ACCESS_TOKEN='):
            token = line.strip().split('=', 1)[1]

headers = {'Authorization': f'Bearer {token}'}

with open('data/drivers.json', 'r', encoding='utf-8') as f:
    all_drivers = json.load(f)

# Group by branch
by_branch = {}
for d in all_drivers:
    b = d.get('branch')
    if b not in by_branch:
        by_branch[b] = []
    by_branch[b].append(d)

print(f'Total drivers in file: {len(all_drivers)}')
for b in sorted(by_branch.keys()):
    print(f'Branch {b}: {len(by_branch[b])} drivers available in json')

# Check first 10 drivers per branch in DEV
print('\nVerificando los primeros 10 conductores por sucursal en DEV:')
valid_count = 0
for b in sorted(by_branch.keys()):
    sample = by_branch[b][:10]
    ids = [d['id'] for d in sample]
    print(f'\n--- Sucursal {b} (10 drivers: {ids}) ---')
    for d in sample:
        did = d['id']
        url = f'https://dev.api.sv.gonau.com/driver/drivers/driver-state/{did}'
        req = urllib.request.Request(url, headers=headers)
        try:
            with urllib.request.urlopen(req, context=ctx, timeout=5) as r:
                res = json.loads(r.read().decode())
                driver_obj = res.get('driver', {})
                max_o = driver_obj.get('max_orders', 5)
                print(f"  Driver {did:3d} ({d.get('name')[:20]:20s}) -> OK en DEV | max_orders: {max_o}")
                valid_count += 1
        except Exception as e:
            print(f"  Driver {did:3d} -> ERROR en DEV: {e}")

print(f'\nTotal válidos comprobados: {valid_count} / 40')
