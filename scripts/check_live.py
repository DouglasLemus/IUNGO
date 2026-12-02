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

for url in [
    'https://dev.api.sv.gonau.com/driver/drivers/assignment-available/branch/137',
    'https://dev.api.sv.gonau.com/driver/drivers/assignment-available/order/72071'
]:
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, context=ctx) as r:
            data = json.loads(r.read().decode())
            label = url.split('/')[-2] + '/' + url.split('/')[-1]
            print(f'=== {label} ===')
            for d in data[:4]:
                print(f"ID {d.get('id')}: {d.get('name')}, checked_in={d.get('is_checked_in')}, working={d.get('driver_working')}, reason={d.get('assignment_block_reason')}, last_loc={d.get('last_location')}")
    except Exception as e:
        print(url, e)
