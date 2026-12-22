import { PhoneDatabase } from '../src/db.mjs';
import { verifyBrowser } from '../src/verify.mjs';
import { checkImei, decodeApplePart, decodeSamsungModel, inspectSerial } from '../src/serial.mjs';
import { ANDROID_VERSION } from '../src/normalize.mjs';

const TEXT = {
  en: {
    other: 'Tiếng Việt', tagline: 'Look up any Android phone, iPhone or iPad by name or model code, and check whether the phone in your hand matches what it claims to be.',
    search: 'Look up', mine: 'Check this phone', serial: 'Serial and IMEI', q: 'Name, model code or codename: Galaxy S23, SM-S918B, iPhone16,2, A2849',
    loading: 'Loading the database (about 1.5 MB)…', failed: 'The database could not be loaded. Check the connection and reload.', ready: (n) => `${n} devices. Type at least 2 characters.`, found: (n) => `${n} result${n === 1 ? '' : 's'}`, many: (n) => `First ${n} results. Add a word to narrow down.`, none: 'No match. Try the model code from Settings > About phone.',
    models: 'Model codes', type: 'Type', phone: 'Phone', tablet: 'Tablet', chip: 'Chip', cpu: 'CPU', gpu: 'GPU', ram: 'RAM', screen: 'Screen', css: 'Browser sees', android: 'Android versions', abi: 'ABI', gles: 'OpenGL ES', aka: 'Also sold as', region: 'Region of this code',
    released: 'Released', board: 'Board', system: 'System', note: 'Note', cores: '-core', identity: 'Only the identity of this device is known. It is not in the Play hardware catalog.', expected: 'What a genuine unit sends', expectedNote: 'Reference values. Android and browser versions change with every update, so compare the model part, not the numbers.',
    copy: 'Copy', copied: 'Copied', chrome: 'Chrome', webview: 'Inside apps (WebView)', app: 'App HTTP client', safari: 'Safari', fp: 'Reference build fingerprint (one of many)', memory: 'navigator.deviceMemory', webgl: 'WebGL renderer', hints: 'Sec-CH-UA-Model',
    privacy: 'Everything is read and compared inside your browser. Nothing is sent anywhere.', verdicts: { consistent: 'Matches the claimed model', mismatch: 'Contradicts the claimed model', emulator: 'Looks like an emulator or a desktop browser', unknown: 'Not enough information' }, desktop: 'This is a desktop browser. Open this page on the phone you want to check.',
    check: 'Check', expectedCol: 'Expected', actualCol: 'This phone', candidates: 'Models with this screen', caveat: 'A matching result is not proof that a phone is genuine: a rooted device can fake these values. For a second-hand phone, also run the adb check from the README and confirm the serial with the manufacturer.', raw: 'Values read from this browser',
    serialLabel: 'Serial number, or Apple part number such as MU793VN/A', brand: 'Brand', imeiLabel: 'IMEI (dial *#06#)', otherBrand: 'Other', made: 'Made', format: 'Format', status: 'Result', serialNote: 'Only the format is checked, on this page, without sending the number anywhere. A correct format does not prove that the device is genuine.',
    footer: (m) => `Data updated ${m.updated}: ${m.counts.android.toLocaleString('en')} Android and ${m.counts.apple} Apple devices, ${m.counts.soc} chips. Free under the MIT licence. Not affiliated with any manufacturer.`,
  },
  vi: {
    other: 'English', tagline: 'Tra mọi máy Android, iPhone, iPad theo tên hoặc mã máy, và kiểm tra chiếc máy đang cầm có đúng như nó khai báo không.',
    search: 'Tra cứu', mine: 'Kiểm tra máy này', serial: 'Serial và IMEI', q: 'Tên, mã máy hoặc tên mã: Galaxy S23, SM-S918B, iPhone16,2, A2849',
    loading: 'Đang tải dữ liệu (khoảng 1,5 MB)…', failed: 'Không tải được dữ liệu. Kiểm tra mạng rồi tải lại trang.', ready: (n) => `${n} thiết bị. Gõ ít nhất 2 ký tự.`, found: (n) => `${n} kết quả`, many: (n) => `${n} kết quả đầu tiên. Gõ thêm từ để thu hẹp.`, none: 'Không thấy. Thử mã máy trong Cài đặt > Giới thiệu điện thoại.',
    models: 'Mã máy', type: 'Loại', phone: 'Điện thoại', tablet: 'Máy tính bảng', chip: 'Chip', cpu: 'CPU', gpu: 'GPU', ram: 'RAM', screen: 'Màn hình', css: 'Trình duyệt thấy', android: 'Phiên bản Android', abi: 'ABI', gles: 'OpenGL ES', aka: 'Tên bán khác', region: 'Thị trường của mã này',
    released: 'Ra mắt', board: 'Bo mạch', system: 'Hệ điều hành', note: 'Ghi chú', cores: ' nhân', identity: 'Chỉ có thông tin nhận dạng. Máy này không có trong danh mục phần cứng của Google Play.', expected: 'Máy thật sẽ gửi gì', expectedNote: 'Giá trị tham chiếu. Phiên bản Android và trình duyệt đổi sau mỗi lần cập nhật, nên hãy so phần mã máy, đừng so số phiên bản.',
    copy: 'Chép', copied: 'Đã chép', chrome: 'Chrome', webview: 'Trong ứng dụng (WebView)', app: 'Kết nối HTTP của ứng dụng', safari: 'Safari', fp: 'Build fingerprint tham chiếu (một trong nhiều bản)', memory: 'navigator.deviceMemory', webgl: 'WebGL renderer', hints: 'Sec-CH-UA-Model',
    privacy: 'Mọi thứ được đọc và so sánh ngay trong trình duyệt, không gửi đi đâu.', verdicts: { consistent: 'Khớp với mẫu máy khai báo', mismatch: 'Mâu thuẫn với mẫu máy khai báo', emulator: 'Giống giả lập hoặc trình duyệt máy tính', unknown: 'Chưa đủ thông tin' }, desktop: 'Đây là trình duyệt máy tính. Hãy mở trang này trên chiếc điện thoại cần kiểm tra.',
    check: 'Mục', expectedCol: 'Phải là', actualCol: 'Máy này', candidates: 'Các máy có màn hình này', caveat: 'Kết quả khớp chưa chứng minh máy là hàng thật, vì máy đã root có thể giả các giá trị này. Khi mua máy cũ, hãy chạy thêm phần kiểm tra bằng adb trong README và đối chiếu serial với hãng.', raw: 'Giá trị đọc từ trình duyệt này',
    serialLabel: 'Số serial, hoặc mã máy Apple như MU793VN/A', brand: 'Hãng', imeiLabel: 'IMEI (bấm *#06#)', otherBrand: 'Hãng khác', made: 'Sản xuất', format: 'Định dạng', status: 'Kết quả', serialNote: 'Chỉ kiểm tra định dạng, ngay trên trang này, không gửi số đi đâu. Đúng định dạng không có nghĩa là máy thật.',
    footer: (m) => `Dữ liệu cập nhật ${m.updated}: ${m.counts.android.toLocaleString('vi')} máy Android và ${m.counts.apple} máy Apple, ${m.counts.soc} chip. Miễn phí theo giấy phép MIT. Không liên kết với hãng nào.`,
  },
};

const $ = (id) => document.getElementById(id);
/** Build DOM nodes. All data goes in as text, never as HTML. */
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k in node && k !== 'list') node[k] = v;
    else node.setAttribute(k, v);
  }
  node.append(...children.flat(Infinity).filter((c) => c != null));
  return node;
}

let lang = (() => {
  try {
    return localStorage.getItem('lang');
  } catch {
    return null;
  }
})() ?? (navigator.language?.startsWith('vi') ? 'vi' : 'en');
let t = TEXT[lang] ?? TEXT.en;
let db = null;
let current = null;
let currentModel = null;
let signals = null;

const range = (list) => (list[0] === list.at(-1) ? `${list[0]}` : `${list[0]} – ${list.at(-1)}`);
const nameOf = (d) => d.name ?? [...new Set([d.maker ?? d.brand, d.names[0]])].join(' ');
const linkOf = (d) => `#/${d.id ? `apple/${d.id}` : `${encodeURIComponent(d.brand)}/${encodeURIComponent(d.codename)}`}`;

function definition(rows) {
  return el('dl', {}, rows.filter(([, v]) => v != null && v !== '').map(([k, v]) => [el('dt', {}, k), el('dd', {}, String(v))]));
}

function copyRow(label, value) {
  if (!value) return null;
  const button = el('button', { type: 'button', onclick: async () => {
    try {
      await navigator.clipboard.writeText(value);
      button.textContent = t.copied;
      setTimeout(() => (button.textContent = t.copy), 1500);
    } catch {
      getSelection().selectAllChildren(code);
    }
  } }, t.copy);
  const code = el('code', {}, value);
  return el('div', { className: 'copy' }, el('span', {}, label), code, button);
}

function renderDetail() {
  const box = $('detail');
  box.replaceChildren();
  const d = current;
  if (!d) return;
  const p = db.profile(d, { model: currentModel ?? undefined });
  const expected = (rows) => (rows.some(Boolean) ? [el('h3', {}, t.expected), ...rows, el('p', { className: 'note' }, t.expectedNote)] : []);
  if (d.id) {
    box.append(el('h2', {}, d.name), el('p', { className: 'sub' }, `${d.id} · ${d.boards.join(', ')}`),
      definition([
        [t.released, d.released], [t.models, d.models.join(', ')], [t.chip, d.soc.startsWith('Samsung') ? d.soc : `Apple ${d.soc}`], [t.cpu, d.cpuCores && `${d.cpuCores}${t.cores}`], [t.gpu, d.gpuCores && `${d.gpuCores}${t.cores}`],
        [t.ram, d.ram && (d.ram >= 1024 ? `${d.ram / 1024} GB` : `${d.ram} MB`)], [t.screen, `${d.inch}″ ${d.panel}, ${d.px} px, ${d.ppi} ppi${d.hz ? `, ${d.hz} Hz` : ''}`], [t.css, `${d.pt} @${d.scale}x`],
        [t.system, d.os && `${d.type === 'iPad' ? 'iPadOS / iOS' : 'iOS'} ${range(d.os)}`], [t.note, d.note],
      ]),
      ...expected([copyRow(t.safari, p.userAgents.safari), copyRow(t.webgl, p.webgl)]));
    return;
  }
  const soc = db.socOf(d);
  const region = currentModel && decodeSamsungModel(currentModel)?.region;
  box.append(el('h2', {}, nameOf(d)), el('p', { className: 'sub' }, `${d.brand} / ${d.codename}`),
    definition([
      [t.aka, d.names.slice(1).join(', ')], [t.models, d.models?.join(', ')], [t.region, region && `${currentModel}: ${region}`], [t.type, d.form && t[d.form]],
      [t.chip, soc ? `${soc.vendor} ${soc.name} (${d.soc})${soc.nm ? `, ${soc.nm} nm` : ''}, ${soc.year}` : d.socRaw ?? d.soc],
      [t.cpu, soc?.clusters.map((c) => `${c.count}× ${c.core}${c.ghz ? ` ${c.ghz} GHz` : ''}`).join(' + ')],
      [t.gpu, d.gpu && `${d.gpu}${d.gpuCores ? ` MP${d.gpuCores}` : ''}${d.gpuMHz ? `, ${d.gpuMHz} MHz` : ''}`], [t.ram, d.ram && `${range(d.ram)} MB`],
      [t.screen, d.screens && `${d.screens.join(', ')} px, ${d.dpi?.join(' / ')} dpi`], [t.css, p.screen?.map((s) => `${s.css} @${s.devicePixelRatio}x`).join(', ')],
      [t.android, d.sdk && `${range(d.sdk.map((v) => ANDROID_VERSION[v] ?? v))} (API ${range(d.sdk)})`], [t.gles, d.gles], [t.abi, d.abis?.join(', ')], [t.memory, p.deviceMemory?.join(' / ')],
    ]),
    ...(d.form ? [] : [el('p', { className: 'note' }, t.identity)]),
    ...expected([copyRow(t.chrome, p.userAgents?.chrome), copyRow(t.hints, p.userAgents?.clientHints['Sec-CH-UA-Model']), copyRow(t.webview, p.userAgents?.webview), copyRow(t.app, p.userAgents?.app), copyRow(t.webgl, p.webgl), copyRow(t.fp, p.fingerprints?.[0])]));
}

function select(d, { focus = false } = {}) {
  current = d;
  const q = $('q').value.trim().toLowerCase();
  currentModel = d.models?.find((m) => m.toLowerCase() === q) ?? null;
  history.replaceState(null, '', linkOf(d));
  for (const b of $('results').querySelectorAll('button')) b.setAttribute('aria-current', String(b.device === d));
  renderDetail();
  if (focus && matchMedia('(max-width: 760px)').matches) $('detail').scrollIntoView({ behavior: 'smooth' });
}

const LIMIT = 40;
function renderResults() {
  const q = $('q').value.trim();
  const list = $('results');
  list.replaceChildren();
  if (!db) return;
  if (q.length < 2) {
    $('status').textContent = t.ready((db.android.length + db.apple.length).toLocaleString(lang));
    return;
  }
  const found = db.search(q, LIMIT);
  $('status').textContent = !found.length ? t.none : found.length === LIMIT ? t.many(LIMIT) : t.found(found.length);
  for (const d of found) {
    const button = el('button', { type: 'button', onclick: () => select(d, { focus: true }) }, nameOf(d), el('small', {}, d.id ?? [d.codename, ...(d.models ?? []).slice(0, 3)].join(' · ')));
    button.device = d;
    button.setAttribute('aria-current', String(d === current));
    list.append(el('li', {}, button));
  }
  if (found.length && !found.includes(current)) select(found[0]);
}

async function readSignals() {
  const s = { userAgent: navigator.userAgent, platform: navigator.platform, maxTouchPoints: navigator.maxTouchPoints, hardwareConcurrency: navigator.hardwareConcurrency, deviceMemory: navigator.deviceMemory, screenWidth: screen.width, screenHeight: screen.height, devicePixelRatio };
  try {
    const hints = await navigator.userAgentData?.getHighEntropyValues(['model', 'platformVersion']);
    if (hints?.model) s.model = hints.model;
    if (hints?.platformVersion) s.platformVersion = hints.platformVersion;
  } catch {
    // Client hints are optional; the check works without them.
  }
  const gl = document.createElement('canvas').getContext('webgl');
  const info = gl?.getExtension('WEBGL_debug_renderer_info');
  if (gl) s.webgl = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  return s;
}

async function renderMine() {
  const box = $('mine');
  if (!db) return box.replaceChildren(el('p', { className: 'note' }, t.loading));
  signals ??= await readSignals();
  const r = verifyBrowser(db, signals);
  const isPhone = /Android|iOS|iPadOS/.test(r.ua.os ?? '') || (r.ua.os === 'macOS' && signals.maxTouchPoints > 1);
  const d = r.device;
  box.replaceChildren(el('div', { className: 'stack' },
    el('div', { className: 'card' },
      el('p', { className: `verdict ${isPhone ? r.verdict : 'unknown'}` }, isPhone ? t.verdicts[r.verdict] : t.desktop),
      d ? el('p', {}, el('a', { href: linkOf(d), onclick: (e) => { e.preventDefault(); $('q').value = d.models?.[0] ?? d.name; show('search'); renderResults(); select(d); } }, nameOf(d))) : null,
      !d && r.candidates.length ? el('p', {}, `${t.candidates}: ${r.candidates.map((c) => c.name ?? c.names[0]).join(', ')}`) : null,
      isPhone && r.checks.length ? el('div', { className: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, t.check), el('th', {}, t.expectedCol), el('th', {}, t.actualCol))),
        el('tbody', {}, r.checks.map((c) => el('tr', {}, el('td', { className: c.status }, `${{ pass: '✓', fail: '✕', warn: '!', info: '·', emulator: '✕' }[c.status]} ${c.id}`), el('td', {}, c.expected ?? ''), el('td', {}, c.actual ?? '', c.note ? el('div', { className: 'note' }, c.note) : null)))))) : null,
      el('p', { className: 'note' }, t.privacy), isPhone ? el('p', { className: 'note' }, t.caveat) : null),
    el('div', { className: 'card' }, el('h2', {}, t.raw), definition(Object.entries(signals)))));
}

function renderSerial() {
  const out = el('div', { className: 'stack' });
  const value = el('input', { id: 'sn', autocomplete: 'off', spellcheck: false });
  const brand = el('select', { id: 'sb' }, [['apple', 'Apple'], ['samsung', 'Samsung'], ['', t.otherBrand]].map(([v, n]) => el('option', { value: v }, n)));
  const imei = el('input', { id: 'im', inputMode: 'numeric', autocomplete: 'off' });
  const update = () => {
    out.replaceChildren();
    const part = decodeApplePart(value.value);
    if (part) out.append(el('div', { className: 'card' }, definition([[t.status, part.kind], [t.region, part.region]])));
    else if (value.value.trim()) {
      const s = inspectSerial(value.value, brand.value);
      out.append(el('div', { className: 'card' }, definition([[t.status, s.status], [t.format, s.format], [t.made, s.made?.join(' / ')], [t.note, s.notes.join(' ')]])));
    }
    if (imei.value.trim()) {
      const r = checkImei(imei.value);
      out.append(el('div', { className: 'card' }, el('p', { className: r.valid ? 'pass' : 'fail' }, `IMEI: ${r.reason}`)));
    }
  };
  for (const x of [value, brand, imei]) x.addEventListener('input', update);
  $('serial').replaceChildren(el('div', { className: 'stack' },
    el('div', { className: 'form' }, el('div', {}, el('label', { htmlFor: 'sn' }, t.serialLabel), value), el('div', {}, el('label', { htmlFor: 'sb' }, t.brand), brand)),
    el('div', {}, el('label', { htmlFor: 'im' }, t.imeiLabel), imei), el('p', { className: 'note' }, t.serialNote), out));
}

const TABS = ['search', 'mine', 'serial'];
function show(tab) {
  for (const id of TABS) {
    $(id).hidden = id !== tab;
    $(`tab-${id}`).setAttribute('aria-selected', String(id === tab));
  }
  if (tab === 'mine') renderMine();
}

function renderText() {
  t = TEXT[lang] ?? TEXT.en;
  document.documentElement.lang = lang;
  $('lang').textContent = t.other;
  $('tagline').textContent = t.tagline;
  for (const id of TABS) $(`tab-${id}`).textContent = t[id];
  $('q').placeholder = t.q;
  $('q-label').textContent = t.q;
  $('footer').textContent = db ? t.footer(db.meta) : '';
  if (!db) $('status').textContent = t.loading;
  renderSerial();
  if (db) {
    renderResults();
    renderDetail();
  }
  if (!$('mine').hidden) renderMine();
}

for (const id of TABS) $(`tab-${id}`).addEventListener('click', () => show(id));
$('lang').addEventListener('click', () => {
  lang = lang === 'vi' ? 'en' : 'vi';
  try {
    localStorage.setItem('lang', lang);
  } catch {
    // Private browsing: the choice lasts until the page is closed.
  }
  renderText();
});
let timer;
$('q').addEventListener('input', () => {
  clearTimeout(timer);
  timer = setTimeout(renderResults, 120);
});

function openFromHash() {
  const m = location.hash.match(/^#\/([^/]+)\/(.+)$/);
  if (!m || !db) return;
  const [brand, code] = [decodeURIComponent(m[1]), decodeURIComponent(m[2])];
  const d = brand === 'apple' ? db.appleIds.get(code.toLowerCase()) : db.codenames.get(code.toLowerCase())?.find((x) => x.brand === brand);
  if (!d || d === current) return;
  show('search');
  $('q').value = d.name ?? d.names[0];
  current = d;
  renderResults();
  select(d);
}

show('search');
renderText();
try {
  const files = ['android', 'apple', 'soc', 'cpu-parts', 'fingerprints', 'meta'];
  const [android, apple, soc, cpuParts, fingerprints, meta] = await Promise.all(files.map(async (f) => {
    const res = await fetch(`data/${f}.json`);
    if (!res.ok) throw new Error(`${f}: ${res.status}`);
    return res.json();
  }));
  db = new PhoneDatabase({ android, apple, soc, cpuParts, fingerprints, meta });
  renderText();
  openFromHash();
  addEventListener('hashchange', openFromHash);
} catch (error) {
  console.error(error);
  $('status').textContent = t.failed;
}
