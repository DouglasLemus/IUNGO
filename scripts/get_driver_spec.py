import urllib.request
import ssl
import re
import json

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

direct = 'https://driver-service-578126443434.us-central1.run.app'
req = urllib.request.Request(direct + '/api')
with urllib.request.urlopen(req, context=ctx) as resp:
    html = resp.read().decode('utf-8')

for path in ['/api-json', '/openapi.json', '/api/json', '/swagger.json']:
    try:
        r = urllib.request.Request(direct + path)
        with urllib.request.urlopen(r, context=ctx) as res:
            data = json.loads(res.read().decode('utf-8'))
            print('FOUND SPEC AT:', path)
            print('Paths:', list(data.get('paths', {}).keys()))
            break
    except Exception:
        pass
