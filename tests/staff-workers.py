"""Launch 3 real Uvicorn workers. Only the dedicated throwaway Docker DB is accepted."""
import concurrent.futures
import http.client
import json
import os
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import tempfile
import time
from urllib.parse import urlsplit

import pyotp
from cryptography.fernet import Fernet

root = Path(__file__).resolve().parents[1] / 'backend'
sys.path.insert(0, str(root))
url = urlsplit(os.environ['DATABASE_URL'])
if url.hostname != '127.0.0.1' or url.path != '/ql_tmp' or os.getenv('QL_DISPOSABLE') != 'YES':
    raise SystemExit('Only disposable local ql_tmp is allowed.')
code = 'STAFF-QA'
pin = str(secrets.randbelow(90000000)+10000000)
seed = pyotp.random_base32()
os.environ.update(APP_ENV='production', AUTH_SECRET=secrets.token_hex(32), ADMIN_PIN='', HOSPITAL_PIN='',
                  STAFF_CODE=code, STAFF_PIN=pin, STAFF_MFA_STORE='database', STAFF_MFA_JSON='',
                  STAFF_MFA_KEY=Fernet.generate_key().decode(), DB_POOL_SIZE='3', DB_MAX_OVERFLOW='2',
                  RESEND_API_KEY='', RESEND_FROM='', TWILIO_ACCOUNT_SID='', TWILIO_AUTH_TOKEN='',
                  OTP_DEBUG='false', LOG_LEVEL='WARNING')


def call(conn, path, data=None, token=None):
    headers = {'Content-Type': 'application/json'}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    conn.request('POST' if data else 'GET', path, json.dumps(data) if data else None, headers)
    response = conn.getresponse()
    pid = response.getheader('x-qa-worker')
    body = response.read()
    return response.status, pid, json.loads(body)


def exercise(port):
    workers = {}
    for _ in range(180):
        conn = http.client.HTTPConnection('127.0.0.1', port, timeout=8)
        try:
            status, pid, _ = call(conn, '/health')
            if status == 200 and pid and pid not in workers:
                workers[pid] = conn
                if len(workers) == 3:
                    break
            else:
                conn.close()
        except OSError:
            conn.close()
        time.sleep(.1)
    assert len(workers) == 3, 'not all workers healthy'
    print('PASS cold boot: 3 distinct workers', flush=True)
    import enroll_staff
    import staff_mfa
    from database import SessionLocal
    import rotate_staff_pin
    a, b, c = workers.values()
    login = dict(employee_code=code, pin=pin, portal='staff')
    path = '/auth/staff-login'
    assert call(a, path, login)[0] == 503
    # Enrollment tests only: simulate ownership of the QA mailbox without touching providers.
    mailbox = []
    enroll_staff.resend_mail.send = lambda _addr, otp: mailbox.append(otp) or True
    totp = pyotp.TOTP(seed)
    enroll_staff.enroll(code, 'totp', seed, 'qa@example.com', lambda prompt: mailbox.pop() if 'Email' in prompt else totp.now())
    with SessionLocal() as db:
        row = db.query(staff_mfa.Enrollment).one()
        assert seed not in row.sealed and 'qa@example.com' not in row.sealed
    if time.time() % 30 > 26:
        time.sleep(31-time.time()%30)
    status, issuer, start = call(a, path, login)
    assert status == 202 and 'access_token' not in start, status
    payload = dict(portal='staff', challenge_id=start['challenge_id'], otp=totp.now())
    def verify(conn):
        return call(conn, '/auth/staff-verify', payload)
    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        replies = list(pool.map(verify, [b, c]))
    assert len({issuer, replies[0][1], replies[1][1]}) == 3
    assert sorted(x[0] for x in replies) == [200, 401], [x[0] for x in replies]
    token = next(x[2]['access_token'] for x in replies if x[0] == 200)
    assert all(call(conn, '/auth/map-access', token=token)[0] == 200 for conn in workers.values())
    print('PASS DB enrollment, TOTP 202 -> concurrent 200/401, JWT accepted on all 3 workers')
    rotate_staff_pin.getpass.getpass = lambda _: new_pin
    new_pin = str(int(pin)-1).zfill(8)
    assert rotate_staff_pin.main([code]) == 0
    assert all(call(conn, '/auth/map-access', token=token)[0] == 401 for conn in workers.values())
    print('PASS rotation revokes JWT across all workers')
    assert [call([a,b,c][i%3], path, login)[0] for i in range(9)] == [401]*8+[429]
    print('PASS shared PIN throttle: 8 denied, ninth throttled')
    for conn in workers.values():
        conn.close()


with tempfile.TemporaryDirectory() as d:
    wrapper = Path(d) / 'worker_probe.py'
    wrapper.write_text('import os\nfrom main import app\n@app.middleware("http")\n'
                       'async def probe(request, call_next):\n    r = await call_next(request)\n'
                       '    r.headers["x-qa-worker"] = str(os.getpid())\n    return r\n')
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = sock.getsockname()[1]
    server = subprocess.Popen([sys.executable,'-m','uvicorn','worker_probe:app','--app-dir',d,
                               '--host','127.0.0.1','--port',str(port),'--workers','3',
                               '--timeout-keep-alive','60','--no-access-log'], cwd=root)
    try:
        exercise(port)
    finally:
        server.terminate()
        server.wait(timeout=30)
