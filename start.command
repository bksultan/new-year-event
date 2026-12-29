#!/bin/bash
# Двойной щелчок: запускает сайт и открывает его в браузере. Окно не закрывать, пока сайт нужен.
cd "$(dirname "$0")" || exit 1
exec python3 - "$@" <<'PY'
import http.server, sys, threading, webbrowser

URL = 'http://localhost:8765/'

class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')  # правки видны сразу после обновления страницы
        super().end_headers()
    def log_message(self, *args):
        pass

class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128  # у обычного http.server очередь 5, и часть файлов может не загрузиться

show = '--no-browser' not in sys.argv
try:
    server = Server(('127.0.0.1', 8765), Handler)
except OSError:
    print('Сайт уже запущен:', URL)
    if show: webbrowser.open(URL)
    sys.exit()
print('Сайт работает:', URL)
print('Не закрывайте это окно, пока он нужен.')
if show: threading.Timer(0.5, webbrowser.open, [URL]).start()
try:
    server.serve_forever()
except KeyboardInterrupt:
    pass
PY
