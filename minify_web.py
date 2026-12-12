#!/usr/bin/env python3
"""
Minificación automática de assets web para Invernadero.
Basado en ESP32-Base minify_dashboard.py

Genera include/web/WebAssets.hpp con arrays gzipped de:
- INDEX_HTML (dashboard principal)
- PINS_HTML (configuración de pines)
- OTA_HTML (gestión OTA)
- LOGIN_HTML (login)
"""

import os
import sys
import gzip
import re
from pathlib import Path

# Get script directory (works both as __file__ and when exec'd by PlatformIO)
import sys
SCRIPT_DIR = Path(sys.argv[0]).parent if __name__ == '__main__' else Path.cwd()
WEB_DIR = SCRIPT_DIR / "web"
OUTPUT_FILE = SCRIPT_DIR / "include" / "web" / "WebAssets.hpp"

# Try to import better minifiers if available
try:
    import rjsmin
    _minify_js = rjsmin.jsmin
    print("Usando rjsmin para JavaScript")
except ImportError:
    _minify_js = None

try:
    import csscompressor
    _minify_css = csscompressor.compress
    print("Usando csscompressor para CSS")
except ImportError:
    _minify_css = None

try:
    import htmlmin
    _minify_html = lambda h: htmlmin.minify(h, remove_comments=True, remove_empty_space=True)
    print("Usando htmlmin para HTML")
except ImportError:
    _minify_html = None

# Simple fallback minifiers
def _simple_minify_html(html):
    html = re.sub(r'<!--.*?-->', '', html, flags=re.DOTALL)
    html = re.sub(r'>\s+<', '><', html)
    html = re.sub(r'\s+', ' ', html)
    html = re.sub(r'^\s+|\s+$', '', html, flags=re.MULTILINE)
    return html.strip()

def _simple_minify_css(css):
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.DOTALL)
    css = re.sub(r'\s*([{}:;,])\s*', r'\1', css)
    css = re.sub(r';}', '}', css)
    css = re.sub(r'\s+', ' ', css)
    return css.strip()

def _simple_minify_js(js):
    js = re.sub(r'//.*$', '', js, flags=re.MULTILINE)
    js = re.sub(r'/\*.*?\*/', '', js, flags=re.DOTALL)
    lines = [line.strip() for line in js.split('\n') if line.strip()]
    return ' '.join(lines)

# Use best available minifier
minify_html = _minify_html or _simple_minify_html
minify_css = _minify_css or _simple_minify_css
minify_js = _minify_js or _simple_minify_js

def read_file(path):
    """Lee archivo como texto."""
    with open(path, 'r', encoding='utf-8') as f:
        return f.read()

def write_file(path, content):
    """Escribe archivo."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(content)

def gzip_compress(data):
    """Comprime con gzip nivel 9."""
    return gzip.compress(data.encode('utf-8'), compresslevel=9)

def array_to_cpp(name, data):
    """Convierte bytes a array C++."""
    lines = []
    for i in range(0, len(data), 12):
        chunk = data[i:i+12]
        line = ', '.join(f'0x{b:02X}' for b in chunk)
        lines.append(f'  {line}')
    return f'const uint8_t {name}[] = {{\n{",\n".join(lines)}\n}};\nconst size_t {name}_len = {len(data)};\n'

def inline_resources(html, css_files, js_files):
    """Inlines CSS and JS into HTML."""
    # Minify and combine CSS
    css_content = ''
    for css_file in css_files:
        css_path = WEB_DIR / css_file
        if css_path.exists():
            css_content += minify_css(read_file(css_path)) + '\n'

    # Minify and combine JS
    js_content = ''
    for js_file in js_files:
        js_path = WEB_DIR / js_file
        if js_path.exists():
            js_content += minify_js(read_file(js_path)) + '\n'

    # Replace CSS links with inline style
    style_tag = f'<style>{css_content}</style>'
    html = re.sub(r'<link rel="stylesheet" href="[^"]*">', '', html)
    html = html.replace('</head>', f'{style_tag}</head>')

    # Replace JS scripts with inline script
    script_tag = f'<script>{js_content}</script>'
    html = re.sub(r'<script src="[^"]*"></script>', '', html)
    html = html.replace('</body>', f'{script_tag}</body>')

    return minify_html(html)

def process_page(page_name, html_file, css_files, js_files):
    """Procesa una página completa."""
    print(f"Procesando {page_name}...")

    html_path = WEB_DIR / html_file
    if not html_path.exists():
        print(f"  ADVERTENCIA: {html_file} no encontrado")
        return None, None

    html = read_file(html_path)
    html = inline_resources(html, css_files, js_files)
    gzipped = gzip_compress(html)

    var_name = page_name.upper().replace('-', '_') + '_HTML_GZ'
    cpp_array = array_to_cpp(var_name, gzipped)

    print(f"  {html_file}: {len(html)} bytes -> {len(gzipped)} bytes gzipped ({100*len(gzipped)/len(html):.1f}%)")
    return var_name, cpp_array

def main():
    print("=== Minificación Web Invernadero ===")
    print(f"Directorio source: {WEB_DIR}")
    print(f"Archivo salida: {OUTPUT_FILE}")
    print()

    # CSS files in order
    css_files = [
        'css/tokens.css',
        'css/layout.css',
        'css/components.css',
        'css/theme.css'
    ]

    # JS files in order
    js_files = [
        'js/utils.js',
        'js/api.js',
        'js/sensors.js',
        'js/actuators.js',
        'js/ota.js',
        'js/pins.js'
    ]

    # Pages to process
    pages = [
        ('index', 'index.html', css_files, js_files),
        ('pins', 'pins.html', css_files, js_files),
        ('ota', 'ota.html', css_files, js_files),
        ('login', 'login.html', css_files, js_files[:2]),  # login only needs utils + api
    ]

    arrays = []
    for name, html_file, page_css, page_js in pages:
        var_name, cpp = process_page(name, html_file, page_css, page_js)
        if var_name:
            arrays.append((var_name, cpp))

    # Generate header file
    header = '''// Web Assets - Generado automáticamente por minify_web.py
// NO EDITAR MANUALMENTE - Ejecutar: python minify_web.py

#pragma once

namespace gh {
namespace WebAssets {

'''

    for var_name, cpp in arrays:
        header += cpp + '\n\n'

    header += '''// Alias para compatibilidad
const uint8_t* INDEX_HTML = INDEX_HTML_GZ;
const size_t INDEX_HTML_len = INDEX_HTML_GZ_len;
const uint8_t* PINS_HTML = PINS_HTML_GZ;
const size_t PINS_HTML_len = PINS_HTML_GZ_len;
const uint8_t* OTA_HTML = OTA_HTML_GZ;
const size_t OTA_HTML_len = OTA_HTML_GZ_len;
const uint8_t* LOGIN_HTML = LOGIN_HTML_GZ;
const size_t LOGIN_HTML_len = LOGIN_HTML_GZ_len;

} // namespace WebAssets
} // namespace gh
'''

    write_file(OUTPUT_FILE, header)
    print(f"\nGenerado: {OUTPUT_FILE}")

    # Summary
    print("\n=== Resumen ===")
    for var_name, cpp in arrays:
        size_match = re.search(r'(\d+);', cpp.split('_len = ')[1])
        if size_match:
            size = int(size_match.group(1))
            print(f"  {var_name}: {size} bytes")

if __name__ == '__main__':
    main()