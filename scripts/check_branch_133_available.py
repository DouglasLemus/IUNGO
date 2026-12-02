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

url = 'https://dev.api.sv.gonau.com/driver/drivers/assignment-available/branch/133'
req = urllib.request.Request(url, headers=headers)
with urllib.request.urlopen(req, context=ctx) as r:
    drivers = json.loads(r.read().decode('utf-8'))
    print(f'Total drivers in branch 133: {len(drivers)}')
    for d in drivers:
        print(f"ID {d.get('id')} ({d.get('name')}): is_checked_in={d.get('is_checked_in')}, driver_working={d.get('driver_working')}, block_reason={d.get('assignment_block_reason')}, last_loc={d.get('last_location')}")
