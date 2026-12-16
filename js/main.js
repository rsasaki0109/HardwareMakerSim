import {
  START_CASH, WEEKLY_BURN, TARGET_WEEK, DESIGN_WEEKS, ATTRS, RISKS, PRODUCTS, SEGMENTS, REGIONS, DESIGN,
  PROTO_OPTIONS, DVT_BUILD, TESTS, PASS_THRESHOLD, FIX_COST, FACTORIES, TOOLING, PVT, QC, MARKETING, PHASES,
  LEARN, GLOSSARY,
} from './data.js';
import * as S from './sim.js';

const SAVE_KEY = 'hwmakersim.v1';
let state = load() || S.newState();
let ui = { tests: new Set(), lastFound: null, lastTests: null, glossary: false };

const $ = (sel) => document.querySelector(sel);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const $$ = S.fmt$;

function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch {} }
function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    return s && s.v === 1 ? s : null;
  } catch { return null; }
}

// ---------------------------------------------------------------- actions
const actions = {
  newGame() {
    if (state.phase !== 'start' && state.phase !== 'result' && state.phase !== 'bankrupt' && !confirm('現在のプロジェクトを破棄して最初からやり直しますか？')) return;
    state = S.newState(); ui = { tests: new Set(), glossary: false };
  },
  pickProduct(id) { S.chooseProduct(state, id); },
  segment(id) {
    state.concept.segment = id;
    state.concept.price = PRODUCTS[state.product].prices[id];
  },
  region(id) {
    const r = state.concept.regions;
    if (r.includes(id)) { if (r.length > 1) r.splice(r.indexOf(id), 1); } else r.push(id);
  },
  research() { S.doResearch(state); },
  lockConcept() { S.lockConcept(state); },
  pickOption(v) { const [cat, opt] = v.split(':'); state.design[cat] = opt; },
  lockDesign() { S.lockDesign(state); },
  proto(id) { ui.lastFound = S.buildPrototype(state, id); },
  fix(k) { S.fixRisk(state, k); },
  toDVT() { S.advanceToDVT(state); },
  buildDVT() { S.buildDVT(state); },
  toggleTest(id) { ui.tests.has(id) ? ui.tests.delete(id) : ui.tests.add(id); },
  runTests() { ui.lastTests = S.runTests(state, [...ui.tests]); ui.tests.clear(); },
  toCert() { S.advanceToCert(state); },
  runCerts() { S.runCerts(state); },
  toMfg() { S.advanceToMfg(state); },
  factory(id) {
    state.mfg.factory = id;
    const f = FACTORIES.find((x) => x.id === id);
    if (state.mfg.qty < f.moq) state.mfg.qty = f.moq;
  },
  tooling(id) { state.mfg.tooling = id; },
  qc(id) { state.mfg.qc = id; },
  pvt() { S.runPVT(state); },
  produce() { S.startProduction(state); },
  marketing(id) { state.marketing = id; },
  launch() { S.launch(state); },
  event(i) { S.resolveEvent(state, Number(i)); },
  glossary() { ui.glossary = !ui.glossary; },
  loan() {
    if (confirm(`つなぎ融資 ${$$(S.LOAN.amount)} を借りますか？\n1年後に利息込みで ${$$(S.LOAN.repay)} を返済します（1回限り）。`)) S.takeLoan(state);
  },
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled || el.classList.contains('disabled')) return;
  if (el.tagName === 'A') e.preventDefault();
  const fn = actions[el.dataset.act];
  if (!fn) return;
  fn(el.dataset.arg);
  afterAction();
});

document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.id === 'price') {
    state.concept.price = Number(el.value);
    $('#priceVal').textContent = '$' + el.value;
    renderSide(); renderConceptForecast();
    save();
  }
  if (el.id === 'qty') {
    state.mfg.qty = Math.max(0, Math.round(Number(el.value) || 0));
    const out = $('#qtyVal'); if (out) out.textContent = state.mfg.qty.toLocaleString();
    renderMfgPlan(); save();
  }
});

function afterAction() {
  if (state.cash < 0 && !['result', 'start'].includes(state.phase)) {
    state.phase = 'bankrupt';
    S.log(state, '資金ショート。プロジェクトは中止となった…', 'bad');
  }
  save();
  render();
}

// ---------------------------------------------------------------- render helpers
const btn = (label, act, arg = '', { cls = '', disabled = false, title = '' } = {}) =>
  `<button class="btn ${cls}" data-act="${act}" data-arg="${esc(arg)}" ${disabled ? 'disabled' : ''} ${title ? `title="${esc(title)}"` : ''}>${label}</button>`;

const costTag = (cost, weeks) => `<span class="cost">${cost ? $$(cost) : '無料'}${weeks ? ` · ${weeks}週` : ''}</span>`;

const affordable = (cost, weeks = 0) => S.canAfford(state, cost, weeks);

function deltaChips(o) {
  const parts = [];
  for (const [k, v] of Object.entries(o.attr || {})) if (v) parts.push(`<span class="chip ${v > 0 ? 'pos' : 'neg'}">${ATTRS[k]} ${v > 0 ? '+' : ''}${v}</span>`);
  return parts.join('');
}

function riskHint(o) {
  // Designers have rough intuition: show qualitative risk hints only
  const parts = [];
  for (const [k, v] of Object.entries(o.risk || {})) {
    if (!v) continue;
    parts.push(`<span class="chip ${v > 0 ? 'risk' : 'safe'}">${RISKS[k].icon} ${v > 0 ? (v >= 15 ? '▲▲' : '▲') : '▼'}</span>`);
  }
  return parts.join('');
}

// ---------------------------------------------------------------- top / stepper
function renderTop() {
  const p = state.product ? PRODUCTS[state.product] : null;
  const weekCls = state.week > TARGET_WEEK ? 'bad' : state.week > TARGET_WEEK - 6 ? 'warn' : '';
  const cashCls = state.cash < 150_000 ? 'bad' : state.cash < 350_000 ? 'warn' : '';
  $('#stats').innerHTML = `
    <div class="stat ${cashCls}"><span>資金</span><b>${$$(state.cash)}</b></div>
    <div class="stat ${weekCls}"><span>経過</span><b>W${state.week}<small> / 目標 W${TARGET_WEEK}</small></b></div>
    <div class="stat"><span>週あたり固定費</span><b>${$$(WEEKLY_BURN)}</b></div>
    ${p ? `<div class="stat"><span>製品</span><b>${p.icon} ${p.name}</b></div>` : ''}
    ${p && !state.loan && !['result', 'bankrupt'].includes(state.phase) ? btn('🏦 融資', 'loan', '', { cls: 'small', title: `つなぎ融資 ${$$(S.LOAN.amount)}（返済 ${$$(S.LOAN.repay)}）` }) : ''}
    ${state.loan ? `<div class="stat"><span>借入 (返済額)</span><b>${$$(state.loan)}</b></div>` : ''}`;

  const order = PHASES.map((x) => x.id);
  const cur = state.phase === 'result' ? order.length : order.indexOf(state.phase);
  $('#stepper').innerHTML = state.phase === 'start' ? '' : PHASES.map((ph, i) =>
    `<li class="${i < cur ? 'done' : i === cur ? 'cur' : ''}"><b>${ph.name}</b><small>${ph.en}</small></li>`).join('');
}

// ---------------------------------------------------------------- side panel
function productSVG() {
  if (!state.product) return '';
  const enc = S.option('enclosure', state.design.enclosure);
  const col = enc.color;
  const dark = enc.id === 'abs';
  const accent = '#3ddc97';
  const big = state.design.battery === 'large';
  const metal = enc.id === 'alu' ? `<defs><linearGradient id="mg" x1="0" x2="1"><stop offset="0" stop-color="#d7dde3"/><stop offset=".5" stop-color="#9aa4ae"/><stop offset="1" stop-color="#cfd5db"/></linearGradient></defs>` : '';
  const fill = enc.id === 'alu' ? 'url(#mg)' : col;
  const screen = dark ? '#0b0f14' : '#111820';
  if (state.product === 'watch') {
    return `<svg viewBox="0 0 160 160">${metal}
      <rect x="58" y="8" width="44" height="40" rx="8" fill="#39424d"/><rect x="58" y="112" width="44" height="40" rx="8" fill="#39424d"/>
      <rect x="${big ? 34 : 38}" y="36" width="${big ? 92 : 84}" height="88" rx="22" fill="${fill}" stroke="#0006" stroke-width="2"/>
      <rect x="${big ? 44 : 47}" y="46" width="${big ? 72 : 66}" height="68" rx="14" fill="${screen}"/>
      <text x="80" y="80" text-anchor="middle" fill="${accent}" font-size="16" font-family="monospace">10:09</text>
      <text x="80" y="98" text-anchor="middle" fill="#6b7785" font-size="8" font-family="monospace">♥ 72 · 8.2k</text>
      <rect x="${big ? 125 : 121}" y="70" width="5" height="18" rx="2" fill="#0005"/></svg>`;
  }
  if (state.product === 'speaker') {
    return `<svg viewBox="0 0 160 160">${metal}
      <rect x="18" y="${big ? 40 : 48}" width="124" height="${big ? 84 : 72}" rx="30" fill="${fill}" stroke="#0006" stroke-width="2"/>
      ${Array.from({ length: 6 }, (_, r) => Array.from({ length: 14 }, (_, c) => `<circle cx="${34 + c * 7.5}" cy="${(big ? 58 : 64) + r * 8}" r="1.8" fill="#0007"/>`).join('')).join('')}
      <circle cx="80" cy="${big ? 120 : 118}" r="3" fill="${accent}"/></svg>`;
  }
  return `<svg viewBox="0 0 160 160">${metal}
    <ellipse cx="80" cy="128" rx="62" ry="10" fill="#0004"/>
    <circle cx="80" cy="80" r="${big ? 64 : 60}" fill="${fill}" stroke="#0006" stroke-width="2"/>
    <circle cx="80" cy="80" r="${big ? 46 : 43}" fill="none" stroke="#0003" stroke-width="2"/>
    <circle cx="80" cy="42" r="12" fill="${screen}"/><circle cx="80" cy="42" r="4" fill="${accent}"/>
    <rect x="62" y="96" width="36" height="6" rx="3" fill="#0004"/></svg>`;
}

function renderSide() {
  const side = $('#side');
  if (!state.product) { side.innerHTML = ''; return; }
  const a = S.attributes(state);
  const showRisk = Object.keys(state.risk).length > 0;
  const w = state.concept.research ? S.needWeights(state) : null;
  const ap = S.appeal(state);

  let riskHtml = '';
  if (showRisk) {
    riskHtml = `<h3>リスクボード <small>発見済みのみ表示</small></h3><div class="risks">` + Object.entries(RISKS).map(([k, r]) => {
      const v = state.risk[k];
      if (!state.found[k]) return `<div class="risk unknown"><span>${r.icon} ${r.name}</span><b>未評価 ?</b></div>`;
      const lvl = S.riskLevel(v);
      const tag = state.tested[k] ? (state.testsRun[k] === 'stale' ? '修正済・再試験可' : '試験済') : '推定';
      return `<div class="risk ${lvl}"><span>${r.icon} ${r.name}</span><b>${v} <small>${S.riskLabel(v)} · ${tag}</small></b>
        <i style="width:${v}%"></i></div>`;
    }).join('') + '</div>';
  }

  side.innerHTML = `
    <div class="card preview">
      <div class="svgbox">${productSVG()}</div>
      <div class="kpis">
        <div><span>BOM/台</span><b>${$$(S.unitBom(state))}</b></div>
        <div><span>販売価格</span><b>$${state.concept.price}</b></div>
        <div><span>魅力度</span><b>${ap.toFixed(0)}</b></div>
      </div>
      <h3>製品特性 ${w ? '<small>( )=顧客の重視度</small>' : ''}</h3>
      ${Object.entries(ATTRS).map(([k, n]) => `<div class="bar"><span>${n}${w ? ` <small>(×${w[k].toFixed(1)})</small>` : ''}</span><div><i style="width:${a[k]}%"></i></div><b>${a[k]}</b></div>`).join('')}
      ${riskHtml}
    </div>
    <div class="card log"><h3>プロジェクトログ</h3><ul>${state.log.slice(0, 40).map((l) => `<li class="${l.kind}"><small>W${l.w}</small> ${esc(l.msg)}</li>`).join('')}</ul></div>`;
}

// ---------------------------------------------------------------- phase screens
function screenStart() {
  return `
  <section class="hero">
    <h1>Hardware Maker Sim</h1>
    <p class="tag">ハードウェア製品開発を体験して学ぶシミュレーター<br><small>Design → Prototype → Test → Certify → Manufacture → Launch</small></p>
    <p>あなたはハードウェアスタートアップの創業者。資金 <b>${$$(START_CASH)}</b> を元手に製品を企画し、設計・試作・試験・認証・量産を経て市場に送り出そう。
    目標は <b>W${TARGET_WEEK}</b> までに発売し、1年間で利益を最大化すること。見逃した不具合は市場で牙をむく。</p>
  </section>
  <h2>開発する製品を選ぶ</h2>
  <div class="grid3">
    ${Object.values(PRODUCTS).map((p) => `
      <div class="opt big" data-act="pickProduct" data-arg="${p.id}">
        <div class="emoji">${p.icon}</div>
        <h3>${p.name} <small>${p.en}</small></h3>
        <p>${p.desc}</p>
        <div class="meta"><span>想定市場 ${p.market.toLocaleString()} 台/年</span><span>難易度 ${p.id === 'speaker' ? '★☆☆' : p.id === 'watch' ? '★★☆' : '★★★'}</span></div>
      </div>`).join('')}
  </div>`;
}

function screenConcept() {
  const p = PRODUCTS[state.product];
  const c = state.concept;
  const ideal = p.prices[c.segment];
  const w = c.research ? S.needWeights(state) : null;
  return `
  <h2>企画 <small>Concept & Requirements</small></h2>
  <div class="block"><h3>ターゲット顧客</h3><div class="grid3">
    ${Object.entries(SEGMENTS).map(([id, sg]) => `
      <div class="opt ${c.segment === id ? 'sel' : ''}" data-act="segment" data-arg="${id}">
        <h4>${sg.name}</h4><p>市場シェア ${Math.round(sg.share * 100)}% · 相場 $${p.prices[id]}</p>
        <p class="muted">${id === 'budget' ? '価格に非常に敏感。' : id === 'mainstream' ? '価格と品質のバランス。' : '価格より体験・デザイン重視。'}</p>
      </div>`).join('')}
  </div></div>
  <div class="block"><h3>販売価格 <span id="priceVal">$${c.price}</span> <small>(相場 $${ideal})</small></h3>
    <input type="range" id="price" min="${Math.round(ideal * 0.5)}" max="${Math.round(ideal * 1.6)}" value="${c.price}" step="1">
    <p class="muted">メーカーの取り分（卸値）は販売価格の 65%。残りは小売店のマージン。</p>
  </div>
  <div class="block"><h3>販売地域</h3><div class="grid3">
    ${Object.entries(REGIONS).map(([id, r]) => `
      <div class="opt ${c.regions.includes(id) ? 'sel' : ''}" data-act="region" data-arg="${id}">
        <h4>${r.name}</h4><p>市場の ${Math.round(r.share * 100)}%</p>
        <p class="muted">必要認証: ${id === 'US' ? 'FCC' : id === 'EU' ? 'CE (RED)' : '技適 + PSE'}</p>
      </div>`).join('')}
  </div></div>
  <div class="block"><h3>市場調査</h3>
    ${c.research
      ? `<p class="good">✔ 調査済み: この顧客層は ${Object.entries(w).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${ATTRS[k]}(×${v.toFixed(1)})`).join(' > ')} を重視。</p>`
      : `<p>顧客インタビューとアンケートで、何が重視されるかを調べる。</p>${btn(`市場調査を実施 ${costTag(S.RESEARCH.cost, S.RESEARCH.weeks)}`, 'research', '', { disabled: !affordable(S.RESEARCH.cost, S.RESEARCH.weeks) })}`}
  </div>
  <div class="block forecast" id="conceptForecast"></div>
  <div class="actions">${btn('企画を確定して設計へ →', 'lockConcept', '', { cls: 'primary' })}</div>`;
}

function renderConceptForecast() {
  const el = $('#conceptForecast'); if (!el) return;
  const d = S.annualDemand(state, TARGET_WEEK);
  el.innerHTML = `<h3>概算見通し <small>(現時点の仮定)</small></h3>
    <p>想定年間需要 ≈ <b>${Math.round(d).toLocaleString()} 台</b> · 1台あたり卸値 <b>${$$(state.concept.price * 0.65)}</b> · 想定売上 ≈ <b>${$$(d * state.concept.price * 0.65)}</b></p>
    <p class="muted">需要は製品の魅力度・発売時期・マーケティングによって大きく変わる。</p>`;
}

function screenDesign() {
  const nre = S.designNre(state);
  return `
  <h2>設計 <small>Architecture & Component Selection</small></h2>
  <p class="muted">各カテゴリから部品・方式を選ぶ。${'▲'}はリスク増、▼はリスク減の目安（正確な大きさは試作・試験まで分からない）。</p>
  ${DESIGN.map((cat) => `
    <div class="block"><h3>${cat.name}</h3><p class="tip">💡 ${cat.tip}</p><div class="grid3">
      ${cat.options.map((o) => `
        <div class="opt ${state.design[cat.id] === o.id ? 'sel' : ''}" data-act="pickOption" data-arg="${cat.id}:${o.id}">
          <h4>${o.name}</h4><p class="muted">${o.sub}</p>
          <div class="chips">${deltaChips(o)}${riskHint(o)}</div>
          <div class="meta"><span>+${$$(o.cost * PRODUCTS[state.product].costScale)}/台</span>${o.nre ? `<span>NRE ${$$(o.nre)}</span>` : ''}${o.tooling ? '<span>金型必要</span>' : ''}</div>
        </div>`).join('')}
    </div></div>`).join('')}
  <div class="block summary">
    <p>BOM: <b>${$$(S.unitBom(state))}/台</b> · 設計NRE: <b>${$$(nre)}</b> · 設計期間: <b>${DESIGN_WEEKS}週</b></p>
    <p class="muted">粗利目安: 卸値 ${$$(state.concept.price * 0.65)} − BOM ${$$(S.unitBom(state))} − 組立/物流 ≈ ${$$(state.concept.price * 0.65 - S.unitBom(state) - 5)}/台</p>
  </div>
  <div class="actions">${btn(`設計を凍結して EVT へ → ${costTag(nre, DESIGN_WEEKS)}`, 'lockDesign', '', { cls: 'primary', disabled: !affordable(nre, DESIGN_WEEKS) })}</div>`;
}

function fixList() {
  const { cost, weeks } = S.fixCost(state);
  const items = Object.keys(RISKS).filter((k) => state.found[k] && state.risk[k] >= 15);
  if (!items.length) return '<p class="muted">修正が必要な既知の問題はない。</p>';
  return `<p class="muted">このフェーズでの修正費用: <b>${$$(cost)}</b> / ${weeks}週 (10倍の法則: EVT ×1 → DVT ×3 → 認証 ×5 → 量産 ×10)</p>
    <div class="fixes">${items.map((k) => {
      const v = state.risk[k];
      return `<div class="fix ${S.riskLevel(v)}"><span>${RISKS[k].icon} ${RISKS[k].name}</span><b>リスク ${v} (${S.riskLabel(v)})</b>
        ${btn('設計修正', 'fix', k, { disabled: !affordable(cost, weeks) })}</div>`;
    }).join('')}</div>`;
}

function screenEVT() {
  const found = ui.lastFound;
  return `
  <h2>EVT <small>Engineering Validation Test</small></h2>
  <div class="block"><h3>試作を製作する</h3><p class="muted">何度でも製作可能。試作ごとに未発見の問題を探す。製作回数: ${state.evtBuilds}</p>
    <div class="grid3">${PROTO_OPTIONS.map((o) => `
      <div class="opt">
        <h4>${o.name}</h4><p class="muted">${o.sub}</p><p>${o.note}</p>
        <div class="meta"><span>発見力 ${'●'.repeat(Math.round(o.fidelity * 5))}${'○'.repeat(5 - Math.round(o.fidelity * 5))}</span></div>
        ${btn(`製作 ${costTag(o.cost, o.weeks)}`, 'proto', o.id, { disabled: !affordable(o.cost, o.weeks) })}
      </div>`).join('')}</div>
    ${found ? `<p class="result ${found.length ? 'warn' : ''}">${found.length ? '🔍 発見: ' + found.map((k) => RISKS[k].name).join('、') : '目立った問題は見つからなかった（問題が無いとは限らない）。'}</p>` : ''}
  </div>
  <div class="block"><h3>見つかった問題を修正</h3>${fixList()}</div>
  <div class="actions">${btn('EVT を完了して DVT へ →', 'toDVT', '', { cls: 'primary', disabled: state.evtBuilds === 0, title: '最低1回は試作が必要' })}</div>`;
}

function screenDVT() {
  if (!state.dvtBuilt) {
    return `<h2>DVT <small>Design Validation Test</small></h2>
      <div class="block"><p>DVTでは量産に近い仕様の試作機を数十台作り、信頼性・規格の試験を行う。まず試作機を製作しよう。</p>
      ${btn(`DVT 試作機を製作 ${costTag(DVT_BUILD.cost, DVT_BUILD.weeks)}`, 'buildDVT', '', { cls: 'primary', disabled: !affordable(DVT_BUILD.cost, DVT_BUILD.weeks) })}</div>`;
  }
  const plan = S.testsPlan([...ui.tests]);
  return `
  <h2>DVT <small>Design Validation Test</small></h2>
  <div class="block"><h3>信頼性試験を選ぶ <small>選択した試験は並行実施</small></h3>
    <div class="grid3">${TESTS.map((t) => {
      const st = t.risk ? state.testsRun[t.risk] : (state.userTested ? 'done' : null);
      const badge = st === 'pass' ? '<span class="badge pass">合格</span>' : st === 'fail' ? '<span class="badge fail">不合格</span>' : st === 'stale' ? '<span class="badge stale">修正後・未再試験</span>' : st === 'done' ? '<span class="badge pass">実施済</span>' : '';
      return `<div class="opt ${ui.tests.has(t.id) ? 'sel' : ''}" data-act="toggleTest" data-arg="${t.id}">
        <h4>${t.risk ? RISKS[t.risk].icon : '🧑‍🤝‍🧑'} ${t.name} ${badge}</h4><p class="muted">${t.sub}</p>
        <div class="meta"><span>${$$(t.cost)}</span><span>${t.weeks}週</span></div></div>`;
    }).join('')}</div>
    <div class="actions left">${btn(`選択した ${ui.tests.size} 件の試験を実施 ${costTag(plan.cost, plan.weeks)}`, 'runTests', '', { disabled: !ui.tests.size || !affordable(plan.cost, plan.weeks) })}</div>
    <p class="muted">合格基準: リスク値 ${PASS_THRESHOLD} 未満。</p>
  </div>
  <div class="block"><h3>問題を修正</h3>${fixList()}</div>
  <div class="actions">${btn('DVT を完了して認証へ →', 'toCert', '', { cls: 'primary' })}</div>`;
}

function screenCert() {
  const plan = S.certPlan(state);
  const radio = S.option('radio', state.design.radio);
  return `
  <h2>認証 <small>Regulatory Certification</small></h2>
  <div class="block"><h3>必要な認証</h3>
    ${radio.certMult < 1 ? '<p class="good">✔ 認証済みモジュール採用: 電波認証費用が削減され、合格しやすい。</p>' : '<p class="warn">チップダウン設計: 電波認証はフル試験となる。</p>'}
    <table class="tbl"><tr><th>認証</th><th>内容</th><th>費用</th><th>期間</th><th>状態</th></tr>
    ${S.requiredCerts(state).map((c) => {
      const st = state.certs[c.id];
      return `<tr><td><b>${c.name}</b></td><td>${c.desc}</td><td>${$$(S.certCost(state, c))}</td><td>${c.weeks}週</td>
        <td>${st === 'pass' ? '<span class="badge pass">取得</span>' : st === 'fail' ? '<span class="badge fail">不合格</span>' : '<span class="badge">未実施</span>'}</td></tr>`;
    }).join('')}</table>
    <div class="actions left">${plan.todo.length ? btn(`認証試験を申請 (${plan.todo.length}件) ${costTag(plan.cost, plan.weeks)}`, 'runCerts', '', { disabled: !affordable(plan.cost, plan.weeks) }) : ''}</div>
    ${Object.values(state.certs).includes('fail') ? '<p class="warn">不合格の認証は、原因（EMC/電池）を修正してから再申請しよう。</p>' : ''}
  </div>
  <div class="block"><h3>問題を修正</h3>${fixList()}</div>
  <div class="actions">${btn('量産準備へ →', 'toMfg', '', { cls: 'primary', disabled: !S.allCertsPassed(state), title: '全認証の取得が必要' })}</div>`;
}

function screenMfg() {
  const enc = S.option('enclosure', state.design.enclosure);
  const f = FACTORIES.find((x) => x.id === state.mfg.factory);
  return `
  <h2>PVT / 量産 <small>Production Validation & Mass Production</small></h2>
  <div class="block"><h3>製造委託先 (EMS)</h3><div class="grid3">
    ${FACTORIES.map((x) => `<div class="opt ${state.mfg.factory === x.id ? 'sel' : ''}" data-act="factory" data-arg="${x.id}">
      <h4>${x.name}</h4><p class="muted">${x.sub}</p>
      <div class="meta"><span>組立 ${$$(x.assembly)}/台</span><span>歩留まり ${(x.yield * 100).toFixed(1)}%</span><span>MOQ ${x.moq.toLocaleString()}</span><span>リードタイム ${x.lead}週</span><span>物流 ${$$(x.ship)}/台</span></div></div>`).join('')}
  </div></div>
  ${enc.tooling ? `<div class="block"><h3>金型 (Tooling)</h3><div class="grid3">
    ${TOOLING.map((t) => `<div class="opt ${state.mfg.tooling === t.id ? 'sel' : ''}" data-act="tooling" data-arg="${t.id}">
      <h4>${t.name}</h4><p class="muted">${t.sub}</p><div class="meta"><span>${$$(t.cost)}/面</span><span>${t.weeks}週</span><span>寿命 ${t.shots.toLocaleString()} ショット</span></div></div>`).join('')}
  </div></div>` : '<div class="block"><p class="muted">CNC削り出し筐体のため金型は不要（その分、単価が高い）。</p></div>'}
  <div class="block"><h3>PVT パイロット生産</h3>
    ${state.mfg.pvtDone ? '<p class="good">✔ PVT 実施済み: 歩留まり +4%</p>' : `<p>量産ラインで少量生産し、工程の問題を洗い出す。省略すると歩留まり −4%。</p>${btn(`PVT を実施 ${costTag(PVT.cost, PVT.weeks)}`, 'pvt', '', { disabled: !affordable(PVT.cost, PVT.weeks) })}`}
  </div>
  <div class="block"><h3>出荷検査 (QC)</h3><div class="grid3">
    ${QC.map((q) => `<div class="opt ${state.mfg.qc === q.id ? 'sel' : ''}" data-act="qc" data-arg="${q.id}">
      <h4>${q.name}</h4><p class="muted">${q.sub}</p><div class="meta"><span>+${$$(q.perUnit)}/台</span></div></div>`).join('')}
  </div></div>
  <div class="block"><h3>生産数量 <span id="qtyVal">${state.mfg.qty.toLocaleString()}</span> 台</h3>
    <input type="range" id="qty" min="${f.moq}" max="60000" step="500" value="${Math.max(f.moq, state.mfg.qty)}">
    <p class="muted">参考: 現時点の想定年間需要 ≈ ${Math.round(S.annualDemand(state, state.week + 8)).toLocaleString()} 台 (マーケティング標準時)</p>
  </div>
  <div class="block"><h3>見つかった問題を修正 <small>量産段階での修正は最も高価</small></h3>${fixList()}</div>
  <div class="block summary" id="mfgPlan"></div>`;
}

function renderMfgPlan() {
  const el = $('#mfgPlan'); if (!el) return;
  const p = S.mfgPlan(state);
  const ok = affordable(p.upfront, p.weeks);
  el.innerHTML = `<h3>量産計画</h3>
    <table class="tbl"><tr><td>単価 (BOM ${$$(p.bom)} + 組立 + 物流 + 検査)</td><td>${$$(p.unit)}/台</td></tr>
    ${p.tooling ? `<tr><td>金型 ${p.tooling.name} × ${p.toolSets}面</td><td>${$$(p.toolCost)}</td></tr>` : ''}
    <tr><td>生産費 ${p.qty.toLocaleString()} 台</td><td>${$$(p.prodCost)}</td></tr>
    <tr><td>&nbsp;└ 前金 (今すぐ支払い ${S.DEPOSIT_RATE * 100}%)</td><td>${$$(p.deposit)}</td></tr>
    <tr><td>&nbsp;└ 残金 (発売後に売上から支払い)</td><td>${$$(p.balance)}</td></tr>
    <tr><td>想定歩留まり</td><td>${(p.yieldRate * 100).toFixed(1)}%</td></tr>
    <tr><td>期間 (金型 + リードタイム)</td><td>${p.weeks}週 → 発売 W${state.week + p.weeks}</td></tr>
    <tr class="total"><td>今すぐ必要な資金 (金型 + 前金)</td><td>${$$(p.upfront)}</td></tr></table>
    <p class="muted">現在の資金で生産できる目安: 最大 ≈ ${p.maxQty.toLocaleString()} 台（売れ残っても残金の支払い義務は残る。作りすぎに注意）</p>
    ${!ok ? '<p class="bad">資金が足りない。数量を減らすか、安い選択肢を選ぼう。</p>' : ''}
    <div class="actions">${btn(`量産を開始 →`, 'produce', '', { cls: 'primary', disabled: !ok })}</div>`;
}

function screenLaunch() {
  const prod = state.mfg.produced;
  return `
  <h2>発売 <small>Go to Market</small></h2>
  <div class="block"><h3>出荷可能在庫</h3>
    <p><b>${prod.sellable.toLocaleString()} 台</b> (生産 ${prod.qty.toLocaleString()} / 廃棄 ${prod.scrapped.toLocaleString()} / うち不良流出 ${prod.escaped.toLocaleString()}) · 発売週 W${state.week}
    ${state.week > TARGET_WEEK ? `<span class="bad">(目標から ${state.week - TARGET_WEEK} 週遅れ → 需要 −${Math.round((1 - S.timingFactor(state.week)) * 100)}%)</span>` : '<span class="good">(目標どおり!)</span>'}</p>
  </div>
  <div class="block"><h3>マーケティング</h3><div class="grid3">
    ${MARKETING.map((m) => `<div class="opt ${state.marketing === m.id ? 'sel' : ''}" data-act="marketing" data-arg="${m.id}">
      <h4>${m.name}</h4><p class="muted">${m.sub}</p><div class="meta"><span>${$$(m.cost)}</span><span>需要 ×${m.mult}</span></div></div>`).join('')}
  </div></div>
  <p class="muted">広告費は発売前に支払う。資金が足りなければ「広告なし」を選ぶか、上部の 🏦 融資を検討しよう。</p>
  <div class="actions">${btn('🚀 発売する！（12ヶ月をシミュレーション）', 'launch', '', { cls: 'primary', disabled: !affordable(MARKETING.find((m) => m.id === state.marketing).cost) })}</div>`;
}

function salesChart(months) {
  const max = Math.max(1, ...months.map((m) => Math.max(m.demand, m.units)));
  const W = 560, H = 200, bw = W / 12;
  return `<svg class="chart" viewBox="0 0 ${W} ${H + 30}">
    ${months.map((m, i) => {
      const hd = (m.demand / max) * H, hu = (m.units / max) * H;
      return `<rect x="${i * bw + 6}" y="${H - hd}" width="${bw - 12}" height="${hd}" class="dem"/>
        <rect x="${i * bw + 10}" y="${H - hu}" width="${bw - 20}" height="${hu}" class="sold"/>
        ${m.ret ? `<rect x="${i * bw + 10}" y="${H - (m.ret / max) * H}" width="${bw - 20}" height="${(m.ret / max) * H}" class="ret"/>` : ''}
        <text x="${i * bw + bw / 2}" y="${H + 16}" text-anchor="middle">${i + 1}月</text>`;
    }).join('')}</svg>
    <div class="legend"><span class="dem">需要</span><span class="sold">販売</span><span class="ret">返品</span></div>`;
}

function screenResult() {
  const r = state.result;
  const stars = '★'.repeat(Math.round(r.stars)) + '☆'.repeat(5 - Math.round(r.stars));
  return `
  <h2>結果 <small>12-Month Report</small></h2>
  <div class="gradebox g${r.grade.g}"><div class="grade">${r.grade.g}</div>
    <div><p>最終利益 <b class="${r.profit >= 0 ? 'good' : 'bad'}">${$$(r.profit)}</b> (ROI ${(r.grade.roi * 100).toFixed(0)}%)</p>
    <p>レビュー評価 <b class="stars">${stars}</b> ${r.stars.toFixed(1)}</p></div></div>
  <div class="block">${salesChart(r.months)}</div>
  <div class="block"><table class="tbl">
    <tr><td>販売台数</td><td>${r.sold.toLocaleString()} 台</td></tr>
    <tr><td>売上 (卸値 ${$$(r.wholesale)}/台)</td><td>${$$(r.revenue)}</td></tr>
    <tr><td>市場故障率</td><td>${(r.failRate * 100).toFixed(1)}%</td></tr>
    <tr><td>返品 ${r.returns.toLocaleString()} 台の費用</td><td>${$$(-r.returnCost)}</td></tr>
    ${r.recallMonth !== null ? `<tr class="bad"><td>リコール費用 (${r.recallMonth + 1}ヶ月目)</td><td>${$$(-r.recallCost)}</td></tr>` : ''}
    <tr><td>売れ残り在庫 ${r.leftover.toLocaleString()} 台 (処分価値)</td><td>${$$(r.salvage)}</td></tr>
    <tr><td>在庫切れによる機会損失</td><td>${r.lostSales.toLocaleString()} 台</td></tr>
    ${r.payable ? `<tr><td>工場への残金支払い</td><td>${$$(-r.payable)}</td></tr>` : ''}
    ${r.loanRepay ? `<tr><td>融資の返済</td><td>${$$(-r.loanRepay)}</td></tr>` : ''}
    <tr><td>発売週</td><td>W${r.launchWeek}</td></tr>
  </table></div>
  <div class="block"><h3>振り返り (Lessons Learned)</h3><ul class="lessons">${r.lessons.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></div>
  <div class="block"><h3>真のリスク値 (答え合わせ)</h3><div class="risks">
    ${Object.entries(RISKS).map(([k, x]) => `<div class="risk ${S.riskLevel(state.risk[k])}"><span>${x.icon} ${x.name}</span><b>${state.risk[k]} <small>${state.tested[k] ? '試験済' : state.found[k] ? '発見済' : '見逃し'}</small></b><i style="width:${state.risk[k]}%"></i></div>`).join('')}
  </div></div>
  <div class="actions">${btn('もう一度プレイ', 'newGame', '', { cls: 'primary' })}</div>`;
}

function screenBankrupt() {
  return `<h2>資金ショート 💸</h2>
  <div class="block"><p>W${state.week} で資金が尽き、プロジェクトは中止となった。ハードウェアスタートアップの失敗原因の多くは「キャッシュ切れ」だ。</p>
  <ul class="lessons"><li>固定費（人件費）は毎週かかる。開発期間の長期化はそれだけで資金を削る。</li>
  <li>後工程での修正は高くつく。早い段階で問題を見つけよう。</li><li>量産は大きな前払い投資。需要に見合った数量にしよう。</li></ul></div>
  <div class="actions">${btn('もう一度プレイ', 'newGame', '', { cls: 'primary' })}</div>`;
}

function renderLearn() {
  const L = LEARN[state.phase] || (state.phase === 'result' ? LEARN.launch : null);
  $('#learn').innerHTML = `
    ${L ? `<div class="card learn"><h3>📘 ${L.title}</h3><p>${L.body.replace(/\n/g, '<br>')}</p></div>` : ''}
    <div class="card"><h3 class="toggle" data-act="glossary">📖 用語集 ${ui.glossary ? '▲' : '▼'}</h3>
      ${ui.glossary ? `<dl class="glossary">${GLOSSARY.map(([t, d]) => `<dt>${t}</dt><dd>${d}</dd>`).join('')}</dl>` : ''}</div>`;
}

function renderEvent() {
  const modal = $('#modal');
  if (!state.pendingEvent) { modal.hidden = true; return; }
  const e = S.EVENTS.find((x) => x.id === state.pendingEvent);
  modal.hidden = false;
  modal.innerHTML = `<div class="dialog"><div class="emoji">${e.icon}</div><h2>${e.title}</h2><p>${e.text}</p>${e.note ? `<p class="muted">${e.note}</p>` : ''}
    <div class="actions col">${e.choices.map((c, i) => btn(c.label, 'event', i, { cls: i === 0 ? 'primary' : '', disabled: !S.eventChoiceAffordable(state, c) })).join('')}</div></div>`;
}

const SCREENS = {
  start: screenStart, concept: screenConcept, design: screenDesign, evt: screenEVT, dvt: screenDVT,
  cert: screenCert, mfg: screenMfg, launch: screenLaunch, result: screenResult, bankrupt: screenBankrupt,
};

let lastPhase = state.phase;
function render() {
  if (lastPhase !== state.phase) { window.scrollTo({ top: 0, behavior: 'smooth' }); lastPhase = state.phase; }
  document.body.dataset.phase = state.phase;
  renderTop();
  $('#main').innerHTML = SCREENS[state.phase]();
  renderConceptForecast();
  renderMfgPlan();
  renderSide();
  renderLearn();
  renderEvent();
}

render();
