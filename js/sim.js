// Pure game logic: state creation, computations and actions. No DOM access here.
import {
  START_CASH, WEEKLY_BURN, TARGET_WEEK, BASE_DESIGN_NRE, DESIGN_WEEKS, WHOLESALE_RATE,
  ATTRS, RISKS, PRODUCTS, SEGMENTS, REGIONS, DESIGN, PROTO_OPTIONS, DVT_BUILD, TESTS,
  PASS_THRESHOLD, FIX_COST, FIX_BASE_COST, CERTS, FACTORIES, TOOLING, PVT, QC, MARKETING,
} from './data.js';

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const DEPOSIT_RATE = 0.4; // share of production cost paid up-front; rest due from sales

export const fmt$ = (n) => {
  const a = Math.abs(n);
  const body = a < 10 && Math.round(a) !== a ? a.toFixed(2) : Math.round(a).toLocaleString('en-US');
  return (n < 0 ? '-$' : '$') + body;
};

let rand = Math.random;
export function setRandom(fn) { rand = fn; }

export function newState() {
  return {
    v: 1,
    phase: 'start',
    cash: START_CASH,
    week: 0,
    product: null,
    concept: { segment: 'mainstream', price: null, regions: ['US', 'EU', 'JP'], research: false },
    design: Object.fromEntries(DESIGN.map((c) => [c.id, c.options[1].id])),
    risk: {},
    found: {},     // risk key -> true once discovered
    tested: {},    // risk key -> true once measured precisely in DVT
    bonus: { perf: 0, battery: 0, durability: 0, design: 0 },
    costMult: 1,
    demandMult: 1,
    evtBuilds: 0,
    dvtBuilt: false,
    testsRun: {},
    userTested: false,
    certs: {},
    mfg: { factory: 'sz', tooling: 'hard', qc: 'aql', qty: 5000, pvtDone: false, produced: null },
    marketing: 'std',
    stats: { fixes: [], spentByPhase: {}, eventsSeen: [] },
    log: [],
    pendingEvent: null,
    loan: 0,
    payable: 0,
    result: null,
  };
}

export const product = (s) => PRODUCTS[s.product];
export const option = (catId, optId) => DESIGN.find((c) => c.id === catId).options.find((o) => o.id === optId);
export const selectedOptions = (s) => DESIGN.map((c) => option(c.id, s.design[c.id]));

export function log(s, msg, kind = 'info') {
  s.log.unshift({ w: s.week, msg, kind });
  if (s.log.length > 120) s.log.length = 120;
}

function spend(s, amount, label) {
  s.cash -= amount;
  s.stats.spentByPhase[s.phase] = (s.stats.spentByPhase[s.phase] || 0) + amount;
  if (label) log(s, `${label}: ${fmt$(-amount)}`, 'money');
}

export function advance(s, weeks) {
  if (weeks <= 0) return;
  s.week += weeks;
  spend(s, weeks * WEEKLY_BURN);
}

export function canAfford(s, amount, weeks = 0) {
  return s.cash - amount - weeks * WEEKLY_BURN >= 0;
}

// ---------- Derived values ----------
export function unitBom(s) {
  const p = product(s);
  const parts = selectedOptions(s).reduce((a, o) => a + o.cost, 0);
  return (p.baseBom + parts * p.costScale) * s.costMult;
}

export function designNre(s) {
  return BASE_DESIGN_NRE + selectedOptions(s).reduce((a, o) => a + (o.nre || 0), 0);
}

export function attributes(s) {
  const out = {};
  for (const k of Object.keys(ATTRS)) out[k] = 50 + (s.bonus[k] || 0);
  for (const o of selectedOptions(s)) for (const [k, v] of Object.entries(o.attr || {})) out[k] += v;
  for (const k of Object.keys(out)) out[k] = clamp(out[k], 0, 100);
  return out;
}

export function needWeights(s) {
  const p = product(s);
  const seg = SEGMENTS[s.concept.segment];
  return { ...p.needs, design: p.needs.design * seg.designW };
}

export function appeal(s) {
  const a = attributes(s);
  const w = needWeights(s);
  let sum = 0, ws = 0;
  for (const k of Object.keys(a)) { sum += a[k] * w[k]; ws += w[k]; }
  return sum / ws;
}

export function predictedRisk(s) {
  // risk from design selection (used when locking design)
  const p = product(s);
  const r = { ...p.baseRisk };
  for (const o of selectedOptions(s)) for (const [k, v] of Object.entries(o.risk || {})) r[k] += v;
  for (const k of Object.keys(r)) r[k] = clamp(r[k], 3, 95);
  return r;
}

export const riskLevel = (v) => (v < PASS_THRESHOLD ? 'low' : v < 45 ? 'mid' : 'high');
export const riskLabel = (v) => ({ low: '低', mid: '中', high: '高' })[riskLevel(v)];

export function requiredCerts(s) {
  return CERTS.filter((c) => c.region === '*' || s.concept.regions.includes(c.region));
}

export function certCost(s, c) {
  const radio = option('radio', s.design.radio);
  return c.kind === 'radio' ? Math.round(c.cost * radio.certMult) : c.cost;
}

export function regionShare(s) {
  return s.concept.regions.reduce((a, r) => a + REGIONS[r].share, 0);
}

export function timingFactor(week) {
  const late = Math.max(0, week - TARGET_WEEK);
  return clamp(1 - late * 0.03, 0.35, 1);
}

export function annualDemand(s, weekOverride) {
  const p = product(s);
  const seg = SEGMENTS[s.concept.segment];
  const ideal = p.prices[s.concept.segment];
  const ap = appeal(s);
  const appealF = Math.pow(ap / 55, seg.appealExp * 2);
  const priceF = Math.pow(ideal / s.concept.price, seg.elasticity);
  const timing = timingFactor(weekOverride ?? s.week);
  return p.market * seg.share * regionShare(s) * appealF * priceF * timing * s.demandMult;
}

// ---------- Phase actions ----------
export function chooseProduct(s, id) {
  s.product = id;
  s.concept.price = PRODUCTS[id].prices.mainstream;
  s.phase = 'concept';
  log(s, `製品「${PRODUCTS[id].name}」の開発プロジェクトを開始。資金 ${fmt$(s.cash)}。`, 'phase');
}

export const RESEARCH = { cost: 15_000, weeks: 2 };

export function doResearch(s) {
  if (s.concept.research) return;
  spend(s, RESEARCH.cost, '市場調査');
  advance(s, RESEARCH.weeks);
  s.concept.research = true;
  log(s, '市場調査完了: 顧客ニーズの重みが判明した。', 'good');
}

export function lockConcept(s) {
  const seg = SEGMENTS[s.concept.segment];
  log(s, `企画確定: ${seg.name} / 価格 $${s.concept.price} / 地域 ${s.concept.regions.join(', ')}`, 'phase');
  s.phase = 'design';
  maybeEvent(s, 'design');
}

export function lockDesign(s) {
  const nre = designNre(s);
  spend(s, nre, '設計 NRE');
  advance(s, DESIGN_WEEKS);
  s.risk = predictedRisk(s);
  log(s, `設計凍結。BOM ${fmt$(unitBom(s))}/台。潜在リスクは試作・試験で明らかになる。`, 'phase');
  s.phase = 'evt';
  maybeEvent(s, 'evt');
}

function discover(s, fidelity) {
  const found = [];
  for (const k of Object.keys(RISKS)) {
    if (s.found[k]) continue;
    const r = s.risk[k];
    if (r < 18) continue;
    const p = clamp(fidelity * (r / 45), 0, 0.95);
    if (rand() < p) { s.found[k] = true; found.push(k); }
  }
  return found;
}

export function buildPrototype(s, protoId) {
  const o = PROTO_OPTIONS.find((x) => x.id === protoId);
  spend(s, o.cost, `EVT試作 (${o.name})`);
  advance(s, o.weeks);
  s.evtBuilds += 1;
  const found = discover(s, o.fidelity);
  if (found.length) {
    log(s, `EVT #${s.evtBuilds}: 問題を発見 → ${found.map((k) => RISKS[k].name).join('、')}`, 'warn');
  } else {
    log(s, `EVT #${s.evtBuilds}: 目立った問題は見つからなかった。`, 'info');
  }
  return found;
}

export function fixCost(s, phase = s.phase) {
  const f = FIX_COST[phase];
  return { cost: FIX_BASE_COST * f.mult * (product(s).costScale > 1.5 ? 1.5 : 1), weeks: f.weeks };
}

export function fixRisk(s, k) {
  const { cost, weeks } = fixCost(s);
  spend(s, cost, `${RISKS[k].name} の設計修正 (${FIX_COST[s.phase].label})`);
  advance(s, weeks);
  const before = s.risk[k];
  s.risk[k] = Math.max(3, Math.round(before * 0.45));
  if (s.tested[k] && s.testsRun[k]) s.testsRun[k] = 'stale';
  s.stats.fixes.push({ k, phase: s.phase, cost });
  if (s.phase === 'mfg' && option('enclosure', s.design.enclosure).tooling && (k === 'mech' || k === 'water')) {
    spend(s, 12_000, '金型修正');
  }
  log(s, `${RISKS[k].name} を修正: リスク ${before} → ${s.risk[k]}`, 'good');
}

export function advanceToDVT(s) {
  s.phase = 'dvt';
  log(s, 'EVT 完了。DVT フェーズへ。', 'phase');
  maybeEvent(s, 'dvt');
}

export function buildDVT(s) {
  spend(s, DVT_BUILD.cost, 'DVT 試作機製作');
  advance(s, DVT_BUILD.weeks);
  s.dvtBuilt = true;
  log(s, 'DVT 試作機 30台が完成。信頼性試験を選択しよう。', 'info');
}

export function testsPlan(ids) {
  const sel = TESTS.filter((t) => ids.includes(t.id));
  return { cost: sel.reduce((a, t) => a + t.cost, 0), weeks: sel.reduce((a, t) => Math.max(a, t.weeks), 0), sel };
}

export function runTests(s, ids) {
  const { cost, weeks, sel } = testsPlan(ids);
  spend(s, cost, `信頼性試験 ${sel.length} 項目`);
  advance(s, weeks);
  const results = [];
  for (const t of sel) {
    if (!t.risk) {
      if (!s.userTested) {
        s.userTested = true;
        s.bonus.design += 6; s.bonus.perf += 4;
        log(s, 'ユーザビリティテストで操作性を改善 (デザイン+6, 性能+4)', 'good');
      } else log(s, 'ユーザビリティテスト: 新しい知見はなかった。', 'info');
      continue;
    }
    const v = s.risk[t.risk];
    s.found[t.risk] = true;
    s.tested[t.risk] = true;
    const pass = v < PASS_THRESHOLD;
    s.testsRun[t.risk] = pass ? 'pass' : 'fail';
    results.push({ t, v, pass });
    log(s, `${t.name}: ${pass ? '合格' : '不合格'} (リスク ${v})`, pass ? 'good' : 'bad');
  }
  return results;
}

export function advanceToCert(s) {
  s.phase = 'cert';
  for (const c of requiredCerts(s)) s.certs[c.id] = s.certs[c.id] || 'todo';
  log(s, 'DVT 完了。認証フェーズへ。', 'phase');
  maybeEvent(s, 'cert');
}

export function certPlan(s) {
  const todo = requiredCerts(s).filter((c) => s.certs[c.id] !== 'pass');
  return { todo, cost: todo.reduce((a, c) => a + certCost(s, c), 0), weeks: todo.reduce((a, c) => Math.max(a, c.weeks), 0) };
}

export function runCerts(s) {
  const { todo, cost, weeks } = certPlan(s);
  spend(s, cost, `認証試験 ${todo.length} 件`);
  advance(s, weeks);
  const radio = option('radio', s.design.radio);
  for (const c of todo) {
    const r = c.kind === 'radio' ? s.risk.emc : s.risk.battery;
    let p = clamp((r - 15) / 60, 0, 0.92);
    if (c.kind === 'radio') p *= radio.certMult < 1 ? 0.6 : 1;
    const pass = rand() >= p;
    s.certs[c.id] = pass ? 'pass' : 'fail';
    if (!pass) s.found[c.kind === 'radio' ? 'emc' : 'battery'] = true;
    log(s, `${c.name}: ${pass ? '取得' : '不合格'}`, pass ? 'good' : 'bad');
  }
}

export const allCertsPassed = (s) => requiredCerts(s).every((c) => s.certs[c.id] === 'pass');

export function advanceToMfg(s) {
  s.phase = 'mfg';
  const f = FACTORIES.find((x) => x.id === s.mfg.factory);
  s.mfg.qty = Math.max(s.mfg.qty, f.moq);
  log(s, '全認証を取得。量産準備へ。', 'phase');
  maybeEvent(s, 'mfg');
}

export function runPVT(s) {
  spend(s, PVT.cost, 'PVT パイロット生産');
  advance(s, PVT.weeks);
  s.mfg.pvtDone = true;
  const found = discover(s, PVT.fidelity);
  log(s, `PVT 完了: 量産工程を検証し歩留まり改善。${found.length ? '新たな問題: ' + found.map((k) => RISKS[k].name).join('、') : ''}`, found.length ? 'warn' : 'good');
}

export function mfgPlan(s) {
  const f = FACTORIES.find((x) => x.id === s.mfg.factory);
  const qc = QC.find((x) => x.id === s.mfg.qc);
  const enc = option('enclosure', s.design.enclosure);
  const qty = Math.max(f.moq, Math.round(s.mfg.qty || 0));
  let tooling = null, toolCost = 0, toolWeeks = 0, toolSets = 0;
  if (enc.tooling) {
    tooling = TOOLING.find((x) => x.id === s.mfg.tooling);
    toolSets = Math.ceil(qty / tooling.shots);
    toolCost = tooling.cost * toolSets;
    toolWeeks = tooling.weeks;
  }
  const bom = unitBom(s);
  const unit = bom + f.assembly + f.ship + qc.perUnit;
  const yieldRate = clamp(f.yield + (s.mfg.pvtDone ? PVT.yieldBonus : -PVT.skipPenalty), 0.5, 0.995);
  const prodCost = unit * qty;
  const weeks = toolWeeks + f.lead;
  const deposit = prodCost * DEPOSIT_RATE;
  const budget = s.cash - weeks * WEEKLY_BURN - toolCost - MARKETING[1].cost;
  const maxQty = Math.max(0, Math.floor(budget / (unit * DEPOSIT_RATE) / 500) * 500);
  return { f, qc, enc, qty, tooling, toolSets, toolCost, toolWeeks, bom, unit, yieldRate, prodCost, deposit, balance: prodCost - deposit,
    total: toolCost + prodCost, upfront: toolCost + deposit, weeks, maxQty };
}

export function startProduction(s) {
  const plan = mfgPlan(s);
  if (plan.toolCost) spend(s, plan.toolCost, `金型 (${plan.tooling.name} ×${plan.toolSets})`);
  spend(s, plan.deposit, `量産 ${plan.qty.toLocaleString()} 台 (前金 ${DEPOSIT_RATE * 100}%)`);
  s.payable = plan.balance;
  advance(s, plan.weeks);
  const defective = Math.round(plan.qty * (1 - plan.yieldRate));
  const escaped = Math.round(defective * plan.qc.escape);
  const scrapped = defective - escaped;
  s.mfg.produced = { qty: plan.qty, defective, escaped, scrapped, sellable: plan.qty - scrapped, unit: plan.unit, yieldRate: plan.yieldRate, escapeRate: escaped / Math.max(1, plan.qty - scrapped) };
  log(s, `量産完了: ${plan.qty.toLocaleString()} 台 (歩留まり ${(plan.yieldRate * 100).toFixed(1)}%、廃棄 ${scrapped}、不良流出 ${escaped})`, 'phase');
  s.phase = 'launch';
  maybeEvent(s, 'launch');
}

// ---------- Financing ----------
export const LOAN = { amount: 250_000, repay: 325_000 };
export function takeLoan(s) {
  if (s.loan) return;
  s.cash += LOAN.amount;
  s.loan = LOAN.repay;
  log(s, `つなぎ融資 ${fmt$(LOAN.amount)} を調達（1年後に ${fmt$(LOAN.repay)} を返済）`, 'event');
}

// ---------- Launch simulation ----------
export function fieldFailureRate(s) {
  let r = 0;
  for (const k of Object.keys(RISKS)) r += Math.pow(s.risk[k] / 100, 2) * 0.09;
  return r + (s.mfg.produced ? s.mfg.produced.escapeRate : 0);
}

export function launch(s) {
  const m = MARKETING.find((x) => x.id === s.marketing);
  spend(s, m.cost, `マーケティング (${m.name})`);
  const p = product(s);
  const prod = s.mfg.produced;
  const wholesale = s.concept.price * WHOLESALE_RATE;
  const failRate = fieldFailureRate(s);
  const ap = appeal(s);
  let stars = clamp(1 + (ap / 100) * 4.6 - failRate * 22, 1, 5);
  const annual = annualDemand(s) * m.mult * clamp(0.75 + (stars - 3) * 0.15, 0.4, 1.2);

  // Battery recall check
  let recallMonth = null;
  if (s.risk.battery > 40 && rand() < (s.risk.battery - 40) / 50) recallMonth = 2 + Math.floor(rand() * 6);

  let inv = prod.sellable;
  const months = [];
  let sold = 0, revenue = 0, returns = 0, returnCost = 0;
  const weights = Array.from({ length: 12 }, (_, i) => Math.pow(0.88, i));
  const wsum = weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < 12; i++) {
    let demand = Math.round(annual * weights[i] / wsum * (0.9 + rand() * 0.2));
    if (recallMonth !== null && i >= recallMonth) demand = 0;
    const units = Math.min(inv, demand);
    inv -= units;
    const ret = Math.round(units * failRate);
    sold += units; returns += ret;
    revenue += units * wholesale;
    returnCost += ret * (wholesale + 12);
    months.push({ demand, units, inv, ret });
  }
  let recallCost = 0;
  if (recallMonth !== null) {
    recallCost = sold * (wholesale * 0.6 + 25) + 50_000;
    stars = Math.min(stars, 1.5);
  }
  const salvage = inv * prod.unit * 0.3;
  const net = revenue - returnCost - recallCost + salvage;
  s.cash += net - s.loan - s.payable;
  const lostSales = months.reduce((a, x) => a + Math.max(0, x.demand - x.units), 0);
  s.result = {
    months, sold, revenue, returns, returnCost, recallMonth, recallCost, salvage, leftover: inv, lostSales,
    stars, failRate, appeal: ap, wholesale, annual, profit: s.cash - START_CASH, launchWeek: s.week, loanRepay: s.loan, payable: s.payable,
  };
  log(s, `発売! 12ヶ月で ${sold.toLocaleString()} 台販売、売上 ${fmt$(revenue)}`, 'phase');
  if (recallMonth !== null) log(s, `⚠️ 発売${recallMonth + 1}ヶ月目に電池発火事故 → リコール (${fmt$(-recallCost)})`, 'bad');
  s.result.grade = grade(s);
  s.result.lessons = lessons(s);
  s.phase = 'result';
}

export function grade(s) {
  const r = s.result;
  const roi = r.profit / START_CASH;
  let score = roi * 80 + (r.stars - 3) * 15;
  if (r.recallMonth !== null) score -= 30;
  const g = score >= 80 ? 'S' : score >= 45 ? 'A' : score >= 15 ? 'B' : score >= -10 ? 'C' : 'D';
  return { g, score: Math.round(score), roi };
}

export function lessons(s) {
  const out = [];
  const r = s.result;
  const untested = Object.keys(RISKS).filter((k) => !s.tested[k] && s.risk[k] >= PASS_THRESHOLD);
  if (untested.length) out.push(`未試験のまま出荷した高リスク項目: ${untested.map((k) => RISKS[k].name).join('、')}。DVTで試験していれば発見できた。`);
  const late = s.stats.fixes.filter((f) => f.phase === 'cert' || f.phase === 'mfg');
  if (late.length) out.push(`後工程（認証/量産）で ${late.length} 件の修正を行い ${fmt$(late.reduce((a, f) => a + f.cost, 0))} を費やした。EVTで見つければ 1/5〜1/10 の費用で済んだ（10倍の法則）。`);
  if (s.week > TARGET_WEEK) out.push(`発売が目標より ${s.week - TARGET_WEEK} 週遅れ、需要が ${Math.round((1 - timingFactor(s.week)) * 100)}% 減少した。スケジュールもコストの一部。`);
  if (r.recallMonth !== null) out.push('電池安全リスクを放置した結果リコールが発生。安全に関わる項目は最優先で検証すべき。');
  if (r.leftover > r.sold * 0.3) out.push(`在庫 ${r.leftover.toLocaleString()} 台が売れ残った。需要予測に対して生産数が過大だった。`);
  if (r.lostSales > r.sold * 0.2) out.push(`在庫切れで ${r.lostSales.toLocaleString()} 台の販売機会を逃した。生産数が少なすぎた。`);
  if (s.mfg.produced && s.mfg.produced.escaped > 0 && s.mfg.qc === 'none') out.push('出荷検査なしで不良品が市場に流出した。QCは安い保険。');
  if (!s.mfg.pvtDone) out.push('PVTを省略したため量産歩留まりが低下した。');
  if (r.failRate > 0.06) out.push(`市場故障率 ${(r.failRate * 100).toFixed(1)}% は高すぎる。返品とレビュー悪化で利益が削られた。`);
  if (!out.length) out.push('見事なプロジェクト運営！ リスクを早期に潰し、適切な量を適切なタイミングで市場に届けた。');
  return out;
}

// ---------- Random events ----------
export const EVENTS = [
  {
    id: 'shortage', at: ['evt', 'dvt', 'mfg'], title: '半導体不足', icon: '🧩',
    text: '主要SoCのリードタイムが急に延びた。ブローカーから割高で買うか、入荷を待つか？',
    choices: [
      { label: 'ブローカーから調達 ($25,000)', cost: 25_000, apply: (s) => {} },
      { label: '入荷を待つ (+4週)', weeks: 4, apply: (s) => {} },
    ],
  },
  {
    id: 'fx', at: ['design', 'evt', 'mfg'], title: '為替変動', icon: '💱',
    text: '急激な円安/ドル高で部品調達コストが上昇した。',
    choices: [{ label: '受け入れる (BOM +6%)', apply: (s) => { s.costMult *= 1.06; } }],
  },
  {
    id: 'competitor', at: ['dvt', 'cert', 'launch'], title: '競合の新製品', icon: '🥊',
    text: '大手競合が類似製品を発表した。市場の注目が奪われる。',
    choices: [
      { label: '静観する (需要 -12%)', apply: (s) => { s.demandMult *= 0.88; } },
      { label: '機能を追加して差別化 ($30,000, +2週, 性能+8)', cost: 30_000, weeks: 2, apply: (s) => { s.bonus.perf += 8; s.risk.fw = Math.min(95, s.risk.fw + 5); } },
    ],
  },
  {
    id: 'engineer', at: ['evt', 'dvt'], title: 'キーエンジニアの退職', icon: '🚪',
    text: 'ファームウェアのリードエンジニアが退職を申し出た。',
    choices: [
      { label: '引き留める (ボーナス $20,000)', cost: 20_000, apply: (s) => {} },
      { label: '見送る (ファームリスク +12)', apply: (s) => { s.risk.fw = Math.min(95, s.risk.fw + 12); } },
    ],
  },
  {
    id: 'investor', at: ['design', 'dvt', 'cert'], title: '投資家からの関心', icon: '💼',
    text: 'デモを見た投資家が追加出資を申し出た。ただし早期発売を求めている。',
    choices: [
      { label: '受ける (+$150,000、短納期の圧力で需要 -5%)', cash: 150_000, apply: (s) => { s.demandMult *= 0.95; } },
      { label: '断る', apply: (s) => {} },
    ],
  },
  {
    id: 'tariff', at: ['mfg'], title: '関税の引き上げ', icon: '🛃',
    text: '輸入品に対する関税が引き上げられた。生産地によって影響が異なる。',
    choices: [{ label: '了解', apply: (s) => { if (s.mfg.factory === 'sz') s.costMult *= 1.08; } }],
    note: '深圳 EMS を選ぶと BOM +8%。',
  },
  {
    id: 'influencer', at: ['launch'], title: 'インフルエンサーの紹介', icon: '📣',
    text: '有名レビュアーが試作機を気に入り、動画で紹介してくれることになった！',
    choices: [{ label: 'やった！ (需要 +15%)', apply: (s) => { s.demandMult *= 1.15; } }],
  },
  {
    id: 'supplier', at: ['evt', 'dvt', 'mfg'], title: 'サプライヤー品質問題', icon: '⚠️',
    text: 'コネクタのサプライヤーで不良ロットが発覚した。代替品の評価が必要。',
    choices: [
      { label: '代替品を評価 ($12,000, +1週)', cost: 12_000, weeks: 1, apply: (s) => {} },
      { label: 'そのまま使う (機械強度リスク +10)', apply: (s) => { s.risk.mech = Math.min(95, s.risk.mech + 10); } },
    ],
  },
];

export function maybeEvent(s, phase) {
  if (rand() > 0.45) return;
  const pool = EVENTS.filter((e) => e.at.includes(phase) && !s.stats.eventsSeen.includes(e.id));
  if (!pool.length) return;
  const e = pool[Math.floor(rand() * pool.length)];
  s.stats.eventsSeen.push(e.id);
  s.pendingEvent = e.id;
}

export function resolveEvent(s, idx) {
  const e = EVENTS.find((x) => x.id === s.pendingEvent);
  if (!e) return;
  const c = e.choices[idx];
  if (c.cost) spend(s, c.cost);
  if (c.cash) s.cash += c.cash;
  if (c.weeks) advance(s, c.weeks);
  c.apply(s);
  log(s, `イベント「${e.title}」: ${c.label}`, 'event');
  s.pendingEvent = null;
}

export function eventChoiceAffordable(s, c) {
  return canAfford(s, c.cost || 0, c.weeks || 0);
}
