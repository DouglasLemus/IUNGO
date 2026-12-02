import urllib.request
import json
import ssl

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

with open('env.conf') as f:
    lines = dict(line.strip().split('=', 1) for line in f if '=' in line)

token = lines.get('ACCESS_TOKEN', '')
gateway = lines.get('GATEWAY_URL', 'https://dev.api.sv.gonau.com')

req = urllib.request.Request(f'{gateway}/driver/drivers/assignment-available/branch/133', headers={'Authorization': f'Bearer {token}'})
with urllib.request.urlopen(req, context=ctx) as resp:
    data = json.loads(resp.read().decode('utf-8'))
    print(f'Total drivers in branch 133: {len(data)}')
    for d in data:
        print(f"ID {d.get('id')} ({d.get('name')}): operational_status={d.get('operational_status')}, last_location={d.get('last_location')}, reason={d.get('assignment_block_reason')}, is_checked_in={d.get('is_checked_in')}, working={d.get('driver_working')}")
