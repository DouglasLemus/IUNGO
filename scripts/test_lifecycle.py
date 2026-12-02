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

headers = {'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'}

tid = f'QADL-{int(time.time())}-TEST'
payload = {
    'tracking_id': tid,
    'subtotal': 100.5,
    'total_delivery_charge': 15,
    'discount': 5,
    'tax': 5,
    'comment': 'Test order',
    'is_paid': False,
    'currency': 'GTQ',
    'order_type': 'delivery',
    'paid_with': 'cash',
    'duration_ms': 108000,
    'is_external': False,
    'priority': 0,
    'status': 'pending',
    'organization_code': 'DLTEST-01',
    'customer': {
        'first_name': 'JOSE',
        'first_last_name': 'PEREZ',
        'full_name': 'JOSE PEREZ',
        'is_cell_phone': True,
        'country_code': '+502',
        'phone': '51130327'
    },
    'address': {
        'latitude': 14.7996,
        'longitude': -90.1974,
        'full_address': 'Sanarate',
        'street': 'San Carlos',
        'zip_code': 10001,
        'city': 'Sanarate'
    }
}

req = urllib.request.Request('https://dev.api.sv.gonau.com/order/orders', data=json.dumps(payload).encode(), headers=headers)
with urllib.request.urlopen(req, context=ctx) as res:
    o = json.loads(res.read().decode())
    oid = o.get('id')
    print('Created order:', oid, 'Status:', o.get('status'))

time.sleep(3)
req2 = urllib.request.Request(f'https://dev.api.sv.gonau.com/order/orders/{oid}', headers=headers)
with urllib.request.urlopen(req2, context=ctx) as res2:
    o2 = json.loads(res2.read().decode())
    print('Order status after 3s:', o2.get('status'))

# Check assignment
req3 = urllib.request.Request(f'https://dev.api.sv.gonau.com/assignment/assignments/order/{oid}', headers=headers)
try:
    with urllib.request.urlopen(req3, context=ctx) as res3:
        assign = json.loads(res3.read().decode())
        print('Assignment:', assign)
except Exception as e:
    print('Assignment error:', e)
