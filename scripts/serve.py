"""Serve only the public tree, on the port assigned by portless."""
import http.server
import os
from pathlib import Path

os.chdir(Path(__file__).resolve().parents[1] / 'site')
http.server.ThreadingHTTPServer(
    ('127.0.0.1', int(os.environ['PORT'])), http.server.SimpleHTTPRequestHandler
).serve_forever()

