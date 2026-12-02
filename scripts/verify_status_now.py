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

def get_json(url):
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, context=ctx) as r:
            return r.status, json.loads(r.read().decode('utf-8'))
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode('utf-8'))
        except:
            return e.code, str(e)
    except Exception as e:
        return 0, str(e)

print('=== 1. Order 72071 (Branch 137) Assignment Available ===')
st, res = get_json('https://dev.api.sv.gonau.com/driver/drivers/assignment-available/order/72071')
print(f'Status: {st}')
if isinstance(res, list):
    for d in res:
        print(f"ID: {d.get('id')} | Name: {d.get('name')} | CheckedIn: {d.get('is_checked_in')} | Working: {d.get('driver_working')} | BlockReason: {d.get('assignment_block_reason')} | LastLoc: {d.get('last_location') is not None}")
else:
    print('Response:', res)

print('\n=== 2. Candidates Branch 137 ===')
st, res = get_json('https://dev.api.sv.gonau.com/assignment/assignments/candidate/branch/137')
print(f'Status: {st}, Res: {res}')

print('\n=== 3. Candidates Branch 133 ===')
st, res = get_json('https://dev.api.sv.gonau.com/assignment/assignments/candidate/branch/133')
print(f'Status: {st}, Res: {res}')
