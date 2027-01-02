"""Fail closed on missing reports or high-severity extended CodeQL results."""
import json
import sys
from pathlib import Path


def check(folder):
    runs = 0
    failures = 0
    for report in folder.glob('*.sarif'):
        for run in json.loads(report.read_text(encoding='utf-8'))['runs']:
            driver = run['tool']['driver']
            if driver['name'] != 'CodeQL':
                raise ValueError('Unexpected scanner')
            rules = {r['id']: r for component in [driver, *run['tool'].get('extensions', [])]
                     for r in component.get('rules', [])}
            for result in run['results']:
                key = result['ruleId']
                rule = rules[key]
                score = float(rule.get('properties', {}).get('security-severity', 0))
                level = result.get('level', rule.get('defaultConfiguration', {}).get('level'))
                if score >= 7 or level == 'error':
                    print(f'Blocking CodeQL finding: {key} (score: {score})')
                    failures += 1
            runs += 1
    if not runs:
        raise ValueError('Missing CodeQL results')
    return int(failures > 0)


if __name__ == '__main__':
    sys.exit(check(Path(sys.argv[1])))
