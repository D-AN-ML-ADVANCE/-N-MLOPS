# PUBLIC lane — vòng68: SkipLink client component (bỏ literal EN)

Owner: ui-public. Written 2026-12-17T12:39Z. Không sửa `lib/i18n.tsx` (parity 310).

## 1. Sửa

- Thêm `components/SkipLink.tsx` ("use client", `useI18n`, `t("a11y.skipToContent")`,
  `href="#main"`, đúng class pattern Home, prop `className?`).
- 4 trang import và dùng `<SkipLink />` thay cho anchor inline/literal.
- `privacy/page.tsx` (server component) giờ dùng client component → nhãn HI/EN đúng locale;
  literal "Skip to main content" đã xoá khỏi cả 4 file.
- Không đổi key, parity 310.

## 2. Chứng minh i18n (`skip68.cjs`)

```
PASS i18n.keyEnExists :: Skip to main content
PASS i18n.keyHiExists :: मुख्य सामग्री पर जाएं
PASS i18n.valuesDiffer :: Skip to main content != मुख्य सामग्री पर जाएं
PASS component.useClient / usesI18n / hrefMain / translatedLabel / hiddenUntilFocus / focusRing
SUMMARY pages=4 skipFirst=4 fails=0
```

Mỗi trang: 1 main id="main", SkipLink là focusable đầu, import đúng, không còn literal EN,
target tồn tại, control xoá id → fail.

## 3. Gate

loop68_replica **52/52**; audit55 15/15; audit56 16/16; audit57_post 5/5; audit58 36/36 (310);
a11y61 **21/21**; contrast `TEXT_BELOW=0` (221); focus `TRUE_MISSING=0`, MIN 3.35;
size65 `VIOLATION_24=0`; external 0/0/0; skip68 4/4.
`tsc --noEmit` toàn project **EXIT 0** (36 s); eslint 5 file **EXIT 0** (63 s).
Parity 620 = 310×2. `.next/lock` absent đầu + cuối. Không build/browser.

## 4. Hash

```
1f30d0645e64b51737d8728afe0070c6eceeb3d67194153ddf7f862b4f70d5dd  app/opds/page.tsx
6ab33ab96b0b4b7a7f205eba9a785cc5bf7faf33670dca8895194cdccbc330aa  app/verify/page.tsx
75339d7ae1b6fff05055241f28d2615f2e259d64b9c30b38f5afa32699a3249e  app/check-token/page.tsx
9f536977be89bd31ce6a9ba595ba68ad00d31bbe25a35c1b650ff1318aa43e54  app/privacy/page.tsx
f3dc44cbbcdbedc5737b6bafcfe68782eddc3f0daa3bd50bca5444e84dd4a42f  components/SkipLink.tsx
```

Hash 12:32:43Z = 12:37:58Z. Nav opds không aria-label: DEFERRED-KNOWN theo quyết định coordinator.
