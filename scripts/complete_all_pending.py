import urllib.request
import json
import ssl
import time
from concurrent.futures import ThreadPoolExecutor, as_completed

ctx = ssl._create_unverified_context()
token = ''
with open('env.conf', 'r', encoding='utf-8') as f:
    for line in f:
        if line.startswith('ACCESS_TOKEN='):
            token = line.strip().split('=', 1)[1]

headers = {'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'}
gateway = 'https://dev.api.sv.gonau.com'


def make_req(url, method='GET', body=None):
    data = json.dumps(body).encode('utf-8') if body else None
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, context=ctx, timeout=15) as r:
            res = r.read().decode('utf-8')
            return r.status, json.loads(res) if res else {}
    except urllib.error.HTTPError as e:
        res = e.read().decode('utf-8', errors='ignore')
        try:
            return e.code, json.loads(res)
        except Exception:
            return e.code, res
    except Exception as ex:
        return 0, str(ex)


def complete_one(o):
    oid = o.get('id')
    did = o.get('driver_id')
    payload = {'status': 'completed', 'orderId': oid, 'userId': 105}
    c_code, c_resp = make_req(f'{gateway}/order/orders/statusupdate', method='POST', body=payload)
    if c_code in [200, 201]:
        if did:
            make_req(f'{gateway}/assignment/assignments/order/{oid}/complete', method='POST', body={'driver_id': did})
        return True, oid, c_code, None
    return False, oid, c_code, c_resp


statuses_to_drain = ['pending', 'accepted', 'sorted', 'in_transit', 'on_site']
print('=== Escaneando y completando todas las órdenes pendientes / activas (paralelo x20) ===', flush=True)

total_completed = 0
total_failed = 0

for st in statuses_to_drain:
    print(f'\nProcesando estado: [{st.upper()}]...', flush=True)
    while True:
        url = f'{gateway}/order/orders?page=1&pageSize=100&status={st}'
        code, res = make_req(url)
        if code != 200 or not isinstance(res, dict):
            print(f'  Error consultando [{st}]: {code} {res}', flush=True)
            break
        items = res.get('data') or res.get('items') or []
        if not items:
            print(f'  No quedan órdenes en estado [{st}].', flush=True)
            break

        print(f'  Lote obtenido: {len(items)} órdenes en [{st}]. Completando en paralelo...', flush=True)
        batch_ok = 0
        with ThreadPoolExecutor(max_workers=20) as ex:
            futures = [ex.submit(complete_one, o) for o in items]
            for fut in as_completed(futures):
                ok, oid, c_code, err = fut.result()
                if ok:
                    total_completed += 1
                    batch_ok += 1
                else:
                    total_failed += 1
                    print(f'    Error completando orden {oid}: {c_code} {err}', flush=True)

        print(f'  -> Lote completado: {batch_ok}/{len(items)} (acumulado: {total_completed})', flush=True)
        if batch_ok == 0:
            break
        time.sleep(0.2)

print(f'\n========================================', flush=True)
print(f'Total de órdenes completadas: {total_completed} (fallidas: {total_failed})', flush=True)
print(f'========================================', flush=True)

print('\n=== Verificación Final de Estados Activos ===', flush=True)
for st in statuses_to_drain:
    url = f'{gateway}/order/orders?page=1&pageSize=10&status={st}'
    code, res = make_req(url)
    items = res.get('data') or res.get('items') or [] if isinstance(res, dict) else []
    total = res.get('total', len(items)) if isinstance(res, dict) else len(items)
    print(f'Status [{st.upper()}]: {total} órdenes restantes.', flush=True)
