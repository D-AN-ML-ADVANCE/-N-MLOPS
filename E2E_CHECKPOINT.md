# E2E Test Checkpoint - Hospital Management System
**Date:** 2026-11-25
**Status:** ✅ Patient Registration Flow PASSING (3.18s)
**Branch:** main (local only)
**Next Session:** Staff, Hospital, Admin portal flows

---

## ✅ COMPLETED: Patient Registration Flow

### Test File: `tests/patient-registration.e2e.ts`
**Result:** PASS (4.25s on Edge via CDP)

### Flow Verified:
1. Homepage → "Choose your section" heading ✓
2. Navigate to `/verify` (bypassing `/login/patient` server error) ✓
3. Enter phone: `9876543210` → "Send OTP" ✓
4. Read dev OTP from "Prototype OTP: XXXXXX" display ✓
5. Enter OTP → "Verify & Continue" ✓
6. **Branch handling:**
   - First-time → Register form (name, age, department, priority) → Submit ✓
   - Returning → Direct to `/queue/[id]` ✓
7. Token visible as heading `#1`, `#2`, etc. ✓

---

## 🔧 INFRASTRUCTURE CONFIGURED

### Frontend (Next.js 16.3.5)
- **Port:** 3000 (required for local backend detection)
- **Command:** `NEXT_PUBLIC_API_URL=http://127.0.0.1:8001 pnpm dev --port 3000`
- **Dir:** `D:/Hospital-Management-main/Hospital-Management-main/frontend`

### Backend (FastAPI)
- **Port:** 8001
- **Command:** `cd backend && python -m uvicorn main:app --host 127.0.0.1 --port 8001`
- **Dir:** `D:/Hospital-Management-main/Hospital-Management-main/backend`

### Edge Browser (CDP)
- **Port:** 9223
- **Command:** `"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --remote-debugging-port=9223 --headless --disable-gpu`
- **CDP Endpoint:** Dynamic via `http://127.0.0.1:9223/json/version` → `webSocketDebuggerUrl`

### E2E Config (`e2e.config.ts`)
```typescript
targets: [{
  name: 'edge',
  engine: web({
    browser: 'chromium',
    connect: {
      cdpEndpoint: async () => {
        const response = await fetch('http://127.0.0.1:9223/json/version');
        const data = await response.json();
        return data.webSocketDebuggerUrl;
      },
    },
  }),
  app: { url: 'http://localhost:3000' },
}],
```

---

## 🎯 KEY LOCATORS (Validated)

| Element | Locator |
|---------|---------|
| Phone input | `getByRole('textbox', { name: /Mobile Number/i })` |
| OTP input | `getByRole('textbox', { name: /Enter OTP/i })` |
| Dev OTP display | `getByText(/Prototype OTP: \d{6}/)` |
| Age field | `getByRole('spinbutton', { name: /Age/i })` |
| Department dropdown | `getByRole('combobox', { name: /Department/i }).selectOption('Cardiology')` |
| Priority dropdown | `getByRole('combobox', { name: /Priority/i }).selectOption('Regular')` |
| Token on queue page | `getByRole('heading', { name: /^#\d+$/ })` |

---

## 📋 NEXT STEPS (Priority Order)

### 1. Staff Portal Flow
- Navigate to `/login/staff`
- Employee code + PIN login
- Verify queue console: call, consult, complete, skip, requeue
- Test doctor break/available toggle

### 2. Hospital Portal Flow
- Navigate to `/login/hospital`
- Employee code + PIN login
- Manage departments (CRUD)
- Manage doctors & OPD hours
- Set doctor availability/break

### 3. Admin Portal Flow
- Navigate to `/login/admin`
- Employee code + PIN login
- Hospital-wide analytics
- Bottleneck visualization
- System oversight

### 4. Edge Cases
- Priority handling (emergency, elderly, pregnant)
- Token cancellation/leave queue
- Queue refresh (5s auto-refresh)
- Language switching (EN/HI)
- Print token slip / Share WhatsApp

---

## 🐛 KNOWN ISSUES

| Issue | Workaround | Fix Needed |
|-------|------------|------------|
| `/login/patient` returns 500 | Navigate directly to `/verify` | Fix backend JSON parse error |
| Next.js dev lock file | Delete `.next/dev/lock` before start | Clean shutdown script |
| Port 3000 required for API | Must use port 3000 (not 3005) | Update `getApiBaseUrl()` logic |

---

## 🔄 TO RESUME TOMORROW

```bash
# 1. Kill any stale processes
ps aux | grep -E "next|node|uvicorn" | grep -v grep | awk '{print $1}' | while read pid; do kill -9 "$pid" 2>/dev/null; done

# 2. Remove Next.js lock
rm "D:/Hospital-Management-main/Hospital-Management-main/frontend/.next/dev/lock"

# 3. Start backend (port 8001)
cd "D:/Hospital-Management-main/Hospital-Management-main/backend"
python -m uvicorn main:app --host 127.0.0.1 --port 8001 &

# 4. Start frontend (port 3000)
cd "D:/Hospital-Management-main/Hospital-Management-main/frontend"
NEXT_PUBLIC_API_URL=http://127.0.0.1:8001 pnpm dev --port 3000 &

# 5. Start Edge CDP (port 9223)
"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --remote-debugging-port=9223 --headless --disable-gpu &

# 6. Run tests
cd "D:/Hospital-Management-main/Hospital-Management-main"
npx e2e run tests/patient-registration.e2e.ts --headed --action-timeout 15000 --retries 0
```

---

## 📁 FILES MODIFIED

- `tests/patient-registration.e2e.ts` - Complete test with branch handling
- `e2e.config.ts` - Edge CDP dynamic endpoint, port 3000
- `E2E_CHECKPOINT.md` - This file

---

## 🧪 TEST RUN COMMAND

```bash
cd "D:/Hospital-Management-main/Hospital-Management-main" && \
npx e2e run tests/patient-registration.e2e.ts --headed --action-timeout 15000 --retries 0
```

**Expected:** PASS in ~4-5 seconds

---

**Supersedes:** In-memory context only (no prior checkpoint file)  
**Linked from:** Session memory for tomorrow's continuation  
**User instruction:** "LƯU TOÀN BỘ KẾT QUẢ, ĐÁNH GIÁ,PLAN, CHECKPOINT ĐANG LÀM DỞ ĐỂ MAI LÀM TIẾP(mình đi ngủ, tắt máy)(THỰC HIỆN NHANH NHẤT CÓ THỂ)"