import re
import html

content = open('reporte_1000_ordenes_1h.html', 'r', encoding='utf-8').read()

# Extract tables
tables = re.findall(r'<table.*?>(.*?)</table>', content, re.DOTALL)
print(f"Total tables found: {len(tables)}")

for idx, t in enumerate(tables):
    print(f"\n=================== TABLE {idx+1} ===================")
    rows = re.findall(r'<tr.*?>(.*?)</tr>', t, re.DOTALL)
    for r in rows:
        cells = re.findall(r'<t[hd].*?>(.*?)</t[hd]>', r, re.DOTALL)
        clean_cells = [re.sub(r'<.*?>', '', c).strip() for c in cells]
        clean_cells = [html.unescape(c) for c in clean_cells if c]
        if clean_cells:
            print(" | ".join(clean_cells))
