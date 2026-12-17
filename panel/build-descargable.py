#!/usr/bin/env python3
"""Genera la versión descargable (un solo HTML con todo incrustado) para vender.
Uso: python3 panel/build-descargable.py salida.html"""
import base64, pathlib, sys
d = pathlib.Path(__file__).parent
html = (d / 'index.html').read_text(encoding='utf-8')
SHIM = (b'self.__spa=Uint8Array.from(atob("' + base64.b64encode((d / 'vendor/tesseract/lang/spa.traineddata.gz').read_bytes()) +
        b'"),function(c){return c.charCodeAt(0)});(function(){var f=self.fetch;self.fetch=function(u,o){'
        b'if(String(u).indexOf("incrustado.invalid")>=0)return Promise.resolve(new Response(self.__spa));return f.apply(self,arguments)}})();\n')
def b64(p):
    if isinstance(p, tuple):  # varios archivos unidos (núcleo OCR + worker en un solo script)
        return base64.b64encode(SHIM + b'\n;\n'.join((d / x).read_bytes() for x in p)).decode()
    return base64.b64encode((d / p).read_bytes()).decode()
libs = {'tess': 'vendor/tesseract/tesseract.min.js', 'tessworker': ('vendor/tesseract/core/tesseract-core-lstm.wasm.js', 'vendor/tesseract/worker.min.js'),
        'pdf': 'vendor/pdfjs/pdf.min.mjs', 'pdfworker': 'vendor/pdfjs/pdf.worker.min.mjs', 'xlsx': 'vendor/xlsx/xlsx.full.min.js'}
emb = ''.join(f'<script type="application/octet-stream" id="lib-{k}">{b64(v)}</script>\n' for k, v in libs.items())
code = lambda p: (d / p).read_text(encoding='utf-8').replace('</script', '<\\/script')
html = html.replace('<link rel="stylesheet" href="style.css">', '<style>' + (d / 'style.css').read_text(encoding='utf-8') + '</style>')
html = html.replace('<meta name="robots" content="noindex">\n', '')
html = html.replace('<script src="calc.js"></script>\n<script src="app.js"></script>',
                    emb + '<script>' + code('calc.js') + '</script>\n<script>' + code('app.js') + '</script>')
out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'Panel-del-trimestre.html')
out.write_text(html, encoding='utf-8')
print(out, round(out.stat().st_size / 1e6, 1), 'MB')
