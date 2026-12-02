import urllib.request
import json
import ssl

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

# Read token from env.conf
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

print("--- 1. Connected drivers ---")
status, res = get_json('https://dev.api.sv.gonau.com/driver/drivers/connected')
print(f"Status: {status}, Response: {res}")

print("\n--- 2. Assignment available branch 133 ---")
status, res = get_json('https://dev.api.sv.gonau.com/driver/drivers/assignment-available/branch/133')
print(f"Status: {status}")
if isinstance(res, list):
    print(f"Total drivers in branch 133: {len(res)}")
    for d in res:
        print(f"ID: {d.get('id')} | Name: {d.get('name')} | Status: {d.get('status')} | Block Reason: {d.get('assignment_block_reason')} | Working: {d.get('driver_working')} | Checked In: {d.get('is_checked_in')} | Last Loc: {d.get('last_location') is not None}")
else:
    print("Response:", res)

print("\n--- 3. Assignment available branch 137 ---")
status, res = get_json('https://dev.api.sv.gonau.com/driver/drivers/assignment-available/branch/137')
print(f"Status: {status}")
if isinstance(res, list):
    print(f"Total drivers in branch 137: {len(res)}")
    for d in res:
        print(f"ID: {d.get('id')} | Name: {d.get('name')} | Status: {d.get('status')} | Block Reason: {d.get('assignment_block_reason')} | Working: {d.get('driver_working')} | Checked In: {d.get('is_checked_in')} | Last Loc: {d.get('last_location') is not None}")
else:
    print("Response:", res)
