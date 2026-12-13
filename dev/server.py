# Local test server for the site (not deployed): like `python3 -m http.server 8000`,
# but tells browsers not to keep old copies, so a phone on the same Wi-Fi always gets
# the latest files after a change. Run from the project folder: python3 dev/server.py
import http.server
import socketserver

PORT = 8000


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


if __name__ == "__main__":
    with Server(("", PORT), NoCacheHandler) as httpd:
        print(f"Serving on http://localhost:{PORT} (no browser cache)")
        httpd.serve_forever()
