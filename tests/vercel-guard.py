"""Offline CI dry-run policy. No credentials or Vercel CLI needed."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def unique(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError('Duplicate JSON keys in Vercel configuration')
    return obj


def require(condition, message):
    if not condition:
        raise SystemExit(message)


for base in (ROOT, ROOT / 'frontend'):
    for name in ('.vercel', 'vercel.ts', 'vercel.mjs', 'vercel.js'):
        require(not (base / name).exists(), f'Unexpected Vercel override: {base / name}')
    ignores = set((base / '.vercelignore').read_text().splitlines())
    required = {'**/.env*', '**/*.db*', '**/*.sqlite*', '**/*.pem', '**/*.key', '**/test-reports/'}
    require(required <= ignores and not any(x.startswith('!') for x in ignores),
            f'Check upload exclusions in {base}')

for path in ('vercel.json', 'frontend/vercel.json', 'docs/vercel/vercel.phase1-frontend-only.json',
             'docs/vercel/vercel.phase2-services.json'):
    config = json.loads((ROOT / path).read_text(), object_pairs_hook=unique)
    rules = config['git']['deploymentEnabled']
    require(isinstance(rules, dict) and set(rules) == {'main', '*'} and
            all(v is False for v in rules.values()), f'Git deploy guard violated: {path}')
    if path.startswith('docs/'):
        web = config.get('services', {}).get('frontend', config)
        headers = {h['key'].lower(): h['value'] for rule in web['headers'] if rule['source'] == '/(.*)'
                   for h in rule['headers']}
        require('camera=(self)' in headers['permissions-policy'], f'QR camera disabled: {path}')
        require(headers['referrer-policy'] == 'no-referrer', f'Ticket referrer risk: {path}')
        require(any(rule['source'] == '/api/(.*)' and any(
            h['key'].lower() == 'cache-control' and h['value'] == 'private, no-store'
            for h in rule['headers']) for rule in config['headers']), f'Check API caching: {path}')
require((ROOT / 'frontend/.nvmrc').read_text().strip() == '22.24.0', 'Unexpected Node version')
