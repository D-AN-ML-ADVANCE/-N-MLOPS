"""Guards for the write boundary; exercise behavior in room/shift/operations suites."""
import ast
from pathlib import Path

import pytest


BACKEND = Path(__file__).resolve().parents[1]


def module(name):
    return ast.parse((BACKEND / f'{name}.py').read_text(encoding='utf-8'))


@pytest.mark.parametrize('name', ['room_store', 'room_commands', 'visit_commands', 'staff_commands', 'operations', 'care'])
def test_no_import_back_to_http_entrypoints(name):
    forbidden = {'main', 'rooms_api', 'operations_api'}
    for node in ast.walk(module(name)):
        if isinstance(node, ast.ImportFrom):
            assert (node.module or '').split('.')[0] not in forbidden
        elif isinstance(node, ast.Import):
            assert not forbidden.intersection(n.name.split('.')[0] for n in node.names)


def test_room_store_does_not_end_caller_transaction():
    for node in ast.walk(module('room_store')):
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
            assert node.func.attr not in {'commit', 'rollback'}


@pytest.mark.parametrize('router,handlers', [
    ('rooms_api', {'create_room', 'create_shift', 'handover_shift', 'check_in_shift'}),
    ('operations_api', {'assign_staff', 'exception'}),
])
def test_extracted_http_handlers_do_not_write_directly(router, handlers):
    funcs = {n.name: n for n in module(router).body if isinstance(n, ast.FunctionDef)}
    for name in handlers:
        for node in ast.walk(funcs[name]):
            if isinstance(node, ast.Attribute) and isinstance(node.value, ast.Name):
                assert node.value.id != 'db', f'{name} uses db.{node.attr} directly'
