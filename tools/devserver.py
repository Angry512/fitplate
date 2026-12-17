"""Local dev server for FitPlate: like `python -m http.server`, but sends Cache-Control: no-store so reloads always pick up edits.
Usage: python tools/devserver.py [port]   (default 8765) then open http://localhost:8765"""
import http.server, sys, os, functools

class NoStore(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(NoStore, directory=root)).serve_forever()
