# CLEANUP V98 — QUÉT TOÀN PROJECT + DỌN RÁC (SWARM RULE CŨ)

## 1. Đội hình (old swarm rule, file-separated)
- `clean-backend` (deer): untracked `backend/tests/**`, `backend/tests_pg/**`, `backend/requirements-ci.*`.
- `clean-frontend` (duck): untracked `frontend/**` ngoài `.next`/`node_modules`.
- `clean-root-docs` (frog): untracked root/docs/config ngoài frontend/backend.
- Coordinator: kiểm tra reference tracked, restore file CI cần, archive test unique, commit/push, giữ nguyên
  delivery build `1a4sUnL0tV3UWZTgdJ6iO`. Không sửa tracked app code; backend frozen; không server/build.

## 2. Trước cleanup
- `git status --short` = **975 dòng**; `git status --porcelain -uall` = **1.162 untracked file**, ~**29,43 MB**.
- Chính: `backend/tests` 955 file/26,2 MB (928 loop snapshots 926 `*_loopN.py` + 2 `*_perfN.py`),
  `frontend/.e2e-run` 140 entry/257 file thực tế 2,35 MB, docs untracked 41 file, root junk.

## 3. Đã dọn / archive
### Xoá vĩnh viễn (junk rõ, untracked, đã verify `git ls-files --error-unmatch` fail)
- Backend: **928 file / 26.008.493 B** loop snapshots (`security` 356, `demo_export` 245, `database` 116,
  `legacy` 76, `boot` 63, `sse_live` 39, `rooms` 31, `rooms_perf` 2).
- Frontend: **259 file / 2.671.824 B** (`frontend/.e2e-run/` 257 file 2.671.670 B, `frontend/nul` 72 B,
  `frontend/perf_audit2.out` 82 B; không tracked source nào tham chiếu, chỉ `.vercelignore` pattern).
- Root: **4 file / 113 B** + 2 dir rỗng: thư mục literal `$JCODE_SCRATCH_DIR/`, `pid.txt`, `scr_path.txt`,
  `r2_cprobe_async3.out`.
### Archive ngoài repo (`/home/vuduytien/.jcode/scratch/cleanup_archive_v98/`)
- **48 file / 782.161 B** từ root/docs: 41 docs (docs/handoff, docs/ci-cd, docs/research-swarm, docs/quality,
  specs), `_clinic2d_safe/` 5 file, `_header_filters_handoff/` 2 file; kèm `archived_files.tsv` sha256.
- **27 test backend unique** (hardening/race/realistic; không phải loop snapshot) → `backend_tests_kept/`,
  giữ nguyên cấu trúc; `manifest` ở `$JCODE_SCRATCH_DIR/clean-backend/`.
- Restore 2 README được tracked code/CI nhắc tới: `docs/ci-cd/README.md` (9 workflow comments +
  `.gitleaks.toml`), `docs/research-swarm/README.md` (`backend/rooms_api.py:51`).

## 4. File CI-required đã commit (commit `13e7d0f`, 16 file)
- `backend/requirements-ci.in`, `backend/requirements-ci.txt` (CI workflows dùng `--require-hashes`,
  tracked workflow đã tham chiếu nhưng file chưa từng được commit).
- `backend/tests_pg/` 9 file (CI job `python-postgres` chạy `pytest tests_pg`, trước đó thiếu khỏi git).
- `.bandit.yaml`, `.cargo/audit.toml`, `docs/ci-cd/README.md`, `docs/research-swarm/README.md`.
- `.gitignore`: thêm `.e2e-run/`, `frontend/nul`, `frontend/perf_audit*.out` để không tái rác.
- Kiểm tra: `git status --short` sau commit = **0** (sạch hoàn toàn, kể cả untracked);
  tracked diff app code = không có; delivery `.next/BUILD_ID` vẫn `1a4sUnL0tV3UWZTgdJ6iO`;
  `v132_build_audit.cjs` **46/46**; server 3000/8010 vẫn dừng.

## 5. Kết quả
- Untracked giảm **1.162 → 0**; xoá **~28,7 MB** junk; archive **~0,78 MB** docs/backup + 27 test unique ngoài repo.
- Không còn rác untracked; file tracked app không đổi; delivery build v97 còn nguyên.
- Lưu ý: archive nằm ngoài repo tại `/home/vuduytien/.jcode/scratch/cleanup_archive_v98/`; reports lane ở
  `$JCODE_SCRATCH_DIR/{clean-backend,clean-frontend,clean-root-docs}/`.
