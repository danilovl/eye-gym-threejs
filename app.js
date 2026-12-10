import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const V3 = THREE.Vector3, TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const $ = s => document.querySelector(s);

/* ---------------- настройки ---------------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem('eyegym.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('eyegym.' + k, JSON.stringify(v)); } catch {} }
};
const cfg = {
  speed: store.get('speed', 1), voice: store.get('voice', true), rays: store.get('rays', true),
  xray: store.get('xray', false), labels: store.get('labels', true), opacity: store.get('opacity', 0.35)
};

/* ---------------- данные: мышцы ---------------- */
const MUS = ['LR', 'MR', 'SR', 'IR', 'SO', 'IO'];
const ANTAG = { SR: 'IR', IR: 'SR', MR: 'LR', LR: 'MR', SO: 'IO', IO: 'SO' };
const MINFO = {
  LR: { name: 'Латеральная прямая', nerve: 'Отводящий нерв (VI пара)', n: 'VI нерв', origin: 'Общее сухожильное кольцо (кольцо Цинна) у вершины глазницы', ins: 'Височная сторона склеры, ≈6,9 мм от края роговицы', act: 'Отводит глаз к виску (абдукция). При взгляде вправо работает латеральная прямая правого глаза в паре с медиальной прямой левого.' },
  MR: { name: 'Медиальная прямая', nerve: 'Глазодвигательный нерв (III пара), нижняя ветвь', n: 'III нерв', origin: 'Кольцо Цинна', ins: 'Носовая сторона склеры, ≈5,5 мм от края роговицы — ближе всех к роговице', act: 'Приводит глаз к носу (аддукция). Самая сильная из прямых мышц; обе медиальные прямые сводят глаза при взгляде вблизи (конвергенция).' },
  SR: { name: 'Верхняя прямая', nerve: 'Глазодвигательный нерв (III пара), верхняя ветвь', n: 'III нерв', origin: 'Кольцо Цинна', ins: 'Верхняя поверхность склеры, ≈7,7 мм от края роговицы', act: 'Поднимает глаз — сильнее всего, когда он отведён к виску. Дополнительно приводит глаз к носу и поворачивает его верхний полюс внутрь (инторсия).' },
  IR: { name: 'Нижняя прямая', nerve: 'Глазодвигательный нерв (III пара), нижняя ветвь', n: 'III нерв', origin: 'Кольцо Цинна', ins: 'Нижняя поверхность склеры, ≈6,5 мм от края роговицы', act: 'Опускает глаз — сильнее всего при взгляде к виску. Дополнительно приводит глаз и поворачивает верхний полюс наружу (эксторсия).' },
  SO: { name: 'Верхняя косая', nerve: 'Блоковый нерв (IV пара)', n: 'IV нерв', origin: 'Тело клиновидной кости над кольцом Цинна. Сухожилие перекинуто через хрящевой блок (трохлею) у верхне-внутреннего края глазницы и уходит назад под верхней прямой', ins: 'Задний верхне-наружный квадрант склеры, позади экватора', act: 'Поворачивает верхний полюс глаза к носу (инторсия) и опускает глаз — сильнее всего, когда он повёрнут к носу (взгляд вниз при чтении). Слегка отводит.' },
  IO: { name: 'Нижняя косая', nerve: 'Глазодвигательный нерв (III пара), нижняя ветвь', n: 'III нерв', origin: 'Дно глазницы у слёзной ямки — единственная мышца глаза, начинающаяся спереди', ins: 'Задний нижне-наружный квадрант склеры, позади экватора', act: 'Поворачивает верхний полюс глаза наружу (эксторсия) и поднимает глаз — сильнее всего, когда он повёрнут к носу. Слегка отводит.' }
};
const EXTRA = [
  { k: 'cil', name: 'Цилиарная', sub: 'фокус хрусталика' },
  { k: 'orb', name: 'Круговая мышца глаза', sub: 'смыкает веки' },
  { k: 'lev', name: 'Поднимающая веко', sub: 'держит веко открытым' }
];

/* ---------------- траектории ---------------- */
const P = (x = 0, y = 0, o = {}) => ({ x, y, z: 0, closed: 0, squeeze: 0, far: false, snap: false, hide: false, palm: false, ...o });
const SACC = [[-.8, .6], [.7, -.5], [.1, .8], [-.6, -.7], [.85, .2], [-.9, -.1], [.4, .65], [0, -.8], [-.35, .3], [.75, -.75]];
const PATHS = {
  center: () => P(),
  hor: t => P(Math.sin(TAU * t / 4) * 0.9, 0),
  ver: t => P(0, Math.sin(TAU * t / 4) * 0.9),
  diag1: t => { const s = Math.sin(TAU * t / 4) * 0.85; return P(s, s); },
  diag2: t => { const s = Math.sin(TAU * t / 4) * 0.85; return P(s, -s); },
  circle: t => { const d = Math.floor(t / 10) % 2 ? -1 : 1, a = (t % 10) / 5 * TAU * d; return P(Math.cos(a) * .85, Math.sin(a) * .85); },
  eight: t => { const a = TAU * t / 6; return P(Math.sin(a) * .9, Math.sin(2 * a) * .55); },
  square: t => {
    const C = [[-.8, .8], [.8, .8], [.8, -.8], [-.8, -.8]], k = Math.floor(t / 2) % 4, u = sstep(.15, .85, (t % 2) / 2), a = C[k], b = C[(k + 1) % 4];
    return P(lerp(a[0], b[0], u), lerp(a[1], b[1], u));
  },
  spiral: t => { const a = TAU * t / 3, r = .12 + .8 * (.5 - .5 * Math.cos(TAU * t / 18)); return P(Math.cos(a) * r, Math.sin(a) * r); },
  wave: t => { const ph = (t / 8) % 2, x = ph < 1 ? ph * 2 - 1 : 3 - ph * 2; return P(x * .9, Math.sin(TAU * t / 2.4) * .55); },
  sacc: t => { const p = SACC[Math.floor(t / 1.3) % SACC.length]; return P(p[0], p[1], { snap: true }); },
  near: t => P(0, -.05, { z: .5 - .5 * Math.cos(TAU * t / 7) }),
  conv: t => { const u = t % 7, z = u < 2.5 ? sstep(0, 2.5, u) : u < 4.5 ? 1 : 1 - sstep(4.5, 7, u); return P(0, -.08, { z }); },
  far: () => P(0, 0, { far: true, hide: true }),
  blink: t => { const ph = (t % .8) / .8; return P(0, 0, { closed: ph < .28 ? Math.sin(ph / .28 * Math.PI) : 0 }); },
  squeeze: t => { const u = t % 5, c = u < 2.5 ? sstep(0, .35, u) : 1 - sstep(2.5, 2.9, u); return P(0, 0, { closed: c, squeeze: c, hide: true }); },
  palm: () => P(0, 0, { closed: 1, hide: true, palm: true })
};

/* ---------------- данные: упражнения ---------------- */
const EX = [
  { id: 'blink', g: 'Разминка', name: 'Частое моргание', dur: 20, gl: 'lid', text: 'Легко и часто моргайте, не зажмуриваясь, 2–3 раза в секунду.', why: 'Обновляет слёзную плёнку, снимает сухость и резь после экрана. Работают круговая мышца глаза (смыкает веки) и мышца, поднимающая верхнее веко.' },
  { id: 'hor', g: 'Движения', name: 'Влево — вправо', dur: 30, T: 4, text: 'Голова неподвижна. Плавно ведите взгляд за точкой до крайних положений.', why: 'Горизонтальные мышцы: латеральная прямая отводит глаз к виску, медиальная — к носу. Пока одна сокращается, другая растягивается. Взгляд вправо = латеральная прямая правого глаза + медиальная прямая левого (закон Геринга).' },
  { id: 'ver', g: 'Движения', name: 'Вверх — вниз', dur: 30, T: 4, text: 'Ведите взгляд вверх и вниз, не поднимая и не опуская голову.', why: 'Вверх глаз поднимают верхняя прямая и нижняя косая, вниз — нижняя прямая и верхняя косая. Их антагонисты в это время растягиваются.' },
  { id: 'diag1', g: 'Движения', name: 'Диагональ ↗ ↙', dur: 24, T: 4, text: 'Вверх-вправо, затем вниз-влево.', why: 'Включаются одновременно горизонтальные и вертикальные мышцы. Косые мышцы сильнее всего работают как раз в диагональных положениях.' },
  { id: 'diag2', g: 'Движения', name: 'Диагональ ↖ ↘', dur: 24, T: 4, text: 'Вверх-влево, затем вниз-вправо.', why: 'Зеркальная диагональ: теперь в паре работают другие мышцы. Вместе две диагонали прорабатывают все шесть мышц.' },
  { id: 'circle', g: 'Движения', name: 'Круги', dur: 40, T: 5, text: 'Ведите взгляд по большому кругу. Каждые два круга направление меняется.', why: 'Мышцы сокращаются по очереди, по кругу — как стрелка часов обходит циферблат. Разминает и растягивает весь глазодвигательный аппарат.' },
  { id: 'eight', g: 'Движения', name: 'Восьмёрка', dur: 30, T: 6, text: 'Рисуйте взглядом лежащую восьмёрку — знак бесконечности.', why: 'Плавная смена направлений тренирует координацию мышц обоих глаз и следящие движения.' },
  { id: 'square', g: 'Движения', name: 'Квадрат', dur: 32, T: 8, text: 'Взгляд движется по сторонам квадрата и ненадолго замирает в углах.', why: 'Углы — крайние диагональные положения: мышцы-агонисты максимально сокращены, антагонисты максимально растянуты.' },
  { id: 'spiral', g: 'Движения', name: 'Спираль', dur: 36, T: 18, text: 'Круги то расширяются, то сужаются к центру.', why: 'Амплитуда меняется: мышцы работают во всём диапазоне — от малых движений до крайних положений.' },
  { id: 'wave', g: 'Движения', name: 'Змейка', dur: 32, T: 16, text: 'Взгляд волной скользит слева направо и обратно.', why: 'Горизонтальное ведение с вертикальными колебаниями: одновременно работают обе пары прямых мышц.' },
  { id: 'sacc', g: 'Движения', name: 'Прыжки взгляда', dur: 26, gl: 'sacc', text: 'Точка перескакивает. Переводите взгляд резко и точно, как при чтении.', why: 'Саккады — самые быстрые движения тела (до 500° в секунду). Тренируют точность перевода взгляда при чтении и работе с экраном.' },
  { id: 'near', g: 'Фокусировка', name: 'Близко — далеко', dur: 35, gl: 'depth', text: 'Точка подходит к лицу и уходит. Можно повторять с карандашом на вытянутой руке, держа его в фокусе.', why: 'Аккомодация: цилиарная мышца сокращается — хрусталик становится выпуклее для близи. Одновременно оба глаза сводятся (медиальные прямые) и сужаются зрачки — «триада близи».' },
  { id: 'conv', g: 'Фокусировка', name: 'Сведение к носу', dur: 35, gl: 'depth', text: 'Следите за точкой до переносицы, задержитесь 2 секунды, затем отпустите взгляд.', why: 'Тренирует конвергенцию — способность сводить глаза. Помогает при быстрой усталости от чтения. Обе медиальные прямые сокращены, латеральные растянуты.' },
  { id: 'far', g: 'Фокусировка', name: 'Взгляд вдаль', dur: 20, gl: 'far', text: 'Посмотрите в окно на предмет в 6 метрах и дальше. Правило 20-20-20: каждые 20 минут — 20 секунд вдаль.', why: 'Вдаль цилиарная мышца полностью расслабляется, хрусталик уплощается, оси глаз параллельны, медиальные прямые отдыхают. Лучший отдых после экрана.' },
  { id: 'squeeze', g: 'Расслабление', name: 'Зажмуривание', dur: 20, gl: 'lid', text: 'Крепко зажмурьтесь на 2–3 секунды, затем широко откройте глаза.', why: 'Круговая мышца глаза сильно сокращается, затем расслабляется: улучшается кровоток, оттекает слеза, снимается напряжение век.' },
  { id: 'palm', g: 'Расслабление', name: 'Пальминг', dur: 60, gl: 'lid', text: 'Согрейте ладони и накройте ими закрытые глаза, не надавливая. Дышите медленно.', why: 'Полная темнота и тепло. Наружные мышцы в покое, цилиарная расслаблена, зрачки расширяются. Под закрытыми веками глаза слегка уходят вверх — это феномен Белла.' }
];
EX.forEach(e => e.path = e.path || e.id);
const EXMAP = Object.fromEntries(EX.map(e => [e.id, e]));
const PROGS = [
  { id: 'full', name: 'Полный комплекс', items: ['blink', 'hor', 'ver', 'diag1', 'diag2', 'circle', 'eight', 'square', 'sacc', 'near', 'conv', 'far', 'squeeze', 'palm'].map(id => ({ id })) },
  { id: 'quick', name: 'Быстрая разминка', items: [['blink', 15], ['hor', 20], ['ver', 20], ['circle', 30], ['near', 21], ['palm', 30]].map(([id, dur]) => ({ id, dur })) },
  { id: 'office', name: 'Отдых от экрана', items: [['far', 20], ['blink', 15], ['eight', 24], ['near', 28], ['squeeze', 15], ['palm', 40]].map(([id, dur]) => ({ id, dur })) }
];
const PREP = 3;

/* ---------------- текстуры ---------------- */
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const irisTex = canvasTex(512, 512, (g, w) => {
  const c = w / 2, gr = g.createRadialGradient(c, c, 30, c, c, c);
  gr.addColorStop(0, '#3a3a22'); gr.addColorStop(.28, '#7a7a44'); gr.addColorStop(.45, '#4f8392'); gr.addColorStop(.85, '#365f70'); gr.addColorStop(.96, '#172830'); gr.addColorStop(1, '#0d1418');
  g.fillStyle = gr; g.fillRect(0, 0, w, w);
  for (let i = 0; i < 900; i++) {
    const a = rnd() * TAU, r0 = 55 + rnd() * 45, r1 = 140 + rnd() * 105, a2 = a + (rnd() - .5) * .1;
    g.strokeStyle = rnd() < .5 ? `rgba(215,230,205,${.06 + rnd() * .16})` : `rgba(15,30,36,${.1 + rnd() * .2})`;
    g.lineWidth = .6 + rnd() * 1.8; g.beginPath(); g.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0); g.lineTo(c + Math.cos(a2) * r1, c + Math.sin(a2) * r1); g.stroke();
  }
  g.strokeStyle = 'rgba(200,175,110,.35)'; g.lineWidth = 6; g.beginPath(); g.arc(c, c, 92, 0, TAU); g.stroke();
  g.strokeStyle = 'rgba(8,14,18,.9)'; g.lineWidth = 16; g.beginPath(); g.arc(c, c, c - 8, 0, TAU); g.stroke();
});
const scleraTex = canvasTex(1024, 512, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, '#f7f3ee'); gr.addColorStop(.5, '#efe5da'); gr.addColorStop(1, '#dfc6bb');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) {
    let x = rnd() * w, y = h * (.3 + rnd() * .3);
    g.strokeStyle = `rgba(185,40,40,${.12 + rnd() * .25})`; g.lineWidth = .7 + rnd() * 1.4; g.beginPath(); g.moveTo(x, y);
    const n = 6 + (rnd() * 10 | 0);
    for (let k = 0; k < n && y > h * .05; k++) { x += (rnd() - .5) * 30; y -= 6 + rnd() * 14; g.lineTo(x, y); }
    g.stroke();
  }
});
const fiberTex = canvasTex(64, 128, (g, w, h) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 2) { g.fillStyle = `rgba(0,0,0,${.05 + rnd() * .2})`; g.fillRect(0, y, w, 1); }
}, false);
fiberTex.wrapS = fiberTex.wrapT = THREE.RepeatWrapping;
const glowTex = canvasTex(128, 128, (g, w) => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.22, 'rgba(255,150,130,.6)'); r.addColorStop(1, 'rgba(255,90,78,0)');
  g.fillStyle = r; g.fillRect(0, 0, w, w);
});

/* ---------------- лента мышцы (переменное сечение) ---------------- */
const S = 44, R = 12;
const _T = new V3(), _N = new V3(), _B = new V3(), _r = new V3();
class Band {
  constructor(mat) {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(S * R * 3); this.col = new Float32Array(S * R * 3);
    const uv = new Float32Array(S * R * 2), idx = [];
    for (let i = 0; i < S; i++) for (let j = 0; j < R; j++) { const k = i * R + j; uv[k * 2] = i / (S - 1) * 3; uv[k * 2 + 1] = j / R; }
    for (let i = 0; i < S - 1; i++) for (let j = 0; j < R; j++) { const a = i * R + j, b = i * R + (j + 1) % R; idx.push(a, b, a + R, b, b + R, a + R); }
    g.setIndex(idx);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.geo = g; this.mesh = new THREE.Mesh(g, mat);
  }
  update(pts, prof, out, mc, tc) {
    const P = this.pos, C = this.col, o = { w: 0, h: 0, m: 1 };
    for (let i = 0; i < S; i++) {
      const p = pts[i], a = pts[i ? i - 1 : 0], b = pts[i < S - 1 ? i + 1 : S - 1];
      _T.subVectors(b, a).normalize();
      const d = p.length(); _r.copy(p).divideScalar(d || 1);
      _N.copy(out).lerp(_r, clamp((1.4 - d) / .35, 0, 1));
      _N.addScaledVector(_T, -_N.dot(_T)); if (_N.lengthSq() < 1e-6) _N.set(0, 1, 0); _N.normalize();
      _B.crossVectors(_T, _N);
      prof(i / (S - 1), o);
      const cr = lerp(tc.r, mc.r, o.m), cg = lerp(tc.g, mc.g, o.m), cb = lerp(tc.b, mc.b, o.m);
      for (let j = 0; j < R; j++) {
        const an = j / R * TAU, cs = Math.cos(an) * o.w, sn = Math.sin(an) * o.h, k = (i * R + j) * 3;
        P[k] = p.x + _B.x * cs + _N.x * sn; P[k + 1] = p.y + _B.y * cs + _N.y * sn; P[k + 2] = p.z + _B.z * cs + _N.z * sn;
        C[k] = cr; C[k + 1] = cg; C[k + 2] = cb;
      }
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true;
    this.geo.computeVertexNormals(); this.geo.boundingSphere = null;
  }
}

/* Огибание мышцей глазного яблока: от точки прикрепления по большому кругу,
   пока прямая к началу мышцы не станет касательной к сфере. */
function wrap(I, T, rad) {
  const pts = [], p = I.clone().normalize(), U = T.clone().normalize();
  const ax = new V3().crossVectors(p, U);
  if (ax.lengthSq() < 1e-8) return [p.multiplyScalar(rad)];
  ax.normalize();
  for (let k = 0; k < 80; k++) {
    const sp = p.clone().multiplyScalar(rad); pts.push(sp);
    if (T.clone().sub(sp).dot(p) >= 0) break;
    p.applyAxisAngle(ax, .06);
  }
  return pts;
}
const polyLen = a => { let L = 0; for (let i = 1; i < a.length; i++) L += a[i].distanceTo(a[i - 1]); return L; };

const C_N = new THREE.Color('#a9453b'), C_UP = new THREE.Color('#ff3424'), C_DN = new THREE.Color('#5d97ff'), C_T = new THREE.Color('#e8e0d2'), C_NERVE = new THREE.Color('#e3cd84');
const colorFor = (s, out) => s >= 0 ? out.copy(C_N).lerp(C_UP, s) : out.copy(C_N).lerp(C_DN, -s);

function muscleActs(yaw, pitch, n) {
  const h = clamp(-n * yaw / .7, -1, 1), v = clamp(pitch / .55, -1, 1), a = (h + 1) / 2;
  const r = {
    LR: Math.max(0, h), MR: Math.max(0, -h),
    SR: Math.max(0, v) * (.35 + .65 * a), IO: Math.max(0, v) * (.35 + .65 * (1 - a)),
    IR: Math.max(0, -v) * (.35 + .65 * a), SO: Math.max(0, -v) * (.35 + .65 * (1 - a))
  };
  const s = {}; for (const k of MUS) s[k] = clamp(r[k] - r[ANTAG[k]], -1, 1);
  return s;
}

/* ---------------- модель глаза с мышцами ---------------- */
class EyeRig {
  constructor(side, { face = false, anat = false } = {}) {
    const n = this.n = side === 'R' ? 1 : -1;   // знак носовой стороны по X
    this.root = new THREE.Group(); this.ball = new THREE.Group(); this.root.add(this.ball);
    this.face = face; this.showMuscles = true;

    this.scleraMat = new THREE.MeshStandardMaterial({ map: scleraTex, roughness: .35, transparent: true, opacity: 1 });
    const scl = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40, 0, TAU, .42, Math.PI - .42), this.scleraMat);
    scl.rotation.x = Math.PI / 2; this.ball.add(scl); this.sclera = scl;
    const iris = new THREE.Mesh(new THREE.CircleGeometry(.43, 64), new THREE.MeshStandardMaterial({ map: irisTex, roughness: .6 }));
    iris.position.z = .9; this.ball.add(iris);
    this.pupil = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: 0x050505 }));
    this.pupil.position.z = .903; this.ball.add(this.pupil);
    const cornea = new THREE.Mesh(new THREE.SphereGeometry(.5, 48, 16, 0, TAU, 0, 1.0),
      new THREE.MeshPhongMaterial({ color: 0xffffff, transparent: true, opacity: .16, shininess: 160, specular: 0xffffff, depthWrite: false }));
    cornea.rotation.x = Math.PI / 2; cornea.position.z = .643; this.ball.add(cornea); this.cornea = cornea;

    if (anat) {
      this.lens = new THREE.Mesh(new THREE.SphereGeometry(.34, 32, 16), new THREE.MeshPhysicalMaterial({ color: 0xd7ecff, transparent: true, opacity: .55, roughness: .1 }));
      this.lens.position.z = .7; this.ball.add(this.lens);
      this.cilMat = new THREE.MeshStandardMaterial({ color: 0xa9453b, roughness: .6 });
      const cil = new THREE.Mesh(new THREE.TorusGeometry(.42, .05, 12, 48), this.cilMat); cil.position.z = .72; this.ball.add(cil); this.cil = cil;
      const axisG = new THREE.BufferGeometry().setFromPoints([new V3(0, 0, 1.15), new V3(0, 0, 6)]);
      const axis = new THREE.Line(axisG, new THREE.LineDashedMaterial({ color: 0xff8a7f, dashSize: .15, gapSize: .1, transparent: true, opacity: .7 }));
      axis.computeLineDistances(); this.ball.add(axis);
    }

    const A = this.apex = new V3(.45 * n, .05, -3.6);
    const ad = (th, ux, uy) => { const l = Math.hypot(ux, uy), s = Math.sin(th * Math.PI / 180); return new V3(ux / l * s, uy / l * s, Math.cos(th * Math.PI / 180)); };
    const add = v => A.clone().add(v);
    this.defs = {
      SR: { ins: ad(66, -.2 * n, 1), org: add(new V3(-.04 * n, .24, 0)), out: new V3(0, 1, 0), rad: 1.05, kind: 'rect' },
      IR: { ins: ad(62, -.12 * n, -1), org: add(new V3(0, -.24, 0)), out: new V3(0, -1, 0), rad: 1.05, kind: 'rect' },
      MR: { ins: ad(57, n, 0), org: add(new V3(.24 * n, 0, 0)), out: new V3(n, 0, 0), rad: 1.05, kind: 'rect' },
      LR: { ins: ad(68, -n, 0), org: add(new V3(-.24 * n, 0, 0)), out: new V3(-n, 0, 0), rad: 1.05, kind: 'rect' },
      SO: { ins: new V3(-.5 * n, .74, -.45).normalize(), pul: new V3(1.0 * n, 1.02, .78), org: add(new V3(.22 * n, .34, .05)), out: new V3(.35 * n, 1, 0), rad: 1.0, kind: 'so', tf: .5 },
      IO: { ins: new V3(-.62 * n, -.45, -.5).normalize(), org: new V3(.92 * n, -1.1, .5), out: new V3(0, -1, 0), rad: 1.09, kind: 'io' }
    };
    this.bands = {}; this.mats = {}; this.len = {}; this.len0 = {};
    for (const k of MUS) {
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: fiberTex, roughness: .55, side: THREE.DoubleSide });
      this.mats[k] = m; const b = new Band(m); b.mesh.userData.k = k; this.bands[k] = b; this.root.add(b.mesh);
    }
    this.nerve = new Band(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, side: THREE.DoubleSide }));
    this.root.add(this.nerve.mesh);

    if (anat) {
      const Bc = new V3(-.35 * n, .15, .9), dir = A.clone().sub(Bc), h = dir.length(); dir.normalize();
      const cone = new THREE.ConeGeometry(1.75, h, 40, 1, true);
      const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), dir), mid = A.clone().add(Bc).multiplyScalar(.5);
      for (const mat of [new THREE.MeshBasicMaterial({ color: 0xcbb99c, wireframe: true, transparent: true, opacity: .07 }),
        new THREE.MeshStandardMaterial({ color: 0xcbb99c, transparent: true, opacity: .07, side: THREE.BackSide, depthWrite: false })]) {
        const o = new THREE.Mesh(cone, mat); o.quaternion.copy(q); o.position.copy(mid); this.root.add(o);
      }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.26, .045, 10, 32), new THREE.MeshStandardMaterial({ color: 0xe8e0d2, roughness: .6 }));
      ring.position.copy(A); this.root.add(ring);
      const tro = new THREE.Mesh(new THREE.TorusGeometry(.09, .035, 10, 24), new THREE.MeshStandardMaterial({ color: 0xd8e4e8, roughness: .5 }));
      tro.position.copy(this.defs.SO.pul); tro.rotation.y = Math.PI / 2; this.root.add(tro);
    }

    if (face) {
      const lm = new THREE.MeshStandardMaterial({ color: 0xbd8470, roughness: .7, side: THREE.DoubleSide });
      this.up = new THREE.Mesh(new THREE.SphereGeometry(1.06, 48, 20, 0, TAU, 0, Math.PI / 2), lm);
      this.lo = new THREE.Mesh(new THREE.SphereGeometry(1.05, 48, 20, 0, TAU, Math.PI / 2, Math.PI / 2), lm);
      this.root.add(this.up, this.lo);
    }

    this.computePaths();
    for (const k of MUS) this.len0[k] = this.len[k];
  }

  computePaths() {
    const q = this.ball.quaternion;
    for (const k of MUS) {
      const d = this.defs[k], I = d.ins.clone().applyQuaternion(q);
      let raw;
      if (d.kind === 'so') { const w = wrap(I, d.pul, d.rad); raw = [...w, d.pul, d.org]; d.tf = polyLen([...w, d.pul]) / polyLen(raw); }
      else raw = [...wrap(I, d.org, d.rad), d.org];
      this.len[k] = polyLen(raw);
      d.pts = new THREE.CatmullRomCurve3(raw, false, 'centripetal').getSpacedPoints(S - 1);
    }
    const ex = new V3(.22 * this.n, 0, -.975).normalize().applyQuaternion(q);
    this.nervePts = new THREE.CatmullRomCurve3([ex.clone(), ex.clone().multiplyScalar(1.6), this.apex.clone()], false, 'centripetal').getSpacedPoints(S - 1);
  }

  profile(k, s) {
    const d = this.defs[k];
    if (d.kind === 'rect') return (t, o) => {
      const belly = sstep(.08, .32, t) * (1 - .55 * sstep(.72, 1, t));
      o.w = lerp(.29, .11, sstep(.35, 1, t)); o.h = .022 + .085 * (1 + .5 * s) * belly; o.m = sstep(.06, .2, t) * (1 - .6 * sstep(.92, 1, t));
    };
    if (d.kind === 'so') return (t, o) => {
      const tf = d.tf;
      if (t < tf) { o.w = lerp(.15, .045, sstep(0, tf * .45, t)); o.h = .018; o.m = 0; }
      else { const u = (t - tf) / (1 - tf); o.w = .06 + .03 * Math.sin(Math.PI * u); o.h = .03 + .05 * (1 + .5 * s) * Math.sin(Math.PI * Math.min(1, u * 1.2)); o.m = sstep(0, .08, u) * (1 - .5 * sstep(.9, 1, u)); }
    };
    return (t, o) => { o.w = lerp(.15, .09, t); o.h = .02 + .06 * (1 + .5 * s) * sstep(.05, .25, t) * (1 - .4 * sstep(.85, 1, t)); o.m = sstep(.03, .12, t); };
  }

  update(st) {
    this.ball.rotation.set(-st.pitch, st.yaw, 0, 'YXZ');
    this.pupil.scale.setScalar(st.pupil);
    if (this.lens) {
      this.lens.scale.set(1, 1, .42 + .22 * st.acc);
      this.cilMat.color.copy(C_N).lerp(C_UP, st.acc);
    }
    if (this.face) {
      const pn = st.pitch;
      this.up.rotation.x = lerp(-.55 - pn * .7, .18 + st.squeeze * .08, st.closed);
      this.lo.rotation.x = lerp(.55 - pn * .3, .14 - st.squeeze * .06, st.closed);
    }
    const vis = this.showMuscles;
    for (const k of MUS) this.bands[k].mesh.visible = vis;
    this.nerve.mesh.visible = vis;
    if (!vis) return;
    this.computePaths();
    const c = new THREE.Color();
    for (const k of MUS) {
      const s = st.acts[k], d = this.defs[k], m = this.mats[k];
      colorFor(s, c);
      this.bands[k].update(d.pts, this.profile(k, s), d.out, c, C_T);
      if (st.sel === k) { const p = .35 + .3 * Math.sin(st.time * 6); m.emissive.setRGB(p, p * .8, p * .6); }
      else m.emissive.setRGB(Math.max(0, s) * .28, 0, 0);
    }
    this.nerve.update(this.nervePts, (t, o) => { o.w = o.h = .13; o.m = 1; }, new V3(0, 1, 0), C_NERVE, C_NERVE);
  }
}

/* ---------------- общие функции сцены ---------------- */
function lights(scene) {
  scene.add(new THREE.HemisphereLight(0xfff4ea, 0x2a1d1a, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(3, 5, 10); scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fc3ff, .9); rim.position.set(-6, 2, -6); scene.add(rim);
}
function makeRenderer(canvas) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true });
  r.setPixelRatio(Math.min(devicePixelRatio, 2)); return r;
}

/* ---------------- сцена «лицо» ---------------- */
const face = {};
const anat = {};

function initFace() {
  const cv = $('#faceCv');
  face.r = makeRenderer(cv);
  const scene = face.scene = new THREE.Scene(); scene.background = new THREE.Color('#0e1013');
  face.cam = new THREE.PerspectiveCamera(32, 1, .1, 500);
  lights(scene);
  const EX_X = 2.15;
  face.rigs = { R: new EyeRig('R', { face: true }), L: new EyeRig('L', { face: true }) };
  face.rigs.R.root.position.set(-EX_X, 0, 0); face.rigs.L.root.position.set(EX_X, 0, 0);
  scene.add(face.rigs.R.root, face.rigs.L.root);

  // кожа вокруг глаз с прорезями век
  const W = 5.2, H = 3, CY = .35;
  const sh = new THREE.Shape(); sh.absellipse(0, CY, W, H, 0, TAU, false, 0);
  for (const ex of [-EX_X, EX_X]) {
    const h = new THREE.Path(); h.moveTo(ex - .96, 0);
    h.bezierCurveTo(ex - .55, .82, ex + .5, .84, ex + .96, .04);
    h.bezierCurveTo(ex + .5, -.62, ex - .5, -.64, ex - .96, 0);
    sh.holes.push(h);
  }
  const fg = new THREE.ShapeGeometry(sh, 48), pa = fg.attributes.position, ua = fg.attributes.uv;
  for (let i = 0; i < pa.count; i++) ua.setXY(i, (pa.getX(i) + W) / (2 * W), (pa.getY(i) - CY + H) / (2 * H));
  const skin = canvasTex(512, 296, (g, w, h) => {
    g.fillStyle = '#c8937d'; g.fillRect(0, 0, w, h);
    for (const u of [(-EX_X + W) / (2 * W), (EX_X + W) / (2 * W)]) {
      const x = u * w, y = (1 - (0 - CY + H) / (2 * H)) * h, r = g.createRadialGradient(x, y, 10, x, y, 80);
      r.addColorStop(0, 'rgba(110,60,50,.55)'); r.addColorStop(1, 'rgba(110,60,50,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h);
    }
  });
  const alpha = canvasTex(256, 256, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, w * .2, w / 2, w / 2, w / 2);
    r.addColorStop(0, '#fff'); r.addColorStop(.75, '#fff'); r.addColorStop(1, '#000'); g.fillStyle = r; g.fillRect(0, 0, w, w);
  }, false);
  face.skin = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ map: skin, alphaMap: alpha, transparent: true, roughness: .75 }));
  face.skin.position.z = .62; scene.add(face.skin);

  // брови
  face.brows = new THREE.Group(); scene.add(face.brows);
  const browMat = new THREE.MeshStandardMaterial({ color: 0x3a2a22, roughness: .9 });
  for (const ex of [-EX_X, EX_X]) {
    const ns = ex < 0 ? 1 : -1;
    const curve = new THREE.CatmullRomCurve3([new V3(-ns * 1.1, -.15, 0), new V3(-ns * .3, .12, .08), new V3(ns * .85, -.02, .05)]);
    const b = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, .08, 8), browMat);
    b.position.set(ex, 1.3, .78); b.scale.y = .55; face.brows.add(b);
  }

  // цель
  face.target = new THREE.Group();
  face.target.add(new THREE.Mesh(new THREE.SphereGeometry(.17, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff6ee })));
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.scale.setScalar(1.5); face.target.add(glow); face.glow = glow;
  scene.add(face.target);

  const TN = 40; face.trailN = TN;
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TN * 3), 3));
  const tc = new Float32Array(TN * 3); for (let i = 0; i < TN; i++) { const a = 1 - i / TN; tc[i * 3] = a; tc[i * 3 + 1] = a * .45; tc[i * 3 + 2] = a * .4; }
  tg.setAttribute('color', new THREE.BufferAttribute(tc, 3));
  face.trail = new THREE.Line(tg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: .8, blending: THREE.AdditiveBlending }));
  face.trail.frustumCulled = false; scene.add(face.trail);

  face.rays = ['R', 'L'].map(() => {
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new V3(), new V3()]), new THREE.LineBasicMaterial({ color: 0xff8a7f, transparent: true, opacity: .4 }));
    l.frustumCulled = false; scene.add(l); return l;
  });

  const ro = new ResizeObserver(resizeFace); ro.observe(cv);
  resizeFace();

  // мышь: глаза следят за курсором в свободном режиме
  face.pointer = null;
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new V3(0, 0, 1), -5), hit = new V3();
  cv.addEventListener('pointermove', e => {
    const b = cv.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1), face.cam);
    if (ray.ray.intersectPlane(plane, hit)) face.pointer = { x: clamp(hit.x / face.hw, -1.2, 1.2), y: clamp(hit.y / face.hh, -1.2, 1.2), t: performance.now() };
  });
}

function resizeFace() {
  const cv = face.r.domElement, w = cv.clientWidth, h = cv.clientHeight;
  if (!w || !h) return;
  face.r.setSize(w, h, false);
  const cam = face.cam; cam.aspect = w / h;
  const t = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
  const z = Math.max(16, 5.6 / (t * cam.aspect) + .6);
  face.camZ = z; placeFaceCam(); cam.updateProjectionMatrix();
  const dist = z - 5;
  face.hh = t * dist * .62; face.hw = Math.min(t * dist * cam.aspect * .82, 6.2);
}
// в режиме «мышцы на лице» камера поднимается и смотрит сверху-сбоку, чтобы были видны мышцы за глазами
function placeFaceCam() {
  const k = sstep(0, 1, face.xk || 0), z = face.camZ;
  face.cam.position.set(lerp(0, -3.2, k), lerp(.9, 6.5, k), lerp(z, z * .8, k));
  face.cam.lookAt(0, lerp(.1, -.4, k), lerp(0, -1.4, k));
}

/* ---------------- сцена «анатомия» ---------------- */
const VIEWS = { oblique: [-9.4, 4.2, 6.0], front: [.4, .6, 12], side: [-12.6, .6, -1.25], top: [.15, 12.6, -.9] };
function initAnat() {
  const cv = $('#anatCv');
  anat.r = makeRenderer(cv);
  const scene = anat.scene = new THREE.Scene(); scene.background = new THREE.Color('#0b0d10');
  anat.cam = new THREE.PerspectiveCamera(30, 1, .1, 100);
  anat.cam.position.set(...VIEWS.oblique);
  lights(scene);
  anat.rig = new EyeRig('R', { anat: true }); scene.add(anat.rig.root);
  anat.ctl = new OrbitControls(anat.cam, cv);
  anat.ctl.target.set(.15, 0, -1.25); anat.ctl.enableDamping = true; anat.ctl.minDistance = 3; anat.ctl.maxDistance = 22; anat.ctl.update();
  const ro = new ResizeObserver(resizeAnat); ro.observe(cv); resizeAnat();

  // клик по мышце
  const ray = new THREE.Raycaster(); let down = null;
  cv.addEventListener('pointerdown', e => down = [e.clientX, e.clientY]);
  cv.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
    const b = cv.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1), anat.cam);
    const hits = ray.intersectObjects(MUS.map(k => anat.rig.bands[k].mesh));
    selectMuscle(hits.length ? hits[0].object.userData.k : null);
  });

  // подписи
  const L = $('#labels'), rig = anat.rig;
  const wp = o => () => o.getWorldPosition(new V3());
  anat.labels = [
    ...MUS.map(k => ({ k, txt: MINFO[k].name, get: () => rig.defs[k].pts[Math.round(S * (k === 'SO' ? .75 : .45))] })),
    { txt: 'Зрительный нерв', get: () => rig.nervePts[Math.round(S * .6)] },
    { txt: 'Блок (трохлея)', get: () => rig.defs.SO.pul },
    { txt: 'Кольцо Цинна', get: () => rig.apex },
    { txt: 'Хрусталик', get: wp(rig.lens) },
    { txt: 'Роговица', get: wp(rig.cornea) }
  ];
  for (const l of anat.labels) {
    l.el = document.createElement('div'); l.el.className = 'lb' + (l.k ? '' : ' st'); l.el.textContent = l.txt;
    if (l.k) l.el.addEventListener('click', () => selectMuscle(sel === l.k ? null : l.k));
    L.appendChild(l.el);
  }
}
function resizeAnat() {
  const cv = anat.r.domElement, w = cv.clientWidth, h = cv.clientHeight;
  if (!w || !h) return;
  anat.r.setSize(w, h, false); anat.cam.aspect = w / h; anat.cam.updateProjectionMatrix();
}
function setView(v) {
  const p = VIEWS[v]; if (!p) return;
  const from = anat.cam.position.clone(), to = new V3(...p), t0 = performance.now();
  anat.tween = now => { const u = sstep(0, 1, (now - t0) / 600); anat.cam.position.lerpVectors(from, to, u); if (u >= 1) anat.tween = null; };
}

/* ---------------- UI ---------------- */
function glyph(ex) {
  if (ex.gl === 'lid') return '<svg viewBox="0 0 40 40"><path d="M8 18c6 8 18 8 24 0"/><path d="M12 24l-2 4M20 26v4M28 24l2 4"/></svg>';
  if (ex.gl === 'depth') return '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="3"/><circle cx="20" cy="20" r="9" opacity=".6"/><circle cx="20" cy="20" r="15" opacity=".3"/></svg>';
  if (ex.gl === 'far') return '<svg viewBox="0 0 40 40"><path d="M6 28h28"/><path d="M10 28l8-12 5 7 4-4 7 9"/></svg>';
  const fn = PATHS[ex.path]; let d = '';
  if (ex.gl === 'sacc') SACC.forEach((p, i) => d += (i ? 'L' : 'M') + (20 + p[0] * 14).toFixed(1) + ' ' + (20 - p[1] * 14).toFixed(1));
  else for (let i = 0; i <= 140; i++) { const p = fn(i / 140 * ex.T); d += (i ? 'L' : 'M') + (20 + p.x * 15).toFixed(1) + ' ' + (20 - p.y * 15).toFixed(1); }
  return `<svg viewBox="0 0 40 40"><path d="${d}"/></svg>`;
}
const fmt = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const progDur = p => p.items.reduce((a, it) => a + (it.dur || EXMAP[it.id].dur) + PREP, 0);

function buildSide() {
  let h = '<h3>Комплексы</h3>';
  h += PROGS.map(p => `<button class="pg" data-prog="${p.id}"><span><b>${p.name}</b><small>${p.items.length} упр. · ${Math.round(progDur(p) / 60)} мин</small></span></button>`).join('');
  const groups = [...new Set(EX.map(e => e.g))];
  for (const g of groups) {
    h += `<h3>${g}</h3>`;
    h += EX.filter(e => e.g === g).map(e => `<button class="ex" data-ex="${e.id}">${glyph(e)}<span><b>${e.name}</b><small>${e.dur} с</small></span></button>`).join('');
  }
  $('#side').innerHTML = h;
}
buildSide();

function buildBars() {
  let h = '<div class="bh"><span>Мышца</span><span>Правый</span><span>Левый</span><span>Длина</span></div>';
  h += MUS.map(k => `<button class="br" data-k="${k}"><span class="bn">${MINFO[k].name}<small>${MINFO[k].n}</small></span><span class="bt" id="bR${k}"><i class="n"></i><i class="p"></i></span><span class="bt" id="bL${k}"><i class="n"></i><i class="p"></i></span><span class="bl" id="len${k}">0%</span></button>`).join('');
  h += '<div class="sep"></div>';
  h += EXTRA.map(x => `<div class="br" style="cursor:default"><span class="bn">${x.name}<small>${x.sub}</small></span><span class="bt one" id="bR${x.k}"><i class="p"></i></span><span class="bt one" id="bL${x.k}"><i class="p"></i></span><span class="bl" id="len${x.k}"></span></div>`).join('');
  $('#bars').innerHTML = h;
  const q = id => { const e = document.getElementById(id); return e ? [e.querySelector('.n'), e.querySelector('.p')] : null; };
  bars.els = {};
  for (const k of [...MUS, ...EXTRA.map(x => x.k)]) bars.els[k] = { R: q('bR' + k), L: q('bL' + k), len: document.getElementById('len' + k) };
}
const bars = {}; buildBars();

let sel = null, cardTab = 'ex';
function selectMuscle(k) {
  sel = k;
  document.querySelectorAll('.br[data-k]').forEach(b => b.classList.toggle('sel', b.dataset.k === k));
  anat.labels?.forEach(l => l.el.classList.toggle('sel', !!k && l.k === k));
  if (k) cardTab = 'mus'; else if (cardTab === 'mus') cardTab = run.ex ? 'ex' : 'how';
  renderCard();
}
function renderCard() {
  const tabs = [['ex', 'Упражнение'], ['how', 'Как держится глаз']];
  if (sel) tabs.push(['mus', MINFO[sel].name]);
  let h = '<div class="tabs">' + tabs.map(([k, t]) => `<button data-tab="${k}" class="${cardTab === k ? 'on' : ''}">${t}</button>`).join('') + '</div>';
  if (cardTab === 'mus' && sel) {
    const m = MINFO[sel];
    h += `<h4>${m.name} мышца</h4><dl><dt>Что делает</dt><dd>${m.act}</dd><dt>Начало</dt><dd>${m.origin}</dd><dt>Прикрепление</dt><dd>${m.ins}</dd><dt>Иннервация</dt><dd>${m.nerve}</dd></dl>`;
  } else if (cardTab === 'ex') {
    const ex = run.ex;
    h += ex ? `<h4>${ex.name}</h4><p>${ex.text}</p><p>${ex.why}</p>` :
      '<h4>Выберите упражнение</h4><p>Здесь появится описание: что делать и какие мышцы работают. Нажмите на мышцу в таблице или на 3D-модели, чтобы узнать о ней подробнее.</p>';
  } else {
    h += `<h4>Как глаз закреплён и двигается</h4>
<p>Глазное яблоко лежит в костной глазнице, как в чаше, на подушке из жировой клетчатки. Его облегает тенонова капсула — гладкая оболочка, в которой глаз вращается почти без трения, а снизу поддерживает связка Локвуда, как гамак. Сзади выходит зрительный нерв с небольшим запасом длины.</p>
<p>Глаз поворачивают шесть наружных мышц. Четыре прямые начинаются от общего сухожильного кольца (кольца Цинна) у вершины глазницы и плоскими сухожилиями крепятся к склере впереди экватора. Две косые подходят сбоку: верхняя — через хрящевой блок у переносицы, нижняя — от дна глазницы; обе крепятся позади экватора.</p>
<p>Сокращаясь, мышца укорачивается и тянет точку крепления к себе — глаз поворачивается. Мышца-антагонист при этом расслабляется и растягивается (закон Шеррингтона). Оба глаза получают одинаковую команду на парные мышцы (закон Геринга), поэтому двигаются согласованно.</p>
<p>Внутри глаза работает цилиарная мышца: сокращаясь, она ослабляет натяжение связок хрусталика, и он становится выпуклее — так глаз фокусируется на близком.</p>
<p>Иннервация: латеральная прямая — VI нерв, верхняя косая — IV нерв, остальные четыре — III нерв.</p>`;
  }
  $('#card').innerHTML = h;
}
$('#card').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { cardTab = b.dataset.tab; renderCard(); } });
$('#bars').addEventListener('click', e => { const b = e.target.closest('.br[data-k]'); if (b) selectMuscle(sel === b.dataset.k ? null : b.dataset.k); });
$('#views').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) setView(b.dataset.view); });

/* голос и звук */
let audio;
function beep(f = 660, d = .12) {
  try {
    audio = audio || new AudioContext();
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = f; g.gain.setValueAtTime(.0001, audio.currentTime); g.gain.exponentialRampToValueAtTime(.12, audio.currentTime + .02); g.gain.exponentialRampToValueAtTime(.0001, audio.currentTime + d);
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + d + .02);
  } catch {}
}
function say(text) {
  if (!cfg.voice || !('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = 'ru-RU'; u.rate = 1.03;
    const v = speechSynthesis.getVoices().find(v => v.lang && v.lang.toLowerCase().startsWith('ru')); if (v) u.voice = v;
    speechSynthesis.speak(u);
  } catch {}
}

/* ---------------- управление тренировкой ---------------- */
const run = { active: false, paused: false, queue: [], qi: 0, t: 0, ex: null, dur: 0, prog: null };
function start(items, prog) {
  Object.assign(run, { active: true, paused: false, queue: items, qi: 0, prog, done: false });
  $('#welcome').hidden = true;
  document.querySelectorAll('.pg').forEach(b => b.classList.toggle('on', !!prog && b.dataset.prog === prog.id));
  beginEx();
}
function beginEx() {
  const it = run.queue[run.qi];
  run.ex = EXMAP[it.id]; run.dur = it.dur || run.ex.dur; run.t = 0; face.trailReset = true;
  $('#exGroup').textContent = run.prog ? `${run.prog.name} · ${run.ex.g}` : run.ex.g;
  $('#exName').textContent = run.ex.name;
  $('#exText').textContent = run.ex.text;
  $('#step').textContent = run.queue.length > 1 ? `${run.qi + 1} из ${run.queue.length}` : '';
  document.querySelectorAll('.ex').forEach(b => b.classList.toggle('on', b.dataset.ex === run.ex.id));
  if (!sel) cardTab = 'ex';
  renderCard(); setPlayIcon();
  say(run.ex.name + '. ' + run.ex.text);
}
function next(d) {
  if (!run.active) return;
  const ni = run.qi + d;
  if (ni < 0) { run.t = 0; return; }
  if (ni >= run.queue.length) return finish();
  run.qi = ni; beep(d > 0 ? 720 : 520); beginEx();
}
function finish() {
  run.active = false; run.ex = null;
  $('#exGroup').textContent = 'Готово';
  $('#exName').textContent = run.prog ? `${run.prog.name} завершён` : 'Упражнение завершено';
  $('#exText').textContent = 'Поморгайте и посмотрите вдаль. Повторяйте гимнастику 2–3 раза в день или каждые 40–60 минут работы за экраном.';
  $('#step').textContent = '';
  document.querySelectorAll('.ex,.pg').forEach(b => b.classList.remove('on'));
  $('#welcome').hidden = false; beep(880, .25);
  say('Готово. Отличная работа!'); setPlayIcon(); renderCard();
}
function stop() {
  run.active = false; run.ex = null; speechSynthesis?.cancel?.();
  $('#exGroup').textContent = 'Свободный режим'; $('#exName').textContent = 'Глаза следят за курсором';
  $('#exText').textContent = 'Выберите упражнение или комплекс. Держите голову неподвижно, двигайте только глазами.';
  $('#step').textContent = ''; $('#welcome').hidden = false;
  document.querySelectorAll('.ex,.pg').forEach(b => b.classList.remove('on')); setPlayIcon(); renderCard();
}
function togglePlay() {
  if (!run.active) { start(PROGS[0].items, PROGS[0]); return; }
  run.paused = !run.paused; setPlayIcon();
  if (run.paused) speechSynthesis?.cancel?.();
}
function setPlayIcon() {
  const playing = run.active && !run.paused;
  $('#playIco').innerHTML = playing ? '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>' : '<path d="M8 5v14l11-7z"/>';
  $('#bPlay').setAttribute('aria-label', playing ? 'Пауза' : 'Старт');
  for (const id of ['#bPrev', '#bNext', '#bStop']) $(id).disabled = !run.active;
}

document.addEventListener('click', e => {
  const p = e.target.closest('[data-prog]'); if (p) { const pr = PROGS.find(x => x.id === p.dataset.prog); start(pr.items, pr); return; }
  const x = e.target.closest('[data-ex]'); if (x) start([{ id: x.dataset.ex }], null);
});
$('#bPlay').onclick = togglePlay; $('#bNext').onclick = () => next(1); $('#bPrev').onclick = () => next(-1); $('#bStop').onclick = stop;

function bindToggle(id, key, after) {
  const b = $(id); b.setAttribute('aria-pressed', cfg[key]);
  b.onclick = () => { cfg[key] = !cfg[key]; store.set(key, cfg[key]); b.setAttribute('aria-pressed', cfg[key]); after && after(); };
}
bindToggle('#tVoice', 'voice', () => { if (!cfg.voice) speechSynthesis?.cancel?.(); });
bindToggle('#tXray', 'xray');
bindToggle('#tRays', 'rays');
bindToggle('#tLabels', 'labels');
let focusMode = false;
function toggleFocus() {
  focusMode = !focusMode; document.body.classList.toggle('focus', focusMode); $('#tFocus').setAttribute('aria-pressed', focusMode);
  if (focusMode) $('#stage').scrollIntoView({ block: 'start' });
}
$('#tFocus').onclick = toggleFocus;
const speedSeg = $('#speed');
const markSpeed = () => speedSeg.querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.v === cfg.speed));
speedSeg.onclick = e => { const b = e.target.closest('button'); if (!b) return; cfg.speed = +b.dataset.v; store.set('speed', cfg.speed); markSpeed(); };
markSpeed();
const opac = $('#opac'); opac.value = cfg.opacity;
opac.oninput = () => { cfg.opacity = +opac.value; store.set('opacity', cfg.opacity); };

document.addEventListener('keydown', e => {
  if (e.target.closest('input')) return;
  if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
  else if (e.key === 'ArrowRight') next(1);
  else if (e.key === 'ArrowLeft') next(-1);
  else if (e.key === 'f' || e.key === 'F' || e.key === 'а' || e.key === 'А') toggleFocus();
  else if (e.key === 'Escape') { if (focusMode) toggleFocus(); else if (sel) selectMuscle(null); }
});
renderCard(); setPlayIcon();

/* ---------------- цикл анимации ---------------- */
const st = { R: { yaw: 0, pitch: 0, acts: muscleActs(0, 0, 1) }, L: { yaw: 0, pitch: 0, acts: muscleActs(0, 0, -1) }, closed: 0, squeeze: 0, acc: .45, pupil: .17 };
const tgt = new V3(0, 0, 5);
const wander = { x: 0, y: 0, next: 0 };
let last = performance.now(), uiTick = 0, lastBreath = '';

function idleTarget(now) {
  if (face.pointer && now - face.pointer.t < 4000) return P(face.pointer.x, face.pointer.y, { hide: true });
  if (now > wander.next) { wander.x = (Math.random() - .5) * .7; wander.y = (Math.random() - .5) * .5; wander.next = now + 1200 + Math.random() * 2200; }
  return P(wander.x, wander.y, { hide: true, snap: true });
}
function targetWorld(p, out) {
  if (p.far) return out.set(0, 0, 400);
  const k = 1 - p.z * .85;
  return out.set(p.x * face.hw * k, p.y * face.hh * k, lerp(5, 1.9, p.z));
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!face.rigs || !anat.labels) return;
  const dt = Math.min(.05, (now - last) / 1000); last = now;

  let p, phase = 'idle';
  if (run.active) {
    if (!run.paused) run.t += dt;
    if (run.t >= PREP + run.dur) next(1);
  }
  if (run.active) {
    const fn = PATHS[run.ex.path];
    if (run.t < PREP) { p = { ...fn(0), closed: 0, squeeze: 0, palm: false }; phase = 'prep'; }
    else { p = fn((run.t - PREP) * cfg.speed); phase = 'go'; }
  } else p = idleTarget(now);
  targetWorld(p, tgt);

  // взгляд каждого глаза
  for (const side of ['R', 'L']) {
    const rig = face.rigs[side], e = st[side];
    let yaw = 0, pitch = 0;
    if (!p.far) {
      const dx = tgt.x - rig.root.position.x, dy = tgt.y - rig.root.position.y, dz = tgt.z;
      yaw = Math.atan2(dx, dz); pitch = Math.atan2(dy, Math.hypot(dx, dz));
    }
    const shut = p.palm ? 1 : p.squeeze;
    if (shut > 0) { yaw = lerp(yaw, 0, shut); pitch = lerp(pitch, .28, shut); }
    yaw = clamp(yaw, -.85, .85); pitch = clamp(pitch, -.62, .62);
    const k = p.snap ? 40 : phase === 'idle' ? 14 : 11, a = 1 - Math.exp(-k * dt);
    e.yaw += (yaw - e.yaw) * a; e.pitch += (pitch - e.pitch) * a;
    e.acts = muscleActs(e.yaw, e.pitch, rig.n);
  }
  st.closed += (p.closed - st.closed) * (1 - Math.exp(-30 * dt));
  st.squeeze += (p.squeeze - st.squeeze) * (1 - Math.exp(-12 * dt));
  const dist = p.far ? 100 : tgt.length();
  const acc = clamp((7.5 - dist) / 5.2, 0, 1);
  st.acc += (acc - st.acc) * (1 - Math.exp(-4 * dt));
  const pup = p.palm ? .24 : lerp(.21, .1, st.acc);
  st.pupil += (pup - st.pupil) * (1 - Math.exp(-3 * dt));

  // обновление моделей
  const common = { closed: st.closed, squeeze: st.squeeze, acc: st.acc, pupil: st.pupil, sel, time: now / 1000 };
  const xr = cfg.xray;
  face.xk = (face.xk || 0) + ((xr ? 1 : 0) - (face.xk || 0)) * (1 - Math.exp(-3 * dt));
  placeFaceCam();
  for (const side of ['R', 'L']) {
    const rig = face.rigs[side];
    rig.showMuscles = xr; rig.scleraMat.opacity = xr ? .5 : 1; rig.up.visible = rig.lo.visible = !xr;
    rig.update({ ...common, ...st[side] });
  }
  face.skin.visible = !xr; face.brows.visible = !xr;
  face.brows.position.y = -.14 * st.squeeze;
  anat.rig.scleraMat.opacity = cfg.opacity;
  anat.rig.update({ ...common, ...st.R });

  // цель, след, линии взгляда
  const showT = phase !== 'idle' && !p.hide;
  face.target.visible = showT;
  face.target.position.copy(tgt);
  face.target.scale.setScalar((1 + p.z * .5) * (phase === 'prep' ? 1 + .25 * Math.sin(now / 150) : 1));
  const tp = face.trail.geometry.attributes.position, arr = tp.array, N = face.trailN;
  if (face.trailReset || p.snap) { for (let i = 0; i < N; i++) { arr[i * 3] = tgt.x; arr[i * 3 + 1] = tgt.y; arr[i * 3 + 2] = tgt.z; } face.trailReset = false; }
  else { arr.copyWithin(3, 0, (N - 1) * 3); arr[0] = tgt.x; arr[1] = tgt.y; arr[2] = tgt.z; }
  tp.needsUpdate = true; face.trail.visible = showT;
  ['R', 'L'].forEach((side, i) => {
    const rig = face.rigs[side], ln = face.rays[i], pa = ln.geometry.attributes.position;
    const fwd = new V3(0, 0, 1).applyEuler(rig.ball.rotation), o = rig.root.position.clone().addScaledVector(fwd, 1.15);
    const end = p.far ? o.clone().addScaledVector(fwd, 40) : tgt;
    pa.setXYZ(0, o.x, o.y, o.z); pa.setXYZ(1, end.x, end.y, end.z); pa.needsUpdate = true;
    ln.visible = cfg.rays && st.closed < .5 && (showT || p.far);
  });

  // HUD
  const mid = $('#mid');
  let key = '', mh = '';
  if (run.paused) { key = 'pause'; mh = '<span style="font-size:.5em">Пауза</span><small>пробел — продолжить</small>'; }
  else if (phase === 'prep') { const n = Math.ceil(PREP - run.t); key = 'prep' + n; mh = `${n}<small>Приготовьтесь: ${run.ex.name.toLowerCase()}</small>`; }
  else if (phase === 'go' && p.palm) {
    const b = ((run.t - PREP) % 10) < 4 ? 'Вдох' : 'Выдох';
    if (mid.dataset.k !== 'palm') { mid.innerHTML = '<span class="breath"></span><span style="font-size:.5em"></span>'; mid.dataset.k = 'palm'; }
    if (b !== lastBreath) { lastBreath = b; mid.firstElementChild.style.transform = `scale(${b === 'Вдох' ? 1 : .6})`; mid.lastElementChild.textContent = b; }
    key = 'palm';
  }
  else if (phase === 'go' && p.far) { key = 'far'; mh = '<span style="font-size:.5em">Смотрите вдаль</span><small>в окно, на предмет в 6 м и дальше</small>'; }
  if (key !== 'palm') lastBreath = '';
  if (key !== 'palm' && mid.dataset.k !== key) { mid.innerHTML = mh; mid.dataset.k = key; }
  if (run.active) {
    const el = Math.max(0, run.t - PREP);
    $('#barFill').style.width = (el / run.dur * 100).toFixed(2) + '%';
    $('#time').textContent = `${fmt(el)} / ${fmt(run.dur)}`;
  } else { $('#barFill').style.width = '0%'; $('#time').textContent = '—'; }

  uiTick += dt;
  if (uiTick > .06) { uiTick = 0; updateBars(); updateWorking(phase); }

  // подписи анатомии
  if (anat.tween) anat.tween(now);
  anat.ctl.update();
  const cv = anat.r.domElement, w = cv.clientWidth, h = cv.clientHeight, v = new V3();
  for (const l of anat.labels) {
    if (!cfg.labels) { l.el.style.display = 'none'; continue; }
    v.copy(l.get()).project(anat.cam);
    const on = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05;
    l.el.style.display = on ? '' : 'none';
    if (on) l.el.style.transform = `translate(${((v.x + 1) / 2 * w + 6).toFixed(0)}px,${((1 - v.y) / 2 * h - 10).toFixed(0)}px)`;
  }

  face.r.render(face.scene, face.cam);
  anat.r.render(anat.scene, anat.cam);
}

function setBar(pair, s) {
  if (!pair) return;
  const [n, p] = pair;
  if (n) n.style.transform = `scaleX(${Math.max(0, -s).toFixed(3)})`;
  p.style.transform = `scaleX(${Math.max(0, s).toFixed(3)})`;
}
function updateBars() {
  for (const k of MUS) {
    setBar(bars.els[k].R, st.R.acts[k]); setBar(bars.els[k].L, st.L.acts[k]);
    const d = (anat.rig.len[k] / anat.rig.len0[k] - 1) * 100;
    bars.els[k].len.textContent = (d > .5 ? '+' : d < -.5 ? '−' : '') + Math.abs(d).toFixed(0) + '%';
  }
  const ex = {
    cil: st.acc,
    orb: Math.max(st.squeeze, st.closed * .45),
    lev: (1 - st.closed) * (.4 + .5 * Math.max(0, st.R.pitch / .55))
  };
  for (const x of EXTRA) { setBar(bars.els[x.k].R, ex[x.k]); setBar(bars.els[x.k].L, ex[x.k]); }
}
function updateWorking(phase) {
  const el = $('#working');
  if (st.closed > .6) { el.innerHTML = st.squeeze > .5 ? 'Работает: <b>круговая мышца глаза</b> — веки плотно сомкнуты' : 'Глаза закрыты — <b>наружные мышцы в покое</b>, глаза слегка ушли вверх'; return; }
  const parts = [];
  for (const side of ['R', 'L']) {
    const a = st[side].acts, on = MUS.filter(k => a[k] > .3).sort((x, y) => a[y] - a[x]).map(k => MINFO[k].name.toLowerCase());
    if (on.length) parts.push(`${side === 'R' ? 'правый' : 'левый'}: <b>${on.join(', ')}</b>`);
  }
  if (st.acc > .7) parts.push('<b>цилиарная мышца</b> (фокус вблизи)');
  el.innerHTML = parts.length ? 'Сокращаются — ' + parts.join(' · ') : (phase === 'idle' ? 'Двигайте мышью над сценой — глаза будут следить за курсором' : 'Взгляд прямо — мышцы в равновесии');
}

function fromHash() {
  const h = location.hash.slice(1);
  if (h.startsWith('ex-') && EXMAP[h.slice(3)]) start([{ id: h.slice(3) }], null);
  else if (h.startsWith('prog-')) { const pr = PROGS.find(p => p.id === h.slice(5)); if (pr) start(pr.items, pr); }
}
try { initFace(); initAnat(); requestAnimationFrame(frame); fromHash(); }
catch (e) {
  console.error(e);
  $('#stage').insertAdjacentHTML('beforeend', '<div class="err">Не удалось запустить WebGL. Откройте страницу в современном браузере (Chrome, Edge, Firefox) с включённым аппаратным ускорением.</div>');
}
