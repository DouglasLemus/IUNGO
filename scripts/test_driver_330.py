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

def make_req(url, method="GET", headers=None, body=None):
    base_headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json"
    }
    if headers:
        base_headers.update(headers)
    data = json.dumps(body).encode("utf-8") if body else None
    req = urllib.request.Request(url, data=data, headers=base_headers, method=method)
    try:
        with urllib.request.urlopen(req, context=ctx) as resp:
            content = resp.read().decode("utf-8")
            return resp.status, json.loads(content) if content else {}
    except urllib.error.HTTPError as e:
        content = e.read().decode("utf-8")
        try:
            return e.code, json.loads(content)
        except:
            return e.code, content
    except Exception as e:
        return 0, str(e)

# 1. Driver 330 mobile login
print("--> 1. Mobile login driver 330 (anibalzaghi1@gmail.com)")
status, res = make_req(
    "https://dev.api.sv.gonau.com/driver/drivers/mobile/login/verification",
    method="POST",
    body={"email": "anibalzaghi1@gmail.com"}
)
print("Login status:", status, res)

session_id = res.get("session_id")
if not session_id:
    print("Failed to get session_id")
    exit()

# 2. Check-in to branch 137
print(f"--> 2. Check-in driver 330 to branch 137 with session {session_id}")
status, res = make_req(
    "https://dev.api.sv.gonau.com/driver/drivers/330/check-in/137",
    method="PUT",
    headers={"x-driver-session": session_id}
)
print("Check-in status:", status, res)

# 3. Send location for driver 330 (coordinates for branch 137: 14.80299, -90.1927)
print("--> 3. Send location for driver 330")
status, res = make_req(
    "https://dev.api.sv.gonau.com/driver/drivers/mobile/location",
    method="PATCH",
    headers={"x-driver-session": session_id},
    body={
        "driverId": 330,
        "lat": 14.80299,
        "lng": -90.1927,
        "speed": 0,
        "heading": 0
    }
)
print("Patch driver location status:", status, res)

# 4. Check assignment available for order 72071
print("--> 4. Check assignment-available for order 72071")
status, res = make_req(
    "https://dev.api.sv.gonau.com/driver/drivers/assignment-available/order/72071",
    method="GET"
)
print("Order 72071 available drivers status:", status)
if isinstance(res, list):
    for d in res:
        if d.get("id") == 330:
            print("Driver 330 state:", json.dumps(d, indent=2))
