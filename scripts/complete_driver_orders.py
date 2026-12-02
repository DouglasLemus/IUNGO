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

gateway = 'https://dev.api.sv.gonau.com'
headers = {'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'}

def make_req(url, method='GET', body=None):
    data = json.dumps(body).encode('utf-8') if body else None
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, context=ctx, timeout=10) as r:
            res = r.read().decode('utf-8')
            return r.status, json.loads(res) if res else {}
    except urllib.error.HTTPError as e:
        res = e.read().decode('utf-8', errors='ignore')
        try:
            return e.code, json.loads(res)
        except:
            return e.code, res
    except Exception as ex:
        return 0, str(ex)

# Load drivers
with open('data/drivers.json', 'r', encoding='utf-8') as f:
    all_drivers = json.load(f)

# Pick first 5 per branch
by_branch = {}
for d in all_drivers:
    b = d.get('branch')
    if b not in by_branch:
        by_branch[b] = []
    if len(by_branch[b]) < 5:
        by_branch[b].append(d)

drivers = [d for sub in by_branch.values() for d in sub]
print(f'Checking {len(drivers)} drivers for active orders...')

all_active_orders = []

for d in drivers:
    did = d.get('id')
    status, res = make_req(f'{gateway}/driver/drivers/driver-state/{did}')
    if status == 200 and isinstance(res, dict):
        orders = res.get('orders', [])
        if orders:
            print(f"Driver {did} ({d.get('name')}): has {len(orders)} active orders")
            for o in orders:
                oid = o.get('id')
                ostatus = o.get('status')
                print(f"  Order {oid} (status: {ostatus}, tracking: {o.get('tracking_id')})")
                all_active_orders.append((oid, did, ostatus))

print(f'\nTotal active orders to complete: {len(all_active_orders)}')

# Complete each order
for oid, did, ostatus in all_active_orders:
    print(f'Completing order {oid}...')
    # 1. Update status to delivered / completed
    payload = {
        'status': 'completed',
        'orderId': oid,
        'userId': 105
    }
    st, resp = make_req(f'{gateway}/order/orders/statusupdate', method='POST', body=payload)
    print(f'  Status update to completed -> {st}')
    
    # Also notify assignment complete if needed
    st_c, resp_c = make_req(f'{gateway}/assignment/assignments/order/{oid}/complete', method='POST', body={'driver_id': did})
    if st_c in [200, 201]:
        print(f'  Assignment complete endpoint -> {st_c}')

print('\n=== Verification of Driver States after completion ===')
for d in drivers:
    did = d.get('id')
    status, res = make_req(f'{gateway}/driver/drivers/driver-state/{did}')
    if status == 200 and isinstance(res, dict):
        orders = res.get('orders', [])
        if orders:
            print(f"Driver {did} still has {len(orders)} orders: {[o.get('id') for o in orders]}")
        else:
            print(f"Driver {did} ({d.get('name')}): 0 active orders (CLEAN)")
