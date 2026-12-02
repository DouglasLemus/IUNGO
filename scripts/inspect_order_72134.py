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

url = 'https://dev.api.sv.gonau.com/driver/drivers/assignment-available/order/72134'
req = urllib.request.Request(url, headers=headers)
with urllib.request.urlopen(req, context=ctx) as r:
    data = json.loads(r.read().decode())
    print('Total drivers in order 72134 modal:', len(data))
    for d in data:
        print(f"ID: {d.get('id')} | Name: {d.get('name')} | Reason: {d.get('assignment_block_reason')} | Working: {d.get('driver_working')} | CheckedIn: {d.get('is_checked_in')} | LastLoc: {d.get('last_location')}")
