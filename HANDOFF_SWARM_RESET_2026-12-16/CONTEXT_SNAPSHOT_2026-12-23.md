# CONTEXT SNAPSHOT — 2026-12-23 (HOT STATE, sau vòng 101) — nén tối đa

## 1. Vị trí & git
- Repo `/mnt/d/Hospital-Management-main/Hospital-Management-main`; nhánh duy nhất **`tien-feature`**; **KHÔNG đụng `main`**;
  backend FROZEN. Code HEAD **`194c31c`** (v101), docs HEAD **`1f97143`** (= origin, cây sạch, untracked 0).
- Trước đó: `66b1740` (v100), `a970a6a` (v99), `13e7d0f` (v98), `6058caa` (v97), `007f354` (v96).

## 2. Build & audit
- Delivery `.next` = **`I7CxBBvV2G3U08XIH2I3d`** (KHÔNG env, dựng từ `194c31c`); `v132_build_audit.cjs` pin đúng ID.
  Audits delivery: `v130` **83/83**, `v131` **42/42**, `v132` **46/46**. Server 3000/8010 **đã dừng**.
- Test/verify build gần nhất: `KlqIlE3NskHxZn-qCMsoe` (v101). Build trước: `LgEh5KCCp3lHa-SdkbuWi` (before v101).
- i18n `lib/i18n.tsx` sha16 `6ac75579`, EN=HI=843, 0 key mới; `Clinic2DClient.tsx` `fcb2b90650156fb7` (v101).

## 3. Kết quả xanh trên verify build v101
- Gates: v101 2d takeover **11/11** (+control sensitive), v100 ux **15/15**, v99 2d 55/55 / 3d 15/15 / ux 18/18,
  v97 29/29 / 16/16 / 18/18, v96 2d 67/67 / 3d 18/18 / ux 23/23, v95 44/44, v90 9/9, v91 31/31, v92 6/6+10/10,
  v93 6/6+4/4, verify3d 20/20, layout 41/41, text2d 8/8, polish 9/9, audit 42/42, r2features 34/34. tsc 0, eslint 0.
- v101 fix: journey prev/next grid `grid-cols-1 min-w-0` + `w-full min-w-0` (max right 331→274 ≤ aside 304 @320 EN/HI);
  4 `<dt>` bọc `span.min-w-0.break-words` (EN 320 sw/cw 111/98→98/98).

## 4. Workflow mỗi vòng (bắt buộc, coordinator ONLY)
1. Test build: `cd frontend && NEXT_PUBLIC_API_URL=http://127.0.0.1:8010 NODE_OPTIONS=--max-old-space-size=1536 ./node_modules/.bin/next build`.
2. Backend 8010: `APP_ENV=development DATABASE_URL=sqlite:////home/vuduytien/.jcode/scratch/usertest/queueless_deep.db AUTH_SECRET=dev-secret-for-user-testing-1234567890 OTP_DEBUG=true FRONTEND_ORIGINS=http://127.0.0.1:3000,http://localhost:3000 venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8010`.
3. Web 3000: `./node_modules/.bin/next start -p 3000` (chờ 35–50s). Dừng: `$USERTEST/venv/bin/python stopnext.py` / `stopback.py`.
4. Gate trước/sau + control âm cho fix mới; chạy regression cũ; `./node_modules/.bin/tsc --noEmit` + eslint = 0.
5. Delivery: `env -u NEXT_PUBLIC_API_URL NODE_OPTIONS=--max-old-space-size=1536 ./node_modules/.bin/next build`; grep `127.0.0.1:8010` trong `.next/static .next/server` = rỗng.
6. Pin BUILD_ID vào `~/.jcode/scratch/uifound111/v132_build_audit.cjs`; chạy `node v130_metadata.cjs`, `v131_robots.cjs`, `v132_build_audit.cjs`.
7. Commit code + docs, `git push origin tien-feature`, dừng server, `.next/BUILD_ID` = delivery.
- Lane rule: `scene2d` chỉ `Clinic2DClient.tsx`; `scene3d` chỉ `clinic3d/**`; `ux3d` chỉ `Clinic3DClient.tsx`;
  lane KHÔNG build/dev/commit/push/kill; hết ~15–20 phút không diff → coordinator takeover.

## 5. Việc còn mở (advisory, chưa fix)
- 320×568 map 2D dưới fold (header ~316px + journey card ~190px): cần variant journey compact mobile.
- Heading order H1 → H2(detail) → H3(room list) sibling-level; `journeyPlaceholder` 12px contrast 4.65 (sát ngưỡng) HI 320.
- SVG overview text 2–3px @320 (thiết kế); 2D search perf 19.92ms sát ngưỡng 20ms.
- 3D: `bench_stone` góc west tối khi spawn; bóng chân 2 xe cuối chập nhẹ; shadow map tĩnh cần `needsUpdate` nếu thêm mesh castShadow động.
- i18n ngoài ownership: `hi` đôi khi fallback `en` ngay sau load (stored vẫn đúng).

## 6. Đọc thêm (chỉ khi cần)
`CONTEXT_HANDOFF_2026-12-23_V101.md` (bản compact đầy đủ), `RESUME.md`, `HANDOFF_CONTEXT_COMPRESS.md` §69,
`SWARM_ROUND15_VONG101_2D_JOURNEY_DT.md`, `CONTEXT_DIGEST_2026-12-19.md` §7 (lịch sử v40–v101).
