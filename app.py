from flask import Flask, request, jsonify, render_template
import sqlite3, os, csv, io
from datetime import datetime, date, timedelta

import sys

app = Flask(__name__)

# Disable cache for static files
@app.after_request
def add_cache_headers(response):
    if 'static' in request.path or response.content_type == 'text/css' or response.content_type == 'application/javascript':
        response.cache_control.max_age = 0
        response.cache_control.no_cache = True
        response.cache_control.no_store = True
        response.cache_control.must_revalidate = True
    return response

# Handle cloud vs local deployment
IS_CLOUD = any(
    key in os.environ
    for key in (
        'RENDER',
        'HEROKU',
        'RAILWAY',
        'SPACE_ID',
        'KOYEB_APP_NAME',
        'KOYEB_PUBLIC_DOMAIN',
    )
)

# Database setup - use cloud-friendly path if deployed
if IS_CLOUD:
    DB = '/tmp/interntrack.db'
else:
    def get_base_dir():
        if getattr(sys, 'frozen', False):
            return os.path.dirname(sys.executable)
        return os.path.dirname(os.path.abspath(__file__))
    
    BASE_DIR = get_base_dir()
    DB = os.path.join(BASE_DIR, 'interntrack.db')

# Fix template/static paths when running as EXE
if getattr(sys, 'frozen', False):
    app.template_folder = os.path.join(sys._MEIPASS, 'templates')
    app.static_folder   = os.path.join(sys._MEIPASS, 'static')

# ─────────────────────────────────────────
#  DATABASE SETUP
# ─────────────────────────────────────────
def get_db():
    conn = sqlite3.connect(DB)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    with get_db() as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS interns (
            id          TEXT PRIMARY KEY,
            name        TEXT NOT NULL,
            department  TEXT NOT NULL,
            school      TEXT,
            required_hours INTEGER DEFAULT 240,
            start_date  TEXT,
            created_at  TEXT
        );

        CREATE TABLE IF NOT EXISTS attendance (
            log_id      INTEGER PRIMARY KEY AUTOINCREMENT,
            intern_id   TEXT NOT NULL,
            action      TEXT NOT NULL,
            scanned_at  TEXT NOT NULL,
            date        TEXT NOT NULL,
            notes       TEXT,
            FOREIGN KEY(intern_id) REFERENCES interns(id)
        );

        CREATE INDEX IF NOT EXISTS idx_att_intern ON attendance(intern_id);
        CREATE INDEX IF NOT EXISTS idx_att_date   ON attendance(date);
        """)

init_db()

# ─────────────────────────────────────────
#  HELPERS
# ─────────────────────────────────────────
def compute_hours(logs):
    """Given sorted list of log dicts for one intern+day, return float hours."""
    total, in_ts = 0.0, None
    for l in logs:
        ts = datetime.fromisoformat(l['scanned_at'])
        if l['action'] == 'IN':
            in_ts = ts
        elif l['action'] == 'OUT' and in_ts:
            total += (ts - in_ts).total_seconds() / 3600
            in_ts = None
    if in_ts:  # still clocked in — count up to now
        total += (datetime.now() - in_ts).total_seconds() / 3600
    return round(total, 2)

def get_intern_stats(intern_id, db):
    logs = db.execute(
        "SELECT * FROM attendance WHERE intern_id=? ORDER BY scanned_at",
        (intern_id,)
    ).fetchall()
    logs = [dict(l) for l in logs]

    total_hours = 0.0
    days = {}
    for l in logs:
        days.setdefault(l['date'], []).append(l)
    for day_logs in days.values():
        total_hours += compute_hours(day_logs)

    return round(total_hours, 2)

# ─────────────────────────────────────────
#  FRONTEND
# ─────────────────────────────────────────
@app.route('/')
def index():
    return render_template('index.html')

# ─────────────────────────────────────────
#  INTERNS API
# ─────────────────────────────────────────
@app.route('/api/interns', methods=['GET'])
def list_interns():
    db = get_db()
    rows = db.execute("SELECT * FROM interns ORDER BY name").fetchall()
    result = []
    for r in rows:
        intern = dict(r)
        intern['total_hours'] = get_intern_stats(r['id'], db)
        result.append(intern)
    return jsonify(result)

@app.route('/api/interns', methods=['POST'])
def add_intern():
    data = request.json
    required = ['id', 'name', 'department']
    if not all(data.get(f) for f in required):
        return jsonify({'error': 'id, name, and department are required'}), 400
    try:
        with get_db() as db:
            db.execute(
                "INSERT INTO interns(id,name,department,school,required_hours,start_date,created_at) VALUES(?,?,?,?,?,?,datetime('now','localtime'))",
                (data['id'].strip(), data['name'].strip(), data['department'],
                 data.get('school',''), data.get('required_hours', 240), data.get('start_date',''))
            )
        return jsonify({'ok': True, 'id': data['id']}), 201
    except sqlite3.IntegrityError:
        return jsonify({'error': 'Barcode ID already exists'}), 409

@app.route('/api/interns/<intern_id>', methods=['PUT'])
def update_intern(intern_id):
    data = request.json
    with get_db() as db:
        db.execute(
            "UPDATE interns SET name=?,department=?,school=?,required_hours=?,start_date=? WHERE id=?",
            (data['name'], data['department'], data.get('school',''),
             data.get('required_hours',240), data.get('start_date',''), intern_id)
        )
    return jsonify({'ok': True})

@app.route('/api/interns/<intern_id>', methods=['DELETE'])
def delete_intern(intern_id):
    with get_db() as db:
        db.execute("DELETE FROM attendance WHERE intern_id=?", (intern_id,))
        db.execute("DELETE FROM interns WHERE id=?", (intern_id,))
    return jsonify({'ok': True})

# ─────────────────────────────────────────
#  SCAN / ATTENDANCE API
# ─────────────────────────────────────────
@app.route('/api/scan', methods=['POST'])
def scan():
    barcode = (request.json.get('barcode') or '').strip()
    if not barcode:
        return jsonify({'error': 'No barcode provided'}), 400

    db = get_db()
    intern = db.execute("SELECT * FROM interns WHERE id=?", (barcode,)).fetchone()
    if not intern:
        return jsonify({'error': 'not_found', 'barcode': barcode}), 404

    today = date.today().isoformat()
    last_log = db.execute(
        "SELECT * FROM attendance WHERE intern_id=? AND date=? ORDER BY scanned_at DESC LIMIT 1",
        (barcode, today)
    ).fetchone()

    action = 'IN' if (not last_log or last_log['action'] == 'OUT') else 'OUT'
    now = datetime.now()

    with get_db() as db2:
        db2.execute(
            "INSERT INTO attendance(intern_id,action,scanned_at,date) VALUES(?,?,?,?)",
            (barcode, action, now.isoformat(timespec='seconds'), today)
        )

    # compute hours today after scan
    all_today = db.execute(
        "SELECT * FROM attendance WHERE intern_id=? AND date=? ORDER BY scanned_at",
        (barcode, today)
    ).fetchall()
    # re-fetch with new entry
    db3 = get_db()
    all_today = db3.execute(
        "SELECT * FROM attendance WHERE intern_id=? AND date=? ORDER BY scanned_at",
        (barcode, today)
    ).fetchall()
    hours_today = compute_hours([dict(l) for l in all_today])
    total_hours = get_intern_stats(barcode, db3)

    return jsonify({
        'ok': True,
        'action': action,
        'intern': dict(intern),
        'time': now.strftime('%I:%M %p'),
        'hours_today': hours_today,
        'total_hours': total_hours,
    })

@app.route('/api/attendance', methods=['GET'])
def get_attendance():
    filter_date = request.args.get('date', '')
    filter_intern = request.args.get('intern_id', '')
    db = get_db()
    query = """
        SELECT a.*, i.name, i.department
        FROM attendance a JOIN interns i ON a.intern_id = i.id
        WHERE 1=1
    """
    params = []
    if filter_date:
        query += " AND a.date = ?"
        params.append(filter_date)
    if filter_intern:
        query += " AND a.intern_id = ?"
        params.append(filter_intern)
    query += " ORDER BY a.scanned_at DESC LIMIT 500"
    rows = [dict(r) for r in db.execute(query, params).fetchall()]
    return jsonify(rows)

@app.route('/api/attendance/<int:log_id>', methods=['DELETE'])
def delete_log(log_id):
    with get_db() as db:
        db.execute("DELETE FROM attendance WHERE log_id=?", (log_id,))
    return jsonify({'ok': True})

# ─────────────────────────────────────────
#  DASHBOARD STATS API
# ─────────────────────────────────────────
@app.route('/api/dashboard', methods=['GET'])
def dashboard():
    today = date.today().isoformat()
    db = get_db()

    total = db.execute("SELECT COUNT(*) FROM interns").fetchone()[0]

    # who scanned IN today
    present_ids = set(r['intern_id'] for r in db.execute(
        "SELECT DISTINCT intern_id FROM attendance WHERE date=? AND action='IN'", (today,)
    ).fetchall())

    # who last action today is OUT
    timed_out = set()
    for pid in present_ids:
        last = db.execute(
            "SELECT action FROM attendance WHERE intern_id=? AND date=? ORDER BY scanned_at DESC LIMIT 1",
            (pid, today)
        ).fetchone()
        if last and last['action'] == 'OUT':
            timed_out.add(pid)

    present_now = len(present_ids - timed_out)
    absent = total - len(present_ids)

    # recent scans today
    recent = [dict(r) for r in db.execute("""
        SELECT a.*, i.name, i.department
        FROM attendance a JOIN interns i ON a.intern_id=i.id
        WHERE a.date=? ORDER BY a.scanned_at DESC LIMIT 20
    """, (today,)).fetchall()]

    return jsonify({
        'total': total,
        'present_now': present_now,
        'timed_out': len(timed_out),
        'absent': absent,
        'recent': recent,
        'today': today,
    })

# ─────────────────────────────────────────
#  EXPORT CSV
# ─────────────────────────────────────────
@app.route('/api/export/csv', methods=['GET'])
def export_csv():
    from flask import Response
    db = get_db()
    rows = db.execute("""
        SELECT a.date, a.scanned_at, i.name, a.intern_id, i.department, a.action
        FROM attendance a JOIN interns i ON a.intern_id=i.id
        ORDER BY a.scanned_at DESC
    """).fetchall()

    output = io.StringIO()
    w = csv.writer(output)
    w.writerow(['Date','Time','Name','Barcode ID','Department','Action'])
    for r in rows:
        dt = datetime.fromisoformat(r['scanned_at'])
        w.writerow([r['date'], dt.strftime('%I:%M %p'), r['name'], r['intern_id'], r['department'], r['action']])

    return Response(
        output.getvalue(),
        mimetype='text/csv',
        headers={'Content-Disposition': f'attachment; filename=attendance_{date.today().isoformat()}.csv'}
    )

# ─────────────────────────────────────────
#  SEED SAMPLE DATA
# ─────────────────────────────────────────
@app.route('/api/seed', methods=['POST'])
def seed():
    samples = [
        ('2024-001','Maria Santos','IT','UP Diliman',240,'2024-06-01'),
        ('2024-002','Juan dela Cruz','HR','Ateneo de Manila',300,'2024-06-01'),
        ('2024-003','Anna Reyes','Finance','De La Salle University',240,'2024-06-15'),
        ('2024-004','Carlo Mendoza','Marketing','UST',240,'2024-06-15'),
        ('2024-005','Sofia Lim','IT','FEU',480,'2024-07-01'),
    ]
    now_str = datetime.now().isoformat(timespec='seconds')
    with get_db() as db:
        for s in samples:
            try:
                db.execute("INSERT INTO interns(id,name,department,school,required_hours,start_date,created_at) VALUES(?,?,?,?,?,?,?)", (*s, now_str))
            except sqlite3.IntegrityError:
                pass
    return jsonify({'ok': True})

if __name__ == '__main__' and not IS_CLOUD:
    import threading, webbrowser, time, socket
    
    # Get local IP address
    def get_local_ip():
        try:
            s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            s.connect(("8.8.8.8", 80))
            ip = s.getsockname()[0]
            s.close()
            return ip
        except:
            return "127.0.0.1"
    
    LOCAL_IP = get_local_ip()

    # Find a free port
    def find_free_port():
        with socket.socket() as s:
            s.bind(("", 0))
            return s.getsockname()[1]

    PORT = 5000
    # Try 5000 first, fall back to a free port
    try:
        with socket.socket() as s:
            s.bind(("", PORT))
    except OSError:
        PORT = find_free_port()

    def run_flask():
        app.run(debug=False, host="0.0.0.0", port=PORT, use_reloader=False)

    t = threading.Thread(target=run_flask, daemon=True)
    t.start()

    # Wait for Flask to be ready
    for _ in range(20):
        try:
            with socket.create_connection(("0.0.0.0", PORT), timeout=0.5):
                break
        except OSError:
            time.sleep(0.3)

    print(f"\n{'='*60}")
    print(f"  InternTrack is running!")
    print(f"  Local Access:  http://localhost:{PORT}")
    print(f"  Network Access: http://{LOCAL_IP}:{PORT}")
    print(f"  Share this link with others on your network!")
    print(f"{'='*60}\n")
    
    webbrowser.open(f"http://localhost:{PORT}")

    # Keep the process alive (required for EXE)
    try:
        while True:
            time.sleep(1)
    except (KeyboardInterrupt, SystemExit):
        pass

else:
    # Cloud deployment (Heroku, Render, Railway, Hugging Face, etc.)
    if IS_CLOUD:
        port = int(os.environ.get('PORT', 5000))
        app.run(debug=False, host='0.0.0.0', port=port)
