// n = cuántos cuadros tiene la tira, k = escala con la que se dibuja
const SPR = {
  goku:     { src: 'goku.png',     n: 3, k: .8  },
  vegeta:   { src: 'vegeta.png',   n: 3, k: .8  },
  skeleton: { src: 'skeleton.png', n: 9, k: .45 },
};
const PLANTS = { goku: { cost: 100, hp: 100 }, vegeta: { cost: 50, hp: 120 } };
const COLS = 9, ROWS = 5, CS = 100;
const PLACE_COLS = 5;
const GOAL = 20;
const ZOMBIE_HP = 120;

const cv = document.getElementById('game'), ctx = cv.getContext('2d');
const IMG = {};
for (const n in SPR) { IMG[n] = new Image(); IMG[n].src = SPR[n].src; }

// Dibuja el cuadro i de una tira, centrado en cx y con los pies en by
function sprite(name, i, cx, by, flip) {
  const s = SPR[name], im = IMG[name];
  if (!im.width) return;
  const fw = im.width / s.n, fh = im.height, w = fw * s.k, h = fh * s.k;
  ctx.save(); ctx.translate(cx, by); if (flip) ctx.scale(-1, 1);
  ctx.drawImage(im, i * fw, 0, fw, fh, -w / 2, -h, w, h);
  ctx.restore();
}

const LETTERS_SRC = 'letras.png';
const STRIP = { w: 2187, h: 123 };
const GLYPHS = {"A":[0,72],"B":[78,72],"C":[156,87],"D":[249,57],"E":[312,63],"F":[381,63],"G":[450,90],"H":[546,75],"I":[627,45],"J":[678,78],"K":[762,78],"L":[846,57],"M":[909,96],"N":[1011,69],"O":[1086,81],"P":[1173,63],"Q":[1242,93],"R":[1341,69],"S":[1416,69],"T":[1491,78],"U":[1575,81],"V":[1662,93],"W":[1761,93],"X":[1860,102],"Y":[1968,90],"Z":[2064,117]};
document.documentElement.style.setProperty('--letras', `url("${LETTERS_SRC}")`);

// Convierte el texto de un elemento con clase "dbz" en letras de imagen (data-h = alto en px)
function dbText(el) {
  const text = el.dataset.text || (el.dataset.text = el.textContent.trim());
  const words = text.toUpperCase().split(' ');
  const wordW = w => [...w].reduce((s, ch) => s + (GLYPHS[ch] ? GLYPHS[ch][1] : 0), 0);
  let h = +el.dataset.h;
  if ('fit' in el.dataset) h = Math.min(h, STRIP.h * (innerWidth - 30) / Math.max(...words.map(wordW)));
  const s = h / STRIP.h;                                  // escala de la tira
  el.setAttribute('role', 'img'); el.setAttribute('aria-label', text);
  el.style.wordSpacing = h * .3 + 'px';
  el.innerHTML = words.map(w => '<span class="w">' + [...w].map(ch => {
    const g = GLYPHS[ch]; if (!g) return '';
    return `<span class="gl" style="width:${g[1] * s}px;height:${h}px;background-size:${STRIP.w * s}px ${h}px;background-position:${-g[0] * s}px 0"></span>`;
  }).join('') + '</span>').join(' ');
}
const dbzEls = [...document.querySelectorAll('.dbz')];
dbzEls.forEach(dbText);
addEventListener('resize', () => dbzEls.forEach(dbText));

// ---- HUD ----
const kiEl = document.getElementById('ki'), killEl = document.getElementById('kills');
const cards = [...document.querySelectorAll('.card')];
cards.forEach(b => {
  const t = b.dataset.t;
  b.querySelector('.cost').textContent = PLANTS[t].cost;
  b.querySelector('.face').style.backgroundImage = `url("${SPR[t].src}")`;
  b.onclick = () => sel = (sel === t ? null : t);
});

// ---- Estado ----
let ki, plants, zombies, beams, orbs, sel, time, spawnT, orbT, kills, over, hover = null;
function reset() {
  ki = 200; plants = []; zombies = []; beams = []; orbs = [];
  sel = null; time = 0; spawnT = 6; orbT = 3; kills = 0; over = null;
}
reset();
const pcx = p => p.c * CS + CS / 2;   // centro horizontal de una planta

// ---- Lógica ----
function update(dt) {
  if (over) return;
  time += dt;

  // esqueletos nuevos (cada vez más rápido) y esferas de ki
  if ((spawnT -= dt) <= 0) {
    zombies.push({ r: Math.floor(Math.random() * ROWS), x: COLS * CS + 30, hp: ZOMBIE_HP, ph: Math.random() * 8 });
    spawnT = Math.max(2.5, 8 - time / 12);
  }
  if ((orbT -= dt) <= 0) {
    orbs.push({ x: 60 + Math.random() * (COLS * CS - 120), y: -20, ty: 100 + Math.random() * 350, life: 12 });
    orbT = 5;
  }
  for (const o of orbs) { o.y = Math.min(o.ty, o.y + 70 * dt); o.life -= dt; }
  orbs = orbs.filter(o => o.life > 0);

  // esqueletos: caminan a la izquierda o comen la planta que los bloquea
  for (const z of zombies) {
    const front = z.x - 35;
    const p = plants.find(p => p.r === z.r && front < pcx(p) + 30 && front > pcx(p) - 30);
    if (p) { p.hp -= 25 * dt; z.eat = true; } else { z.x -= 18 * dt; z.eat = false; }
    if (z.x < -20) over = 'lose';
  }

  // plantas
  for (const p of plants) {
    p.t -= dt;
    const cx = pcx(p);
    const ahead = zombies.filter(z => z.r === p.r && z.x > cx && z.x < COLS * CS);
    if (p.type === 'goku') {
      // idle -> carga (.55s) -> dispara (.3s) -> descanso (1.2s)
      if (p.s === 'idle' && p.t <= 0 && ahead.length) { p.s = 'charge'; p.t = 4.5; }
      else if (p.s === 'charge' && p.t <= 0) { beams.push({ r: p.r, x: cx + 30, hit: new Set() }); p.s = 'fire'; p.t = .3; }
      else if (p.s === 'fire' && p.t <= 0) { p.s = 'idle'; p.t = 1.2; }
    } else {
      // Vegeta: golpea solo al esqueleto que está pegado a él
      const t = ahead.find(z => z.x - 25 < cx + 60);
      p.s = t ? 'hit' : 'idle';
      if (t && p.t <= 0) { t.hp -= 15; p.t = .35; p.f ^= 1; }
    }
  }

  // kamehameha: atraviesa y daña una vez a cada esqueleto de su fila
  for (const b of beams) {
    b.x += 520 * dt;
    for (const z of zombies)
      if (z.r === b.r && !b.hit.has(z) && Math.abs(z.x - b.x) < 35) { b.hit.add(z); z.hp -= 60; }
  }
  beams = beams.filter(b => b.x < COLS * CS + 80);

  // limpiar muertos
  const alive = zombies.filter(z => z.hp > 0);
  kills += zombies.length - alive.length; zombies = alive;
  plants = plants.filter(p => p.hp > 0);
  if (kills >= GOAL) over = 'win';
}

// ---- Dibujo ----
function bar(cx, y, f) {
  ctx.fillStyle = '#0006'; ctx.fillRect(cx - 25, y, 50, 6);
  ctx.fillStyle = f > .5 ? '#4cd964' : f > .25 ? '#f5a623' : '#e5484d';
  ctx.fillRect(cx - 25, y, 50 * Math.max(0, f), 6);
}
function draw() {
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    ctx.fillStyle = (r + c) % 2 ? '#5f9e45' : '#6cb04e';
    ctx.fillRect(c * CS, r * CS, CS, CS);
  }
  // zona donde no se puede plantar (las últimas columnas)
  ctx.fillStyle = 'rgba(25,10,70,.3)'; ctx.fillRect(PLACE_COLS * CS, 0, (COLS - PLACE_COLS) * CS, ROWS * CS);
  if (sel && hover && hover.c < PLACE_COLS && !plants.some(p => p.r === hover.r && p.c === hover.c)) {
    ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(hover.c * CS, hover.r * CS, CS, CS);
  }
  for (const p of plants) {
    const f = p.type === 'goku' ? { idle: 0, charge: 1, fire: 2 }[p.s] : (p.s === 'hit' ? 1 + p.f : 0);
    sprite(p.type, f, pcx(p), (p.r + 1) * CS - 6);
    bar(pcx(p), p.r * CS + 4, p.hp / PLANTS[p.type].hp);
  }
  for (const z of zombies) {
    sprite('skeleton', 1 + Math.floor(time * (z.eat ? 6 : 10) + z.ph) % 8, z.x, (z.r + 1) * CS - 6, true);
    bar(z.x, z.r * CS + 4, z.hp / ZOMBIE_HP);
  }
  for (const b of beams) {
    const y = b.r * CS + CS / 2 - 6;
    const g = ctx.createLinearGradient(b.x - 140, 0, b.x, 0);
    g.addColorStop(0, 'rgba(80,180,255,0)'); g.addColorStop(1, 'rgba(150,220,255,.95)');
    ctx.fillStyle = g; ctx.fillRect(b.x - 140, y - 12, 140, 24);
    ctx.fillStyle = 'rgba(90,190,255,.6)'; ctx.beginPath(); ctx.arc(b.x, y, 26, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(b.x, y, 17, 0, 7); ctx.fill();
  }
  for (const o of orbs) {
    const g = ctx.createRadialGradient(o.x, o.y, 2, o.x, o.y, 26);
    g.addColorStop(0, '#fff'); g.addColorStop(.4, '#7fd4ff'); g.addColorStop(1, 'rgba(80,160,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(o.x, o.y, 26, 0, 7); ctx.fill();
  }
  if (over) {
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    ctx.font = 'bold 44px system-ui'; ctx.fillText(over === 'win' ? '¡Victoria!' : '¡Los esqueletos ganaron!', cv.width / 2, cv.height / 2);
    ctx.font = '22px system-ui'; ctx.fillText('Toca para jugar de nuevo', cv.width / 2, cv.height / 2 + 44);
  }
  kiEl.textContent = ki; killEl.textContent = `${kills}/${GOAL}`;
  cards.forEach(b => {
    b.classList.toggle('sel', sel === b.dataset.t);
    b.classList.toggle('off', ki < PLANTS[b.dataset.t].cost);
  });
}

// ---- Entrada ----
const pos = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height }; };
cv.addEventListener('pointermove', e => { const m = pos(e); hover = { r: Math.floor(m.y / CS), c: Math.floor(m.x / CS) }; });
cv.addEventListener('pointerdown', e => {
  if (over) { reset(); return; }
  const m = pos(e);
  const i = orbs.findIndex(o => Math.hypot(o.x - m.x, o.y - m.y) < 30);
  if (i >= 0) { orbs.splice(i, 1); ki += 25; return; }          // recoger ki
  const r = Math.floor(m.y / CS), c = Math.floor(m.x / CS);
  if (sel && r >= 0 && r < ROWS && c >= 0 && c < PLACE_COLS && ki >= PLANTS[sel].cost && !plants.some(p => p.r === r && p.c === c)) {
    plants.push({ type: sel, r, c, hp: PLANTS[sel].hp, t: 0, s: 'idle', f: 0 });
    ki -= PLANTS[sel].cost; sel = null;
  }
});
addEventListener('keydown', e => {
  if (e.key === '1') sel = 'goku';
  if (e.key === '2') sel = 'vegeta';
  if (e.key === 'Escape') sel = null;
});

// ---- Bucle ----
let last = performance.now();
(function loop(t) {
  const dt = Math.min((t - last) / 1000, .05); last = t;
  update(dt); draw();
  requestAnimationFrame(loop);
})(last);
