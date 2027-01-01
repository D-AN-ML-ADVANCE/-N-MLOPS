"""Offline ticket presentation; API lifecycle is covered by test_rooms_api.py."""
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
import os

root = Path(os.environ.get('QUEUE_EXPORT', 'frontend/out')).resolve()
base = 'http://127.0.0.1:8842'
now = datetime.now(timezone.utc)
identity = 'em_' + 'a'*64 if os.getenv('QA_EMAIL_ONLY') == '1' else '9876543210'
visit = dict(id=42, name='Example', age=30, phone=identity, token_number=17,
             status='waiting', department='general', priority='regular', created_at=now.isoformat())
snapshot = dict(patient_id=42, room_code='P102', patients_ahead=0, queue_position=1, current_token=15,
                your_token=17, estimated_wait_minutes=1, server_now=now.isoformat(),
                eta_at=(now+timedelta(seconds=3)).isoformat())
headers = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers':'authorization,content-type'}


def serve(route):
    url = urlparse(route.request.url)
    same_origin_api = url.netloc == '127.0.0.1:8842' and url.path.startswith('/api/')
    if url.netloc == '127.0.0.1:8842' and not same_origin_api:
        file = (root / ('queue/active.html' if url.path == '/queue/42' else url.path.lstrip('/'))).resolve()
        if root in file.parents and file.is_file():
            return route.fulfill(path=file)
        return route.abort()
    data = {'/patients/42':visit, '/patients/42/queue-status':dict(snapshot,status=visit['status']),
            '/patients/mine/active':[visit], '/rooms/visits/42/journey':dict(visit=visit,current_room_code='P102')}
    path = url.path.removeprefix('/api') if same_origin_api else url.path
    route.fulfill(json=data.get(path, []),headers=headers)


with sync_playwright() as pw:
    browser = pw.chromium.launch()
    for width in (390,1280):
        visit.update(status='waiting', visit_step='waiting')
        page = browser.new_page(viewport=dict(width=width,height=844),service_workers='block')
        errors = []
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.add_init_script("localStorage.setItem('queueless.patient',JSON.stringify({phone:" + repr(identity) + ",token:'fixture'}))")
        page.route('**/*', serve)
        page.goto(base+'/queue/42',wait_until='domcontentloaded')
        timer = page.get_by_role('timer')
        expect(timer).to_have_text('00:02', timeout=6000)
        expect(timer).to_have_text('00:00')
        expect(page.get_by_text('Not called yet.',exact=False)).to_be_visible()
        visit.update(status='awaiting_assignment',visit_step='care_pending')
        snapshot['care_target']='p202'
        expect(timer).to_have_count(0,timeout=8500)
        expect(page.get_by_text('P202',exact=False).first).to_be_visible()
        visit.update(status='waiting',visit_step='returned')
        del snapshot['care_target']
        expect(timer).to_be_visible(timeout=8500)
        assert not errors, errors
        print('PASS',width,flush=True)
        page.close()
    browser.close()
