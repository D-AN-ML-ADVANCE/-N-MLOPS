"""Fail when 3D room identities or OPD mappings diverge from dispatch."""
import ast
import re
from pathlib import Path

root = Path(__file__).resolve().parents[1]
lib = root / 'frontend/lib'
source = (lib / 'clinic-shared.ts').read_text(encoding='utf-8')
pairs = re.findall(r'\["(p\d+)", "([a-z_]+)"\]', source.split('const originals =', 1)[1].split(']);', 1)[0])
rooms = re.findall(r'\["(p\d+)", "(P\d+)", "([^"]+)", "([^"]+)"',
                   (lib / 'clinic2d-data.ts').read_text(encoding='utf-8'))
world = {key: (code, vi, en) for key, code, vi, en in rooms}
module = ast.parse((root / 'backend/room_catalog.py').read_text(encoding='utf-8'))
expected = next(ast.literal_eval(node.value) for node in module.body if isinstance(node, ast.Assign)
                and node.targets[0].id == 'OPD')
assert len(world) == len(rooms) == 48
assert len(pairs) == len(dict(pairs)) == len(expected) == 6
assert {world[key][0]: (dept, *world[key][1:]) for key, dept in pairs} == expected
clones = next(ast.literal_eval(node.value) for node in module.body if isinstance(node, ast.Assign)
              and node.targets[0].id == 'CLONES')
links = re.findall(r'\["(b\d+)", "(p\d+)"\]', source)
assert len(links) == len(clones) == 18
assert {code.upper(): parent.upper() for code, parent in links} == clones
assert all(list(clones.values()).count(code) == 3 for code in expected)
assert all(1 <= int(code[1:]) <= 36 for code in clones)
print('PASS 6 clinics and 18 floor-2 clones')
