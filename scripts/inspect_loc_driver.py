import urllib.request
import ssl
import json

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

loc_direct = 'https://location-service-578126443434.us-central1.run.app'
r = urllib.request.Request(loc_direct + '/api-json')
with urllib.request.urlopen(r, context=ctx) as res:
    data = json.loads(res.read().decode('utf-8'))
    print(json.dumps(data.get('paths', {}).get('/locations/driver/{driverId}', {}), indent=2))
