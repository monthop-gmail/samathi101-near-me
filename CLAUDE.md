# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

PWA ภาษาไทยสำหรับค้นหาสาขาสถาบันพลังจิตตานุภาพที่ใกล้ผู้ใช้ที่สุด — vanilla HTML/CSS/JS ไม่มี build step
deploy อัตโนมัติขึ้น Cloudflare Pages ทุกครั้งที่ push เข้า `main`

## Commands

```bash
# รันเว็บในเครื่อง (ต้องผ่าน HTTP server ไม่ใช่เปิดไฟล์ตรงๆ เพราะมี fetch + service worker)
python3 -m http.server 8000

# เทส
npm install          # ครั้งแรกครั้งเดียว (devDependency มีแค่ jsdom)
npm test             # รันทุกชุด
node tests/app.test.js        # รันชุดเดียว
SW_PATH=/path/to/sw.js node tests/sw.test.js   # ทดสอบ sw.js เวอร์ชันอื่น (ใช้ยืนยัน regression)

# อัปเดตข้อมูลสาขา — ต้องรันตามลำดับนี้เสมอ ดูหัวข้อ Data pipeline
python3 scripts/fetch_and_process.py
python3 scripts/update_branches.py    # ต้องมี pandas + openpyxl
```

สคริปต์ที่ใช้ pandas ต้องรันใน venv: `python3 -m venv .venv && .venv/bin/pip install -r requirements.txt`

## Data pipeline

`branches.json` คือ output ที่ถูก generate ไม่ใช่ไฟล์ที่แก้ด้วยมือ ประกอบจาก 3 แหล่ง:

1. **API** (`api.samathi101.com/branch/all/front`) — public endpoint ไม่ต้องใช้ token แล้ว
   สคริปต์ยังรองรับ `SAMATHI_API_TOKEN` เผื่อ API กลับมาบังคับ auth (เป็น Firebase ID token อายุ 1 ชม. — วิธีเอามาอยู่ใน README)
2. **Excel ใน `data/`** — `group_id` และ `custom_region` (API ไม่มีสองฟิลด์นี้)
3. **`data/manual_coordinates.json`** — พิกัดที่ทีมงานค้นมาเติมให้สาขาที่ระบบหลักยังไม่มีข้อมูล

**`fetch_and_process.py` เขียนทับ `branches.json` ทั้งไฟล์ จึงล้างข้อมูลจากแหล่ง 2 และ 3 ทิ้ง**
`update_branches.py` เป็นตัวเติมกลับ — รันคำสั่งแรกแล้ว commit เลยจะทำให้ข้อมูลกลุ่มสาขาและพิกัดหายทั้งไฟล์

รายการใน `manual_coordinates.json` ที่มี `"override": true` (เพิ่ม 31 ธ.ค. 2569) ใช้กับสาขาที่ระบบหลักเปลี่ยนชื่อสถานที่แล้วแต่พิกัดยังเป็นของที่เดิม:
แทนพิกัดของระบบหลักเฉพาะตอนที่ค่ายังเท่ากับ `stale_latitude`/`stale_longitude` เมื่อระบบหลักแก้แล้วจะใช้ของระบบหลักเอง
พิกัดที่เก็บในไฟล์นี้ต้องมาจาก OpenStreetMap หรือจากสาขาเท่านั้น (ข้อมูลนี้เป็นสาธารณะและโปรเจกต์อื่นดึงไปใช้)

`scripts/geocode_missing.py` ค้นพิกัดจาก Nominatim ให้สาขาที่ยังไม่มี — **ผลลัพธ์ต้องคัดกรองด้วยมือก่อนใช้เสมอ**
geocoder เคยคืนวัดชื่อคล้ายกันแต่คนละอำเภอ พิกัดผิดอันตรายกว่าไม่มีพิกัด เพราะผู้ใช้จะขับรถไปผิดที่โดยไม่รู้ตัว

### `branches.json` เป็น data contract สาธารณะ

ไฟล์นี้ (และ `data/*.xlsx`) ถูกโปรเจกต์อื่นดึงไปใช้ข้ามโดเมน — เป็นความตั้งใจ ไม่ใช่ข้อมูลรั่ว
**ห้ามตัดหรือเปลี่ยนชื่อฟิลด์เดิม** เพิ่มฟิลด์ใหม่ได้ (เช่น `group_id`, `custom_region`, `coords_*` ที่เพิ่มมาทีหลัง)
ถ้าแอปต้องการโครงสร้างที่ต่างออกไป ให้ generate เป็นไฟล์ derived แยก อย่าไปแก้สัญญาที่คนอื่นใช้อยู่

### ข้อตกลงเรื่องข้อมูล

- **พิกัด `0,0` = "ยังไม่ได้กรอก"** ไม่ใช่พิกัดจริง ค่าในข้อมูลมีทั้ง `"00.00000"`, `"0"` และเลขติดลบใกล้ศูนย์
  ทุกที่ที่เช็คต้อง parse เป็นตัวเลขแล้วดูขนาด — `if (b.latitude)` ใช้ไม่ได้เพราะ `"00.00000"` เป็น truthy string
- **สาขาเลข 999** เป็นสาขาทดสอบ ไม่แสดงต่อผู้ใช้ (`INTERNAL_BRANCH_NUMBERS`)
- **`group_id` 999** เป็น placeholder ของสาขาที่ยังไม่ถูกจัดกลุ่ม ไม่ขึ้นเป็นชิปกรอง
- **`coords_needs_review: true`** = พิกัดที่ทีมงานเติมให้ ยังไม่ได้รับการยืนยันจากสาขา
  UI ต้องสื่อสารเรื่องนี้ให้ชัดเสมอ (หมุดสีทอง + ป้าย + คำเตือนในหน้ารายละเอียด)
  รายชื่อที่รอตรวจอยู่ใน `docs/coordinates-review.md`

## Frontend architecture

`app.js` เป็น global-scope script ไม่มี module system แบ่ง state หลักเป็น:

- `allBranches` — ทุกสาขาที่แสดงต่อผู้ใช้ (ใช้ค้นหาด้วย id ตอนเปิดรายละเอียด)
- `branches` — เฉพาะที่มีพิกัดใช้งานได้ ใช้กับแผนที่และ "ใกล้ฉัน"
- `branchesNoCoords` — แสดงในลิสต์หมวด "รอปรับพิกัด" แต่ไม่ปักหมุด กดแล้วแผนที่ต้องไม่ขยับ

`markerLayer` เป็น `L.markerClusterGroup()` ถ้าโหลดปลั๊กอินจาก CDN ได้ ไม่งั้น fallback เป็น `L.layerGroup()`
โค้ดที่แตะ layer ต้องทำงานได้กับทั้งสองแบบ (ใช้ `addLayers`/`removeLayers` แบบ bulk เมื่อมี)

**ห้ามใส่ `.pulse` animation ในทุกหมุด** — เคยมี animation แบบ infinite เกือบ 300 ตัวพร้อมกัน กิน CPU/แบตหนักบนมือถือ
ตอนนี้เต้นเฉพาะหมุดที่เลือกผ่าน class `is-selected`

**ภาพแผนที่มาจาก OpenStreetMap โดยตรง** (`tile.openstreetmap.org` ไม่ต้องใช้ key) — เดิมใช้ CARTO Voyager แต่ตั้งแต่ปลายปี 2026
CARTO บังคับ API key ไม่ใส่จะได้ภาพลายน้ำ "API KEY REQUIRED" ทั้งแผนที่โดยยังตอบ 200 (แผนที่เสีย 31 ธ.ค. 2569)
เว็บนี้เป็นไฟล์นิ่ง ใส่ key ไม่ได้โดยไม่ hardcode จึงห้ามกลับไปใช้ผู้ให้บริการที่ต้องมี key เว้นแต่เจ้าของโปรเจกต์สั่ง
ป้ายที่มา "© OpenStreetMap" อยู่มุมซ้ายบนของแผนที่ **ห้ามซ่อนหรือย้ายไปขอบล่าง** (ขอบล่างถูกแผ่นรายการสาขาบัง และเป็นเงื่อนไขการใช้ของ OSM)

**ปุ่มแชร์มีสองระดับ** (เจ้าของโปรเจกต์ขอ 31 ธ.ค. 2569): ปุ่ม "แชร์" ข้างชื่อเว็บแชร์ลิงก์หน้าแรก (`appUrl()` ไม่พ่วง `?branch=`)
ปุ่มในหน้ารายละเอียดสาขาแชร์ลิงก์ของสาขานั้น ทั้งสองใช้ `shareLink()` ตัวเดียว: เมนูแชร์ของเครื่องถ้ามี ไม่มีก็คัดลอกลิงก์

**ปุ่มตำแหน่งของฉัน (`#locate-me-btn`) ตั้งใจให้เด่น** สีทึบปุ่มเดียวบนแถบค้นหา วงแสงกระเพื่อม 3 รอบตอนเปิดหน้าแล้วหยุด
**ห้ามเปลี่ยนเป็น `infinite`** (เหตุผลเดียวกับ `.pulse` ของหมุด) และมีปุ่มเดียวกันในแผ่นรายการ (`.locate-inline-btn` ฟัง click ที่ `#nearest-branches-list`
เพราะเนื้อหาในกล่องถูกสร้างใหม่ รวมถึงปุ่ม "ลองอีกครั้ง" เมื่อระบุตำแหน่งไม่สำเร็จ)

**ไอคอนแอป** (เจ้าของโปรเจกต์ขอ 31 ธ.ค. 2569 ให้เรียบแบบ samathi101-clock): พื้น `#667eea` เส้นขาว รูปหมุดแผนที่ ต้นฉบับคือ `icon.svg` (มุมมน)
และ `icons/icon-full.svg` (เต็มกรอบ สำหรับ maskable และ apple-touch-icon ที่ระบบตัดมุมเอง) แก้รูปแล้วสร้าง PNG ใหม่ด้วย
`rsvg-convert`: `icon.svg` → `icons/icon-192.png`, `icon-512.png` · `icon-full.svg` → `icons/icon-maskable-512.png` (512), `apple-touch-icon.png` (180)

**พื้นที่สีตามภาค / กลุ่มสาขา** (ต้นแบบ เจ้าของโปรเจกต์ขอ 31 ธ.ค. 2569 แนวเดียวกับแผนที่กลุ่มสาขาของ vidhisa-49m-dev):
เปิดหน้ามาจังหวัดถูกระบายสีตามภาค (เจ้าของโปรเจกต์ขอให้ขึ้นตั้งแต่เปิดหน้า) กด "กลุ่ม" เปลี่ยนเป็นสีตามกลุ่มสาขา เลือกชิปแล้วเหลือเฉพาะจังหวัดของชิปนั้น จุดสีหน้าชิปคือคำอธิบายสี
- สีของจังหวัดคิดจากสาขาใน `branches.json` (`buildProvinceAreas()`) ไม่มีตารางจังหวัดแยก จังหวัดที่มีหลายกลุ่ม (กรุงเทพฯ) ใช้กลุ่มที่มีสาขามากที่สุดเมื่อยังไม่เลือกชิป
- ไฟล์ขอบเขต `data/thailand-provinces.geojson` (77 จังหวัด ราว 80 KB) ย่อจาก `thailand.geojson` ของ vidhisa-49m-dev (ลดจุด ตัดเกาะเล็ก ใส่ `id` จังหวัดของระบบหลักและ `name_th`) ขอบจังหวัดจึงหยาบและมีช่องว่างเล็กน้อยระหว่างจังหวัด
- `showAreas()` ถูกเรียกตอนเปิดหน้าโดย**ไม่ `await`** หมุดและรายการต้องไม่รอไฟล์ขอบเขต ชั้นนี้ต้อง `interactive: false` เพื่อไม่ให้บังการแตะหมุดและแผนที่ โหลดไม่ได้ก็ข้ามไปเงียบ ๆ (กดปุ่มโหมดจะลองโหลดใหม่)

การค้นหาแบ่งจังหวะ: ลิสต์อัปเดตทันทีทุกคีย์ ส่วนงานฝั่งแผนที่ (ซ่อน/แสดงหมุด + `flyToBounds`) หน่วง 250 ms

ข้อมูลจาก API ถูกยัดลง `innerHTML` หลายจุด — ต้องผ่าน `esc()` เสมอ

## Service worker

Network-first: ออนไลน์ได้ของใหม่เสมอ ออฟไลน์ค่อย fallback ไปแคช

- **ห้ามใส่ cachebuster แบบ `?v=Date.now()` ใน fetch** — จะทำให้ `caches.match` หาไฟล์ไม่เจอตอนออฟไลน์
  ใช้ `cache: 'no-cache'` แทน (`_headers` ตั้ง no-cache + ETag ไว้ให้แล้ว)
- `CORE_ASSETS` ล้มแล้วติดตั้งไม่สำเร็จ ส่วน `OPTIONAL_ASSETS` (CDN) ต้องแคชแบบ best-effort
  ห้ามรวมกลับเป็น `cache.addAll` ชุดเดียว ไม่งั้น CDN ล่มแล้ว SW พังทั้งตัว
- แก้ `sw.js` ทีไรให้ bump `CACHE_NAME`

## Testing

ไม่มี test framework — เป็น script ธรรมดาที่ print ✓/✗ แล้ว exit code บอกผลรวม

- `tests/helpers.js` — `createApp()` โหลด `app.js` เข้า jsdom พร้อม stub Leaflet, `fetch`, geolocation, clipboard
  (เครื่องที่ไม่มี Chrome รันได้) รับ `{ url, withCluster }` เพื่อทดสอบ deep link และทาง fallback
- **จำนวนที่คาดหวังคำนวณจาก `branches.json` จริงผ่าน `state.expected`** ไม่ hardcode
  เวลาข้อมูลสาขาเปลี่ยน เทสจะไม่พังเอง
- `let`/`const` ใน `eval` ไม่หลุดออกมาข้างนอก จึงต้องอ่านตัวแปรใน `app.js` ผ่าน `ev('...')`

## Deploy

`.github/workflows/deploy.yml` รัน `wrangler pages deploy .` — **อัปทั้งโฟลเดอร์** รวม `data/`, `docs/`, `scripts/`, `tests/`
ซึ่งเป็นความตั้งใจ (ดูหัวข้อ data contract) `node_modules/` ถูก ignore ไว้แล้ว

## กฎจาก .cursorrules

- ห้าม hardcode API key / JWT / token ลงในไฟล์ใดๆ ให้ใช้ environment variable และอัปเดต `.env.example` แทน
- อย่าเปลี่ยน service worker เป็น cache-first โดยไม่ได้รับคำสั่ง
- UI ใช้ `100dvh` ไม่ใช่ `100vh` (กัน bottom sheet หายใต้แถบเบราว์เซอร์บนมือถือ) — ห้าม revert
- เจ้าของโปรเจกต์ทำงานบน Windows: ให้รันคำสั่ง git/gh ผ่าน WSL ไม่ใช่ PowerShell (เลี่ยงปัญหา encoding UTF-8)
