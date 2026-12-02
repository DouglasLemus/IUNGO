import urllib.request
import ssl
import re

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

url = 'https://neu-dev.gonau.com/assets/index-CY9S4NYk.js'
with urllib.request.urlopen(urllib.request.Request(url), context=ctx) as r:
    text = r.read().decode('utf-8', errors='ignore')

# Search for socket event listeners like .on("...", ...)
events = re.findall(r'\.on\(["\']([^"\']+)["\']', text)
print('Socket events listened in NEU frontend:', set(events))

# Search for socket emits like .emit("...", ...)
emits = re.findall(r'\.emit\(["\']([^"\']+)["\']', text)
print('Socket events emitted:', set(emits))
