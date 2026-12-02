import urllib.request
import re
import ssl

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

req = urllib.request.Request('https://neu-dev.gonau.com')
try:
    with urllib.request.urlopen(req, context=ctx) as r:
        html = r.read().decode('utf-8')
    js_files = re.findall(r'src=["\']([^"\']+\.js)["\']', html)
    print('JS files:', js_files)
    
    # Download each JS file and search for "Sin ubicación reciente" or block reasons
    for js_url in js_files:
        if not js_url.startswith('http'):
            js_url = 'https://neu-dev.gonau.com' + js_url
        print('Fetching:', js_url)
        with urllib.request.urlopen(urllib.request.Request(js_url), context=ctx) as r_js:
            content = r_js.read().decode('utf-8', errors='ignore')
            for phrase in ['Sin ubicación reciente', 'DRIVER_OFFLINE', 'assignment_block_reason', 'last_location', 'driver_working']:
                matches = [m.start() for m in re.finditer(re.escape(phrase), content)]
                if matches:
                    print(f"Found '{phrase}' in {js_url}: {len(matches)} times")
                    for m in matches[:3]:
                        print("  Snippet:", content[max(0, m-80):min(len(content), m+120)])
except Exception as e:
    print('Err:', e)
