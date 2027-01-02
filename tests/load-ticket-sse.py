"""Standalone synthetic load test, disposable PostgreSQL only."""
import asyncio
from collections import Counter, defaultdict
from math import ceil
import os
from pathlib import Path
import secrets
import shutil
import signal
import socket
import subprocess as sp
import sys
import tempfile
from time import monotonic as now, sleep
import httpx

ROOT = Path(__file__).resolve().parents[1]
PROXY = '--nginx' in sys.argv
N = int(os.getenv('QL_LOAD_USERS', '60'))
if not 2 <= N <= 300:
    raise ValueError('Use 2..300 synthetic users')


async def load(url, tickets, change):
    times = defaultdict(list)
    errors = Counter()
    workers = Counter()
    ready = asyncio.Event()
    reopened = asyncio.Event()
    first_wave = asyncio.Event()
    began = now()
    async with httpx.AsyncClient(base_url=url, trust_env=False, timeout=12,
                                 limits=httpx.Limits(max_connections=3*N+8)) as client:
        async def poll(pid, headers, priority, key):
            before = now()
            r = await client.get(f'/patients/{pid}/queue-status', headers=headers)
            r.raise_for_status()
            data = r.json()
            if (data['patient_id'] != pid or data['priority'] != priority
                    or data['queue_position'] != data['your_token']
                    or data['patients_ahead'] != data['your_token'] - 1):
                raise ValueError('wrong ticket or stale priority')
            times[key].append(now() - before)

        async def watch(pid, headers, reconnect=False):
            before = now()
            async with client.stream('GET', f'/patients/{pid}/updates', headers=headers) as r:
                r.raise_for_status()
                if PROXY and (r.headers.get('x-ql-proxy') != 'nginx' or 'no-store' not in r.headers.get('cache-control', '')):
                    raise ValueError('unverified proxy')
                beats = 0
                async for line in r.aiter_lines():
                    if line == 'data: ready':
                        workers[r.headers['x-worker']] += 1
                        if reconnect:
                            times['reopen'].append(now() - before)
                            if len(times['reopen']) == N:
                                reopened.set()
                            continue
                        times['ready'].append(now() - before)
                        if len(times['ready']) == N:
                            ready.set()
                    elif line == 'data: refresh':
                        times['refresh'].append(now() - start)
                        await poll(pid, headers, 'regular' if reconnect else 'follow_up', 'refetch')
                        times['visible'].append(now() - start)
                        if not PROXY or reconnect:
                            return
                        if len(times['visible']) == N:
                            first_wave.set()
                    elif line == ': heartbeat':
                        beats += 1
                    elif line not in ('', ': heartbeat'):
                        raise ValueError('unexpected frame')
            if PROXY and not reconnect and beats == 58:
                return await watch(pid, headers, True)
            raise EOFError('missing refresh or premature EOF')

        async def run(fn, *args):
            try:
                await asyncio.wait_for(fn(*args), 185 if fn is watch and PROXY else 35)
            except Exception as e:
                detail = e.response.status_code if isinstance(e, httpx.HTTPStatusError) else type(e).__name__
                errors[f'{fn.__name__}: {detail}'] += 1

        for _ in range(200):
            try:
                if (await client.get('/patients/1/updates')).status_code == 401:
                    break
            except httpx.ConnectError:
                pass
            await asyncio.sleep(.1)
        else:
            raise RuntimeError('API unavailable')
        await asyncio.sleep(1)
        async with client.stream('GET', f'/patients/{tickets[0][0]}/updates', headers=tickets[1][1]) as r:
            if r.status_code != 403:
                errors['cross-ticket not denied'] += 1
        streams = [asyncio.create_task(run(watch, *t)) for t in tickets]
        try:
            await asyncio.wait_for(ready.wait(), 8)
        except asyncio.TimeoutError:
            errors['ready timeout'] += 1
        for i in range(2):
            if i:
                await asyncio.sleep(5)
            await asyncio.gather(*(run(poll, *t, 'regular', 'mixed') for t in tickets))
        start = change('follow_up')
        if PROXY:
            await asyncio.wait_for(first_wave.wait(), 20)
            for _ in range(17):
                await asyncio.sleep(5)
                await asyncio.gather(*(run(poll, *t, 'follow_up', 'mixed') for t in tickets))
            await asyncio.wait_for(reopened.wait(), 60)
            start = change('regular')
        await asyncio.gather(*streams)
        if PROXY:
            change('follow_up')
        for i in range(3):
            if i == 1:
                change('regular')
            await asyncio.gather(*(run(poll, *t, 'regular' if i else 'follow_up', 'poll') for t in tickets))
            if i < 2:
                await asyncio.sleep(2)
    if len(workers) != 3:
        errors['not all workers observed'] += 1
    lines = ['# SSE tải local, 2026-12-31', '',
             f'PostgreSQL 16 Docker riêng, Uvicorn 3 worker. {N} vé waiting cùng khoa, số điện thoại và JWT khác nhau. Số stream theo worker: {sorted(workers.values())}.',
             'Hai lượt GET đồng thời khi SSE mở, cách nhau 5 giây. Đổi priority bằng một transaction. refresh và visible tính từ khi commit trả về tới frame và tới khi đọc đúng queue-status. refetch chỉ tính GET. Sau ngắt SSE, ép polling 3 lượt nghỉ 2 s giữa các lượt, đổi lại priority trước lượt 2. Không chạy UI, OTP hay provider.', '',
             '| Mốc | Thành công/dự kiến | p95 ms (nearest rank) | max ms |', '|---|---:|---:|---:|']
    if PROXY:
        lines[3] = (f'Nginx HTTP loopback, {now()-began:.1f}s. 19 đợt GET khi mở SSE, 2 lần đổi ưu tiên, '
                    '58 heartbeat mỗi kết nối đầu, máy chủ kết thúc luồng, kết nối lại rồi 3 đợt polling dự phòng. Không UI hay TLS.')
    for key in ('ready', 'refresh', 'refetch', 'visible', 'mixed', 'poll') + (('reopen',) if PROXY else ()):
        values = sorted(times[key])
        expected = N * {'poll': 3, 'mixed': 2}.get(key, 1)
        if PROXY:
            expected = N * {'poll': 3, 'mixed': 19, 'ready': 1, 'reopen': 1}.get(key, 2)
        if len(values) != expected:
            errors['incomplete ' + key] += 1
        stats = f'{values[ceil(.95*len(values))-1]*1000:.1f} | {values[-1]*1000:.1f}' if values else '- | -'
        lines.append(f'| {key} | {len(values)}/{expected} | {stats} |')
    lines += ['', f'Lỗi ngoài dự kiến: {sum(errors.values())} {dict(errors)}. Kiểm tra riêng: thiếu JWT 401, JWT vé khác {r.status_code}. Một đợt ngắn, không suy ra tải bền vững.']
    report = '\n'.join(lines) + '\n'
    print(report)
    (ROOT/'test-reports').mkdir(exist_ok=True)
    prefix = 'proxy' if PROXY else 'mixed'
    (ROOT/f'test-reports/sse-{prefix}-{N}.md').write_text(report)
    return bool(errors)


def docker(*args):
    return sp.check_output(['docker', *args], text=True).strip()


def main():
    password = secrets.token_hex(20)
    cid = docker('run', '--rm', '-d', '-p', '127.0.0.1::5432', '-e', 'POSTGRES_PASSWORD='+password, 'postgres:16-alpine')
    try:
        port = docker('port', cid, '5432/tcp').split(':')[-1]
        for _ in range(80):
            if not sp.call(['docker','exec',cid,'pg_isready','-h','127.0.0.1','-U','postgres'], stdout=sp.DEVNULL):
                break
            sleep(.2)
        else:
            raise RuntimeError('PostgreSQL unavailable')
        with tempfile.TemporaryDirectory(dir=os.getenv('JCODE_SCRATCH_DIR')) as tmp:
            app = Path(tmp)/'backend'
            app.mkdir()
            for src in (ROOT/'backend').rglob('*.py'):
                dst = app/src.relative_to(ROOT/'backend')
                dst.parent.mkdir(exist_ok=True, parents=True)
                shutil.copyfile(src, dst)
            os.environ.clear()
            os.environ.update(PATH=os.defpath, HOME=tmp, APP_ENV='test', AUTH_SECRET=secrets.token_hex(32),
                              DATABASE_URL=f'postgresql://postgres:{password}@127.0.0.1:{port}/postgres')
            os.chdir(app)
            sys.path.insert(0, str(app))
            import main as api
            from database import SessionLocal
            from models import Patient
            from auth import create_token
            with SessionLocal() as db:
                tickets = []
                for i in range(1, N+1):
                    phone = f'090{i:07}'
                    p = Patient(name='Synthetic', age=30, department='Load', token_number=i, phone=phone)
                    db.add(p)
                    db.flush()
                    token = create_token(kind='patient', subject=phone, phone=phone, phone_verified=True)
                    tickets.append((p.id, {'Authorization':'Bearer '+token}))
                db.commit()

            def change(priority):
                with SessionLocal() as db:
                    db.query(Patient).filter(Patient.id.in_([t[0] for t in tickets])).update({'priority':priority})
                    db.commit()
                    return now()

            (app/'probe.py').write_text('''import os
from main import app as api
async def app(scope, receive, send):
    async def tagged(message):
        if message['type'] == 'http.response.start':
            message['headers'].append((b'x-worker', str(os.getpid()).encode()))
        await send(message)
    await api(scope, receive, tagged)
''')
            with socket.socket() as sock:
                sock.bind(('127.0.0.1', 0))
                url = f'http://127.0.0.1:{sock.getsockname()[1]}'
                proc = sp.Popen([sys.executable,'-m','uvicorn','probe:app','--fd',str(sock.fileno()),'--workers','3','--log-level','warning'], pass_fds=(sock.fileno(),), start_new_session=True)
                try:
                    if not PROXY:
                        return asyncio.run(load(url, tickets, change))
                    with socket.socket() as listener:
                        listener.bind(('127.0.0.1', 0))
                        port = str(listener.getsockname()[1])
                    conf = (ROOT/'tests/queue-nginx.conf').read_text().replace('PROXY_PORT', port).replace('API_PORT', str(sock.getsockname()[1]))
                    proxy = docker('run', '-d', '--rm', '--network', 'host', '--entrypoint', 'sh', 'nginx:alpine', '-c',
                                   'printf "%s" "$1" > /etc/nginx/nginx.conf && exec nginx -g "daemon off;"', 'sh', conf)
                    try:
                        return asyncio.run(load('http://127.0.0.1:'+port, tickets, change))
                    finally:
                        docker('rm','-f',proxy)
                finally:
                    proc.terminate()
                    try:
                        proc.wait(10)
                    except sp.TimeoutExpired:
                        os.killpg(proc.pid, signal.SIGKILL)
                        proc.wait()
    finally:
        os.chdir(ROOT)
        docker('rm','-f',cid)


if __name__ == '__main__':
    sys.exit(main())
