import urllib.request
import json
import ssl
import sys

ctx = ssl._create_unverified_context()
token = ''
with open('env.conf', 'r', encoding='utf-8') as f:
    for line in f:
        if line.startswith('ACCESS_TOKEN='):
            token = line.strip().split('=', 1)[1]

headers = {'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'}
gateway = 'https://dev.api.sv.gonau.com'

TODAY = '2026-11-23'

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

statuses_to_check = ['accepted', 'sorted', 'in_transit', 'on_site', 'pending']

historical_orders = []

print('=== Escaneando órdenes históricas (creadas antes de hoy: ' + TODAY + ') ===', flush=True)

for st in statuses_to_check:
    page = 1
    total_found_in_status = 0
    while True:
        url = f'{gateway}/order/orders?page={page}&pageSize=100&status={st}'
        code, res = make_req(url)
        if code != 200 or not isinstance(res, dict):
            break
        items = res.get('data') or res.get('items') or []
        if not items:
            break
        
        for o in items:
            created = o.get('created_at', '')
            if not created.startswith(TODAY):
                historical_orders.append({
                    'id': o.get('id'),
                    'status': o.get('status'),
                    'driver_id': o.get('driver_id'),
                    'branch_id': o.get('branch_id'),
                    'created_at': created
                })
                total_found_in_status += 1
        
        # Si la página devolvió menos de 100, ya no hay más
        if len(items) < 100 or page >= 10:
            break
        page += 1
        
    print(f'Status [{st}]: {total_found_in_status} órdenes históricas encontradas.', flush=True)

print(f'\nTotal general de órdenes que no son de hoy: {len(historical_orders)}', flush=True)

# Completar cada orden histórica
completed_count = 0
cancelled_count = 0
failed_count = 0

for o in historical_orders:
    oid = o['id']
    did = o['driver_id']
    curr_st = o['status']
    created = o['created_at']
    
    # 1. Intentar completar
    payload = {'status': 'completed', 'orderId': oid, 'userId': 105}
    code, resp = make_req(f'{gateway}/order/orders/statusupdate', method='POST', body=payload)
    
    if code in [200, 201]:
        print(f"  [OK] Orden {oid} ({curr_st}, {created[:10]}, driver {did}) -> completed", flush=True)
        completed_count += 1
    else:
        # Si falló porque no tiene conductor (ORDER_WITHOUT_DRIVER) en pending, cancelar
        if isinstance(resp, dict) and resp.get('code') == 'ORDER_WITHOUT_DRIVER':
            c_code, c_resp = make_req(f'{gateway}/order/orders/statusupdate', method='POST', body={'status': 'cancelled', 'orderId': oid, 'userId': 105})
            if c_code in [200, 201]:
                print(f"  [CANCELLED] Orden {oid} sin conductor -> cancelled", flush=True)
                cancelled_count += 1
            else:
                print(f"  [FAIL] Orden {oid} falló cancelar: {c_code} {c_resp}", flush=True)
                failed_count += 1
        else:
            print(f"  [FAIL] Orden {oid} ({curr_st}) falló: {code} {resp}", flush=True)
            failed_count += 1

print(f'\n=== Resumen de Limpieza ===')
print(f'Total procesadas: {len(historical_orders)}')
print(f'Completadas exitosamente: {completed_count}')
print(f'Canceladas (sin conductor): {cancelled_count}')
print(f'Fallidas: {failed_count}')
