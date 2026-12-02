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

headers = {'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'}

def check_ep(name, url):
    try:
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, context=ctx) as r:
            data = json.loads(r.read().decode('utf-8'))
            print(f'[{name}] SUCCESS: status={r.status}, response={data}')
            return True, data
    except urllib.error.HTTPError as e:
        body = e.read().decode('utf-8', errors='ignore')
        print(f'[{name}] HTTP ERROR {e.code}: {body}')
        return False, None
    except Exception as e:
        print(f'[{name}] ERROR: {e}')
        return False, None

print('=== 1. Checking Candidate Drivers for Automatic Assignment ===')
check_ep('Candidates Branch 133', 'https://dev.api.sv.gonau.com/assignment/assignments/candidate/branch/133')
check_ep('Candidates Branch 137', 'https://dev.api.sv.gonau.com/assignment/assignments/candidate/branch/137')

print('\n=== 2. Checking Driver Availability for Order Assignment ===')
check_ep('Available for Order 72134 (Branch 133)', 'https://dev.api.sv.gonau.com/driver/drivers/assignment-available/order/72134')
