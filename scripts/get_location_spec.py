import urllib.request
import ssl
import json

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

loc_direct = 'https://location-service-578126443434.us-central1.run.app'

for path in ['/api-json', '/openapi.json', '/api/json', '/swagger.json', '/api']:
    try:
        r = urllib.request.Request(loc_direct + path)
        with urllib.request.urlopen(r, context=ctx) as res:
            text = res.read().decode('utf-8')
            print(f'FOUND {path}: {text[:200]}')
            if 'paths' in text:
                data = json.loads(text)
                print('Location Paths:', list(data.get('paths', {}).keys()))
                break
    except Exception as e:
        pass
