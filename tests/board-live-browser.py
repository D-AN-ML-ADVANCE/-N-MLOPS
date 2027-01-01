"""Run with a static clinic build and a local BASE_URL. Never sends real visits."""
import sys
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

base = sys.argv[1].rstrip('/')
assert urlsplit(base).hostname in ('localhost', '127.0.0.1')


def rows(phase, token=None):
    return [dict(code='general', room='Room 204', waiting=2, room_calls=[], activity=[
        dict(room='P101', phase=phase, token=token, waiting=2),
        dict(room=None, phase='waiting', token=None, waiting=3),
    ])]


def route(r):
    if r.request.url.startswith(base + '/') and not r.request.url.startswith(base + '/api/'):
        return r.continue_()
    data = rows('called', 92) if urlsplit(r.request.url).path.endswith('/opds') else []
    r.fulfill(json=data, headers={'Access-Control-Allow-Origin': '*'})


with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader',
                                      '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    page = browser.new_page()
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.route('**/*', route)
    page.add_init_script('''
        localStorage.setItem('ql.map.weather.city', 'off');
        window.painted = [];
        const draw = CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText = function(text, ...args) {
            if ([1024,1920].includes(this.canvas.width)) painted.push([this.canvas.width,String(text)]);
            return draw.call(this,text,...args);
        };
        window.EventSource = class extends EventTarget {
            constructor(url) {
                super();
                if (url.endsWith('/opds/stream')) window.feed = this;
                this.timer = setInterval(() => this.dispatchEvent(new Event('pulse')),1000);
            }
            close() { clearInterval(this.timer); }
        };
    ''')
    page.goto(base + '/clinic-2d?room=p101', wait_until='domcontentloaded')
    page.wait_for_function('window.feed && !!feed.onmessage')
    ticker = page.locator('[data-ticker]')

    def send(data):
        page.evaluate('rows => { painted.length=0; feed.onmessage({data:JSON.stringify(rows)}) }', data)

    for phase, token, text in [('waiting', None, 'Waiting: 2'), ('called', 91, 'Calling #91'),
                               ('consulting', 91, 'In consultation #91')]:
        send(rows(phase, token))
        expect(ticker).to_contain_text(text, timeout=15000)
        expect(ticker).to_contain_text('Awaiting room: 3')
        page.wait_for_function('''label => [1024,1920].every(width =>
            painted.some(([w,text]) => w === width && text.includes(label)))''',
            arg=text.split(':')[0].split(' #')[0], timeout=15000)
        print('PASS ticker + hall + room texture', phase, flush=True)
    snapshot = []
    for i, service in enumerate(('general', 'cardiology', 'neurology', 'gastro', 'orthopedics', 'dental')):
        row = rows('consulting', 801 + i)[0]
        row['code'] = service
        row['activity'][0]['room'] = f'P10{i+1}'
        row['activity'][1]['waiting'] = 31 + i
        snapshot.append(row)
    send(snapshot)
    page.wait_for_function('''() => Array.from({length:6}, (_, i) => i).every(i =>
        [1024,1920].every(width => painted.some(([w,text]) => w === width && text.includes('#'+(801+i)))) &&
        painted.filter(([w,text]) => w === 1920 && text === String(31+i)).length >= 3)''', timeout=15000)
    print('PASS six departments, concurrent consultations and pending counts in three pavilions')
    send([])
    expect(ticker).not_to_contain_text('#91')
    page.evaluate('feed.onerror()')
    expect(ticker).to_contain_text('Calling #92', timeout=12000)
    page.context.set_offline(True)
    expect(ticker).not_to_contain_text('#92')
    assert not errors, errors
    print('PASS completion, fallback and offline clearing without reload')
    browser.close()
