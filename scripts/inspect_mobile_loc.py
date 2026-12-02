import urllib.request
import ssl
import json

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

direct = 'https://driver-service-578126443434.us-central1.run.app'
r = urllib.request.Request(direct + '/api-json')
with urllib.request.urlopen(r, context=ctx) as res:
    data = json.loads(res.read().decode('utf-8'))
    loc_spec = data.get('paths', {}).get('/drivers/mobile/location', {})
    print(json.dumps(loc_spec, indent=2))
