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

for b in [133, 137, 139, 140]:
    url = f'https://dev.api.sv.gonau.com/driver/drivers/assignment-available/branch/{b}'
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, context=ctx) as r:
        drivers = json.loads(r.read().decode('utf-8'))
        print(f'=== Branch {b} Drivers Available for Assignment ({len(drivers)}) ===')
        for d in drivers:
            print(f"ID: {d.get('id')} | Name: {d.get('name')} | Available: {d.get('available')} | BlockReason: {d.get('assignment_block_reason')} | LastLoc: {d.get('last_location') is not None} | Orders: {d.get('active_orders')}")
