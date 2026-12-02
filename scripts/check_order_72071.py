import urllib.request
import json
import ssl

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

token = ""
with open("env.conf", "r", encoding="utf-8") as f:
    for line in f:
        if line.startswith("ACCESS_TOKEN="):
            token = line.strip().split("=", 1)[1]

headers = {
    "Authorization": f"Bearer {token}",
    "Content-Type": "application/json"
}

def get_json(url):
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, context=ctx) as resp:
            return resp.status, json.loads(resp.read().decode('utf-8'))
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode('utf-8')
    except Exception as e:
        return 0, str(e)

status, res = get_json('https://dev.api.sv.gonau.com/driver/drivers/assignment-available/order/72071')
print(f"Status: {status}")
if isinstance(res, list):
    for d in res:
        print(d)
else:
    print(res)
