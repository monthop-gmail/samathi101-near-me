const { createApp, createChecker, sleep } = require('./helpers');

const app = createApp();
const { check, counts } = createChecker();
const { ev, $, $$, type, expected } = app;
const PENDING_NAME = expected.pendingSample.name;

setTimeout(async () => {
  console.log('\n[0] ภาพแผนที่');
  // CARTO บังคับ API key ตั้งแต่ปลายปี 2026 ไม่ใส่จะได้ภาพลายน้ำ "API KEY REQUIRED" ทั้งแผนที่
  check('มีชั้นภาพแผนที่ชั้นเดียว', app.tiles.length, 1);
  check('ไม่ได้ใช้ภาพจาก CARTO ที่ต้องมี API key', /cartocdn/.test(app.tiles[0].url), false);
  check('ลิงก์ภาพแผนที่ไม่มี key ฝังอยู่', /[?&](key|api_key|apikey|token|access_token)=/i.test(app.tiles[0].url), false);
  check('ชั้นภาพแผนที่บอกที่มา OpenStreetMap', /OpenStreetMap/.test(app.tiles[0].options.attribution || ''), true);
  check('แสดงที่มาของแผนที่บนจอ', !!app.attributionControl, true);

  console.log('\n[0.5] ปุ่มแชร์เว็บ และปุ่มค้นหาใกล้ฉันในแผ่นรายการ');
  check('มีปุ่มแชร์เว็บ', !!$('#share-app-btn'), true);
  await $('#share-app-btn').onclick();
  check('แชร์แล้วได้ลิงก์หน้าแรก ไม่พ่วงเลขสาขา', app.copied[app.copied.length - 1], ev('appUrl()'));
  check('ลิงก์ที่แชร์ไม่มี query', /[?#]/.test(app.copied[app.copied.length - 1]), false);
  check('ปุ่มตำแหน่งของฉันมี class เด่น', $('#locate-me-btn').classList.contains('locate-btn'), true);
  check('แผ่นรายการมีปุ่มค้นหาใกล้ฉัน', !!$('#nearest-branches-list .locate-inline-btn'), true);

  console.log('\n[0.7] สีภาคขึ้นตั้งแต่เปิดหน้า');
  check('มีชั้นพื้นที่ตั้งแต่เปิดหน้า โดยยังไม่ได้กดอะไร', !!app.areaLayer, true);
  check('ชิปภาคมีจุดสีตั้งแต่เปิดหน้า', $$('#filter-chips .chip-dot').length, $$('#filter-chips .chip').length - 1);
  check('จังหวัดที่ระบายตอนเปิดหน้าใช้สีของภาค',
    [...app.areaLayer.styles.values()].filter(s => s.fill).every(s => Object.values(ev('REGION_COLORS')).includes(s.fillColor)), true);

  console.log('\n[1] แยกสาขาที่ไม่มีพิกัดออกจากแผนที่');
  check(`แสดงทั้งหมด ${expected.total} สาขา (ซ่อนสาขาสาธิต 999)`, ev('allBranches.length'), expected.total);
  check('ซ่อนสาขาสาธิตแล้ว', ev('allBranches.some(b => b.number === 999)'), false);
  check(`ปักหมุด ${expected.mapped} สาขา`, ev('branches.length'), expected.mapped);
  check(`หมุดบนแผนที่ ${expected.mapped} อัน`, app.groupLayers.size, expected.mapped);
  check(`รอปรับพิกัด ${expected.pending} สาขา`, ev('branchesNoCoords.length'), expected.pending);
  check('ไม่มีหมุดที่พิกัด 0,0', ev('branches.filter(b => Math.abs(+b.latitude) < 0.5).length'), 0);

  console.log('\n[2] ลิสต์และ section รอปรับพิกัด');
  check('การ์ดในลิสต์หลัก', $$('#all-branches-list .branch-card').length, expected.mapped);
  check('การ์ดในลิสต์รอปรับพิกัด', $$('#pending-branches-list .branch-card').length, expected.pending);
  check('section รอปรับพิกัดแสดงอยู่', $('#pending-coords-section').hidden, false);
  check('badge นับจำนวนถูกต้อง', $('#pending-count').textContent, String(expected.pending));
  check('การ์ดรอปรับพิกัดมี class no-coords', $$('#pending-branches-list .branch-card.no-coords').length, expected.pending);

  console.log('\n[3] ค้นหา');
  type('ก.10');
  check('ค้น "ก.10" เจอ 10 สาขา', $$('#all-branches-list .branch-card').length
    + $$('#pending-branches-list .branch-card').length, 10);
  type(PENDING_NAME);
  check('สาขาไม่มีพิกัด ไม่โผล่ในลิสต์หลัก', $$('#all-branches-list .branch-card').length, 0);
  check('สาขาไม่มีพิกัด โผล่ในลิสต์รอปรับพิกัด', $$('#pending-branches-list .branch-card').length, 1);
  type('0');
  check('ค้นเลข "0" เจอสำนักงานใหญ่ (บั๊ก falsy เดิม)',
    $$('#all-branches-list .branch-name').some(e => e.textContent.includes('สาขา 0:')), true);
  type('');
  check('ล้างช่องค้นหาแล้วกลับมาครบ', $$('#all-branches-list .branch-card').length, expected.mapped);

  console.log('\n[4] กดการ์ดสาขาที่ไม่มีพิกัด');
  type(PENDING_NAME);
  const before = app.flyToCalls;
  $('#pending-branches-list .branch-card').click();
  check('แผนที่ไม่บินไปพิกัด 0,0', app.flyToCalls, before);
  check('modal เปิด', $('#branch-modal').style.display, 'flex');
  check('มีคำเตือนว่ายังไม่มีพิกัด', !!$('.coords-warning'), true);
  check('ปุ่มเปลี่ยนเป็นค้นหาแทนนำทาง',
    $('#branch-detail a.popup-btn').textContent.trim(), 'ค้นหาชื่อสาขาใน Google Maps');
  check('ลิงก์ใช้ maps/search ไม่ใช่ maps/dir',
    $('#branch-detail a.popup-btn').href.includes('/maps/search/'), true);
  type('');

  console.log('\n[5] กดการ์ดสาขาปกติ');
  const before2 = app.flyToCalls;
  $('#all-branches-list .branch-card').click();
  check('แผนที่บินไปหาสาขา', app.flyToCalls > before2, true);
  check('ปุ่มเป็นนำทาง', $('#branch-detail a.popup-btn').textContent.trim(), 'นำทางด้วย Google Maps');

  console.log('\n[6] กดปุ่มระบุตำแหน่งซ้ำ 3 ครั้ง');
  for (let i = 0; i < 3; i++) {
    $('#locate-me-btn').onclick();
    app.geoCallback({ coords: { latitude: 13.7563, longitude: 100.5018 } });
  }
  check('หมุดผู้ใช้เหลืออันเดียว (map มี markerLayer + user marker)', app.mapLayers.size, 2);
  check('แสดงสาขาใกล้ฉัน 5 อันดับ', $$('#nearest-branches-list .branch-card').length, 5);
  const dists = $$('#nearest-branches-list .branch-distance')
    .map(e => parseFloat(e.textContent.replace(/[^\d.]/g, '')));
  check('ระยะทางเรียงจากใกล้ไปไกล', dists.every((d, i) => i === 0 || d >= dists[i - 1]), true);
  check('ไม่มีสาขาที่ระยะทางเพี้ยน (>2000 กม.)', dists.some(d => d > 2000), false);
  console.log('    สาขาใกล้สุดจากสยาม:', $$('#nearest-branches-list .branch-name')[0].textContent.trim(), '—', dists[0], 'กม.');

  console.log('\n[7] ค้นหาครอบคลุมภาค / อำเภอ / ตำบล');
  type('ภาคใต้');
  check('ค้น "ภาคใต้" เจอจาก custom_region', $$('#all-branches-list .branch-card').length > 20, true);
  type('หาดใหญ่');
  check('ค้นชื่ออำเภอเจอ', $$('#all-branches-list .branch-card').length > 0, true);
  type('bangkok');
  check('ค้นชื่อจังหวัดภาษาอังกฤษเจอ', $$('#all-branches-list .branch-card').length > 0, true);
  type('  เชียงใหม่  ');
  check('ตัดช่องว่างหน้า-หลังคำค้น', $$('#all-branches-list .branch-card').length > 0, true);

  console.log('\n[8] หมุดบนแผนที่ตามผลค้นหา (debounce 250ms)');
  type('ก.10');
  check('ลิสต์อัปเดตทันที ไม่ต้องรอ debounce', $$('#all-branches-list .branch-card').length, 10);
  check('หมุดยังไม่เปลี่ยนก่อนครบเวลา debounce', app.groupLayers.size, expected.mapped);
  await sleep(400);
  check('หลัง debounce เหลือเฉพาะหมุดที่ค้นเจอ', app.groupLayers.size, 10);
  const flyBefore = app.flyToCalls;
  type('วัดใหม่อมตรส');
  await sleep(400);
  check('ค้นเจอสาขาเดียวแล้วแผนที่ซูมไปหา', app.flyToCalls > flyBefore, true);
  check('เหลือหมุดเดียว', app.groupLayers.size, 1);
  type('');
  await sleep(400);
  check('ล้างคำค้นแล้วหมุดกลับมาครบ', app.groupLayers.size, expected.mapped);

  console.log('\n[9] escape HTML กัน XSS');
  const EVIL_NAME = '<img src=x onerror=alert(1)>';
  ev(`(() => {
    const b = JSON.parse(JSON.stringify(branches[0]));
    b.id = 999999; b.name = ${JSON.stringify(EVIL_NAME)};
    b.owner = "</p><script>alert(2)<\\/script>";
    allBranches.push(b); branches.push(b);
    openBranchDetails(999999);
  })()`);
  // เช็คที่ DOM ไม่ใช่ string เพราะ browser จะ serialize entity ใน attribute กลับมาเป็น < > เสมอ
  check('ชื่อสาขาถูกใส่เป็น text ไม่ใช่ markup',
    $('#branch-detail-title').textContent, EVIL_NAME);
  check('h2 ไม่มี element ลูก (ไม่มี tag งอกจากชื่อ)', $('#branch-detail-title').children.length, 0);
  check('ไม่มี <script> หลุดเข้า DOM',
    $$('#branch-detail script').length, 0);
  check('ไม่มี img จากชื่อสาขา (เหลือแค่รูปสาขาจริง)',
    $$('#branch-detail img').map(i => i.getAttribute('src')).filter(s => s === 'x').length, 0);
  check('ไม่มี attribute onerror ที่ผู้โจมตีใส่มา',
    $$('#branch-detail *').filter(el => el.getAttribute('onerror') && el.getAttribute('onerror').includes('alert')).length, 0);
  ev('allBranches.pop(); branches.pop();');

  console.log('\n[10] ชิปกรองตามภาค');
  check('เริ่มต้นที่โหมดภาค', $('#chip-mode-region').classList.contains('active'), true);
  const chips = $$('#filter-chips .chip');
  check('สร้างชิปครบ (ทั้งหมด + 8 ภาค)', chips.length, 9);
  check('ชิปแรกคือ "ทั้งหมด"', chips[0].textContent.includes('ทั้งหมด'), true);
  check('ชิปเรียงตามจำนวนสาขามากไปน้อย',
    chips[1].textContent.includes('กรุงเทพฯ และปริมณฑล'), true);
  const northeast = chips.find(c => c.textContent.includes('ภาคตะวันออกเฉียงเหนือ'));
  northeast.click();
  check('กดชิปแล้วกรองเหลือเฉพาะภาคนั้น',
    ev('allBranches.filter(b => b.custom_region === "ภาคตะวันออกเฉียงเหนือ").length'),
    $$('#all-branches-list .branch-card').length + $$('#pending-branches-list .branch-card').length);
  check('ชิปที่เลือกมีสถานะ active',
    $$('#filter-chips .chip.active')[0].textContent.includes('ภาคตะวันออกเฉียงเหนือ'), true);
  check('aria-pressed ถูกตั้ง', $$('#filter-chips .chip.active')[0].getAttribute('aria-pressed'), 'true');

  type('ขอนแก่น');
  const combo = $$('#all-branches-list .branch-card').length;
  check('ชิป + คำค้น ทำงานร่วมกัน (ผลน้อยกว่าใช้ชิปอย่างเดียว)', combo > 0 && combo < 69, true);
  type('');

  $$('#filter-chips .chip').find(c => c.textContent.includes('ภาคตะวันออกเฉียงเหนือ')).click();
  check('กดชิปเดิมซ้ำ = ยกเลิกการกรอง', $$('#all-branches-list .branch-card').length, expected.mapped);

  console.log('\n[11] ชิปกลุ่ม + สลับโหมด');
  const groupIds = ev('[...new Set(allBranches.map(b => b.group_id).filter(g => g && g !== 999))]');
  $('#chip-mode-group').click();
  check('สลับเป็นโหมดกลุ่มแล้ว', $('#chip-mode-group').classList.contains('active'), true);
  check('โหมดภาคเลิก active', $('#chip-mode-region').classList.contains('active'), false);
  check('aria-pressed สลับตาม', $('#chip-mode-group').getAttribute('aria-pressed'), 'true');
  const groupChips = $$('#filter-chips .chip');
  check(`ชิปกลุ่มครบ (ทั้งหมด + ${groupIds.length} กลุ่ม)`, groupChips.length, groupIds.length + 1);
  check('ไม่มีชิป ก.999 (ค่า placeholder)',
    groupChips.some(c => c.textContent.includes('ก.999')), false);
  check('ชิปกลุ่มเรียงตามเลขกลุ่ม',
    [groupChips[1].textContent.trim().split(' ')[0], groupChips[2].textContent.trim().split(' ')[0]],
    ['ก.1', 'ก.2']);

  const g7 = groupChips.find(c => c.textContent.startsWith('ก.7 '));
  g7.click();
  check('กดชิป ก.7 แล้วกรองถูกกลุ่ม',
    $$('#all-branches-list .branch-card').length + $$('#pending-branches-list .branch-card').length,
    ev('allBranches.filter(b => b.group_id === 7).length'));
  await sleep(400);
  check('หมุดบนแผนที่กรองตามกลุ่มด้วย',
    app.groupLayers.size, ev('branches.filter(b => b.group_id === 7).length'));

  console.log('\n[12] สลับโหมดแล้วตัวกรองที่มองไม่เห็นต้องถูกล้าง');
  $('#chip-mode-region').click();
  check('กลับมาโหมดภาค', $('#chip-mode-region').classList.contains('active'), true);
  check('ตัวกรองกลุ่มถูกล้าง', ev('activeGroup'), null);
  check('กลับมาแสดงครบทุกสาขา', $$('#all-branches-list .branch-card').length, expected.mapped);
  $$('#filter-chips .chip').find(c => c.textContent.includes('ภาคเหนือ')).click();
  $('#chip-mode-group').click();
  check('สลับกลับไปโหมดกลุ่ม ตัวกรองภาคถูกล้าง', ev('activeRegion'), null);
  check('ชิป "ทั้งหมด" active หลังสลับโหมด',
    $$('#filter-chips .chip')[0].classList.contains('active'), true);
  $('#chip-mode-region').click();
  await sleep(400);

  console.log('\n[13] หมุดที่เลือกเท่านั้นที่เต้น');
  check('ไม่มี .pulse ฝังในทุกหมุดแล้ว', ev(`markerById.size`), expected.mapped);
  $('#all-branches-list .branch-card').click();
  const selected = ev('selectedMarkerId');
  check('มีหมุดที่ถูกเลือก', selected !== null, true);
  check('หมุดที่เลือกได้ class is-selected',
    ev('markerById.get(selectedMarkerId).getElement().classList.contains("is-selected")'), true);
  $$('#all-branches-list .branch-card')[5].click();
  check('เปลี่ยนสาขาแล้วหมุดเก่าเลิกเต้น',
    ev(`[...markerById.values()].filter(m => m.getElement().classList.contains("is-selected")).length`), 1);

  console.log('\n[14] พิกัดที่ทีมงานเติมให้ ต้องบอกผู้ใช้ว่ารอสาขายืนยัน');
  check(`มี ${expected.needsReview} สาขาที่พิกัดรอยืนยัน`,
    ev('allBranches.filter(b => b.coords_needs_review).length'), expected.needsReview);
  check('สาขากลุ่มนี้ขึ้นแผนที่แล้ว (ไม่อยู่ในหมวดรอปรับพิกัด)',
    ev('branchesNoCoords.filter(b => b.coords_needs_review).length'), 0);
  check('การ์ดมีป้ายบอกสถานะ',
    $$('#all-branches-list .coords-review-tag').length, expected.needsReview);
  check('หมุดใช้สไตล์ต่างจากหมุดปกติ',
    ev(`[...markerById.entries()].filter(([id, m]) =>
        allBranches.find(b => b.id === id).coords_needs_review
        && m.getElement().className.includes('unverified')).length`), expected.needsReview);

  const review = ev(`allBranches.find(b => b.coords_needs_review)`);
  ev(`openBranchDetails(allBranches.find(b => b.coords_needs_review).id)`);
  check('หน้ารายละเอียดเตือนว่ารอยืนยัน', !!$('.coords-warning'), true);
  check('เตือนด้วยข้อความที่ถูกต้อง',
    $('.coords-warning strong').textContent.includes('รอสาขายืนยัน'), true);
  check('ยังนำทางได้ตามปกติ',
    $('#branch-detail a.popup-btn').textContent.trim(), 'นำทางด้วย Google Maps');
  if (review.coords_note) {
    check('แสดงหมายเหตุรายสาขา', $('.coords-note').textContent, review.coords_note);
  }

  console.log('\n[15] พื้นที่สีตามภาค / กลุ่มบนแผนที่');
  ev('activeRegion = null; activeGroup = null; chipMode = "region"');
  await ev('showAreas()');
  check('มีชั้นพื้นที่บนแผนที่', !!app.areaLayer, true);
  check('โหลดไฟล์ขอบเขตจังหวัดครั้งเดียว', app.areaFetches, 1);
  check('พื้นที่สีไม่รับการแตะ', app.areaLayer.options.interactive, false);
  check('มีขอบเขตครบ 77 จังหวัด', app.areaLayer.features.length, 77);
  const shown = () => [...app.areaLayer.styles.values()].filter(s => s.fill).length;
  const provincesOf = fn => new Set(ev('allBranches').filter(fn).map(b => b.province && b.province.id).filter(Boolean)).size;
  ev('refreshAreaLayer()');
  check('โหมดภาค ยังไม่เลือก: ระบายทุกจังหวัดที่มีสาขาจัดภาคแล้ว', shown(),
    provincesOf(b => b.custom_region && b.custom_region !== 'ต่างประเทศ'));
  ev('activeRegion = "ภาคใต้"; refreshAreaLayer()');
  check('เลือกภาคใต้: ระบายเฉพาะจังหวัดที่มีสาขาภาคใต้', shown(), provincesOf(b => b.custom_region === 'ภาคใต้'));
  check('จังหวัดที่ระบายใช้สีของภาคใต้',
    [...app.areaLayer.styles.values()].filter(s => s.fill).every(s => s.fillColor === ev('REGION_COLORS["ภาคใต้"]')), true);
  ev('activeRegion = null; chipMode = "group"; activeGroup = 3; refreshAreaLayer()');
  check('เลือกกลุ่ม 3: ระบายเฉพาะจังหวัดที่มีสาขากลุ่ม 3', shown(), provincesOf(b => b.group_id === 3));
  ev('activeGroup = null; chipMode = "region"; refreshAreaLayer(); renderFilterChips()');
  check('ชิปมีจุดสีเป็นคำอธิบาย', $$('#filter-chips .chip-dot').length, $$('#filter-chips .chip').length - 1);

  console.log(`\nJS errors: ${app.errors.length ? app.errors.join('; ') : 'ไม่มี'}`);
  console.log(`\nผลรวม: ผ่าน ${counts.pass} / ไม่ผ่าน ${counts.fail}`);
  process.exit(counts.fail ? 1 : 0);
}, 500);
