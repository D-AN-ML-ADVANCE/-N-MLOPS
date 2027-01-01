"""Only mapped outpatient rooms may accept new work at the QueueLess site."""
import os

from sqlalchemy import text

from models.room_twin import Room, RoomService, RoomState

# Kept in lockstep with clinicDepartment and CLINIC_ROOMS by the catalog test.
OPD = {
    'P101': ('general', 'Nội tổng quát', 'General Internal Medicine'),
    'P102': ('cardiology', 'Tim mạch', 'Cardiology'),
    'P104': ('neurology', 'Thần kinh & Đột quỵ', 'Neurology & Stroke'),
    'P105': ('gastro', 'Tiêu hóa', 'Gastroenterology'),
    'P306': ('orthopedics', 'Chấn thương chỉnh hình', 'Orthopedics & Trauma'),
    'P403': ('dental', 'Răng Hàm Mặt', 'Dental & Maxillofacial'),
}


CLONES = {
    'B01': 'P101', 'B02': 'P101', 'B03': 'P101',
    'B04': 'P102', 'B05': 'P102', 'B06': 'P102',
    'B13': 'P104', 'B14': 'P104', 'B15': 'P104',
    'B16': 'P105', 'B21': 'P105', 'B22': 'P105',
    'B23': 'P306', 'B24': 'P306', 'B29': 'P306',
    'B30': 'P403', 'B31': 'P403', 'B32': 'P403',
}
OPD.update({code: OPD[source] for code, source in CLONES.items()})


def enabled():
    return os.getenv('APP_ENV', '').strip().lower() == 'production' or os.getenv('QL_MAP_ROOMS') == 'true'


def matches(room, service):
    if not enabled():
        return True
    entry = OPD.get(room.code)
    return bool(entry and entry[0] == room.department_code == service)


def provision(db):
    """Add missing rooms only. Never repurpose existing IDs, shifts or visits."""
    if db.get_bind().dialect.name == 'postgresql':
        db.execute(text('SELECT pg_advisory_xact_lock(71024038)'))
    existing = {code.upper() for code, in db.query(Room.code)}
    for code, (service, vi, en) in OPD.items():
        if code not in existing:
            db.add(Room(code=code, name=vi, name_vi=vi, name_en=en, zone='main', category='kham',
                        department_code=service, state=RoomState(version=0),
                        services=[RoomService(service_code=service, avg_minutes=6)]))
