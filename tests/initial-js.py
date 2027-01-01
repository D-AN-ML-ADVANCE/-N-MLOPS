"""Measure initial scripts in Next build output (.next or out); --check enforces CI limits."""
import argparse
import gzip
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

# Raw bytes, not compressed transfer sizes. Allow modest build variation but
# catch accidentally importing the map, QR scanner or charts on initial load.
BUDGET = {
    'index': 800_000, 'admin': 910_000, 'doctor': 880_000,
    'reception': 880_000, 'hospital': 840_000, 'clinic-2d': 1_140_000,
    'queue/active': 930_000, 'login/staff': 810_000,
}
PRIVATE = {
    'admin', 'admin/rooms', 'doctor', 'doctor/room', 'hospital', 'journey',
    'login/admin', 'login/hospital', 'login/patient', 'login/staff', 'queue/active',
    'reception', 'reception/twin', 'register', 'verify',
}


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.urls = set()
        self.robots = set()

    def handle_starttag(self, tag, attrs):
        data = dict(attrs)
        if tag == 'script' and data.get('src'):
            path = urlsplit(data['src']).path
            if '/_next/static/' in path:
                self.urls.add(path.split('/_next/', 1)[1])
        if tag == 'meta' and data.get('name') == 'robots':
            self.robots.update(s.strip().lower() for s in data['content'].split(','))


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('root', type=Path)
    cli.add_argument('--check', action='store_true')
    args = cli.parse_args()
    server = args.root / 'server/app'
    html, assets = (server, args.root) if server.is_dir() else (args.root, args.root / '_next')
    errors = []
    routes = list(BUDGET)
    if args.check:
        routes.extend(sorted(PRIVATE - BUDGET.keys()))
    for name in routes:
        page = Page()
        file = html / (name + '.html')
        if not file.is_file():  # trailingSlash export (GitHub Pages)
            file = html / name / 'index.html'
        page.feed(file.read_text(encoding='utf-8'))
        if args.check and name in PRIVATE and not {'noindex', 'nofollow'} <= page.robots:
            errors.append(f'{name}: missing noindex/nofollow')
        if name not in BUDGET:
            continue
        if not page.urls:
            errors.append(f'{name}: no Next scripts found')
            continue
        scripts = [(assets / path).read_bytes() for path in page.urls]
        size = sum(map(len, scripts))
        print(name, len(scripts), size, sum(len(gzip.compress(js, 6)) for js in scripts))
        if args.check and size > BUDGET[name]:
            errors.append(f'{name}: {size} > {BUDGET[name]} bytes')
    if errors:
        raise SystemExit('\n'.join(errors))


if __name__ == '__main__':
    main()
