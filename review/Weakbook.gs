/**
 * IELTS Weakbook v2 · Google Sheets bound web app.
 * Run setup() from the spreadsheet editor once. Keep the generated
 * WB2_ACCESS_KEY script property private. Never publish it in the source.
 */
function setup() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!sheet) throw new Error('请从目标表格的扩展程序菜单打开 Apps Script。');
  const props = PropertiesService.getScriptProperties();
  const prior = props.getProperty('WB2_SHEET_ID');
  if (prior && prior !== sheet.getId()) throw new Error('已绑定其他表格。');
  props.setProperty('WB2_SHEET_ID', sheet.getId());
  if (!props.getProperty('WB2_ACCESS_KEY')) {
    props.setProperty('WB2_ACCESS_KEY', Utilities.getUuid() + Utilities.getUuid());
  }
}

function response_(body) {
  return ContentService.createTextOutput(JSON.stringify({ protocol: 2, ...body }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  // Feature detection is public. Study data is never sent on GET.
  return response_({ capabilities: true });
}

function check_(ok) {
  if (!ok) throw new Error('进度、版本或表格配置异常。');
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const contents = e.postData.contents;
    check_(contents.length <= 8 * 1024 * 1024);
    const body = JSON.parse(contents);
    const props = PropertiesService.getScriptProperties();
    const access = props.getProperty('WB2_ACCESS_KEY');
    check_(body.protocol === 2 && access && access.length >= 24 && body.access === access);
    const key = body.key;
    check_(typeof key === 'string' && /^[A-Za-z0-9_-]{1,48}$/.test(key));
    check_(body.action === 'pull' || body.action === 'push');
    lock.waitLock(20000);
    const headKey = 'WB2_HEAD_' + key;
    const head = JSON.parse(props.getProperty(headKey) || '{"revision":0}');
    check_(Number.isSafeInteger(head.revision) && head.revision >= 0);
    const ss = SpreadsheetApp.openById(props.getProperty('WB2_SHEET_ID'));
    if (body.action === 'pull') {
      // Preserve the v1 property as a read-only migration source.
      const snap = head.revision ? load_(tabs_(ss, props, key, false).raw, head) :
        JSON.parse(props.getProperty('WB_' + key) || 'null');
      return response_({ ok: true, revision: head.revision, snapshot: snap });
    }
    const id = body.writeId;
    check_(typeof id === 'string' && /^[A-Za-z0-9_-]{4,64}$/.test(id));
    if (body.revision !== head.revision) return response_({ ok: false, conflict: true });
    const snap = body.snapshot;
    check_(snap.schema === 'ielts-zhenjing-cloud-v2' && snap.weakbook.version === 2);
    const rows = reportRows_(snap.weakbook.items);
    const tabs = tabs_(ss, props, key, !head.revision);
    const next = { revision: head.revision + 1, writeId: id };
    const json = JSON.stringify(snap);
    stage_(tabs.raw, next, json);
    SpreadsheetApp.flush();
    check_(JSON.stringify(load_(tabs.raw, next)) === json);
    writeReport_(tabs.report, rows);
    SpreadsheetApp.flush();
    // Only this small pointer is stored in PropertiesService. A failed write
    // cannot change which of the two columns a reader uses.
    props.setProperty(headKey, JSON.stringify(next));
    return response_({ ok: true, revision: next.revision, writeId: id });
  } catch (error) {
    return response_({ ok: false });
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

function tabs_(ss, props, key, create) {
  const binding = 'WB2_TABS_' + key;
  const ids = JSON.parse(props.getProperty(binding) || 'null');
  if (ids) {
    const all = ss.getSheets();
    const raw = all.find(s => s.getSheetId() === ids.raw);
    const report = all.find(s => s.getSheetId() === ids.report);
    check_(raw && report && raw !== report);
    return { raw, report };
  }
  check_(create);
  // Do not overwrite existing user tabs, even ones with similar names.
  const suffix = key + ' · ' + Utilities.getUuid().slice(0, 8);
  const report = ss.insertSheet('薄弱词总表 · ' + suffix);
  const raw = ss.insertSheet('_sync_raw_' + suffix);
  raw.hideSheet();
  props.setProperty(binding, JSON.stringify({ raw: raw.getSheetId(), report: report.getSheetId() }));
  return { raw, report };
}

function grow_(sheet, n) {
  const max = sheet.getMaxRows();
  if (max < n) sheet.insertRowsAfter(max, n - max);
}

function stage_(sheet, head, json) {
  const text = Utilities.base64EncodeWebSafe(Utilities.newBlob(json).getBytes());
  const rows = [];
  for (let i = 0; i < text.length; i += 30000) {
    rows.push([head.writeId + '.' + text.slice(i, i + 30000)]);
  }
  check_(rows.length > 0 && rows.length <= 400);
  head.count = rows.length;
  grow_(sheet, rows.length);
  sheet.getRange(1, 1 + head.revision % 2, rows.length, 1).setValues(rows);
}

function load_(sheet, head) {
  check_(Number.isInteger(head.count) && head.count > 0 && head.count <= 400);
  const rows = sheet.getRange(1, 1 + head.revision % 2, head.count, 1).getValues();
  const prefix = head.writeId + '.';
  const payload = rows.map(row => {
    check_(typeof row[0] === 'string' && row[0].startsWith(prefix));
    return row[0].slice(prefix.length);
  }).join('');
  const bytes = Utilities.base64DecodeWebSafe(payload);
  return JSON.parse(Utilities.newBlob(bytes).getDataAsString('UTF-8'));
}

function reportRows_(items) {
  check_(items && typeof items === 'object' && !Array.isArray(items) && Object.keys(items).length <= 15000);
  const rows = [['单词', '章节', '薄弱分级', '累计错次', '模糊次数', '当前连对', '主动产出', '易度', '下次复习', '最近状态']];
  const literal = s => {
    check_(typeof s === 'string' && s.length <= 120);
    return /^\s*[=+@-]/.test(s) ? "'" + s : s;
  };
  Object.values(items).forEach(it => {
    if (it.removed) return;
    const tier = it.graduated ? '已攻克' : (it.lapses >= 2 ? '顽固词' : '易错/模糊');
    check_([it.lapses, it.hesitations, it.streak, it.ease].every(Number.isFinite));
    rows.push([literal(it.w), literal(it.ch.toUpperCase()), tier, it.lapses, it.hesitations, it.streak,
      it.activePass > 0 ? '已认证' : '待考', it.ease, literal(it.due || ''), literal(it.last || '')]);
  });
  return rows;
}

function writeReport_(sheet, rows) {
  const prior = sheet.getLastRow();
  while (rows.length < prior) rows.push(Array(10).fill(''));
  grow_(sheet, rows.length);
  sheet.getRange(1, 1, rows.length, 10).setValues(rows);
  sheet.setFrozenRows(1);
}
