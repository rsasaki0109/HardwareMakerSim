// Static game data: products, design options, tests, certifications, factories, glossary.

export const START_CASH = 1_500_000;
export const WEEKLY_BURN = 8_000; // team salary + office per week
export const TARGET_WEEK = 44;    // holiday-season launch window
export const BASE_DESIGN_NRE = 40_000;
export const DESIGN_WEEKS = 6;
export const WHOLESALE_RATE = 0.65; // share of retail price the maker receives

export const ATTRS = {
  perf: '性能',
  battery: '電池持ち',
  durability: '耐久性',
  design: 'デザイン',
};

export const RISKS = {
  thermal: { name: '熱設計', en: 'Thermal', icon: '🌡️' },
  mech: { name: '機械強度', en: 'Mechanical', icon: '🔩' },
  emc: { name: 'EMC/電波', en: 'EMC/RF', icon: '📡' },
  battery: { name: '電池安全', en: 'Battery', icon: '🔋' },
  water: { name: '防水', en: 'Ingress', icon: '💧' },
  fw: { name: 'ファームウェア', en: 'Firmware', icon: '💾' },
};

export const PRODUCTS = {
  watch: {
    id: 'watch', name: 'スマートウォッチ', en: 'Smartwatch', icon: '⌚',
    desc: '小型・防水・長時間駆動が鍵。限られた筐体に部品を詰め込むため、熱と電池が難所。',
    market: 90_000, baseBom: 14, costScale: 1.0,
    prices: { budget: 89, mainstream: 199, premium: 399 },
    baseRisk: { thermal: 22, mech: 15, emc: 25, battery: 25, water: 30, fw: 25 },
    needs: { perf: 1.0, battery: 1.4, durability: 1.0, design: 1.3 },
  },
  speaker: {
    id: 'speaker', name: 'Bluetoothスピーカー', en: 'BT Speaker', icon: '🔊',
    desc: '音質・電池・アウトドアでの耐久性が評価軸。構造は比較的シンプルで入門向き。',
    market: 140_000, baseBom: 8, costScale: 0.6,
    prices: { budget: 39, mainstream: 99, premium: 249 },
    baseRisk: { thermal: 12, mech: 22, emc: 20, battery: 20, water: 25, fw: 15 },
    needs: { perf: 1.3, battery: 1.2, durability: 1.2, design: 0.9 },
  },
  robot: {
    id: 'robot', name: 'ロボット掃除機', en: 'Robot Vacuum', icon: '🤖',
    desc: 'モーター・センサー・ナビゲーションの複合製品。機構とファームの難易度が高い上級者向け。',
    market: 55_000, baseBom: 70, costScale: 2.2,
    prices: { budget: 199, mainstream: 399, premium: 799 },
    baseRisk: { thermal: 25, mech: 35, emc: 22, battery: 28, water: 8, fw: 35 },
    needs: { perf: 1.4, battery: 1.1, durability: 1.3, design: 0.7 },
  },
};

export const SEGMENTS = {
  budget: { name: 'エントリー (低価格)', share: 0.5, elasticity: 2.2, appealExp: 0.8, designW: 0.6 },
  mainstream: { name: 'メインストリーム', share: 0.35, elasticity: 1.6, appealExp: 1.2, designW: 1.0 },
  premium: { name: 'プレミアム', share: 0.15, elasticity: 1.0, appealExp: 1.8, designW: 1.5 },
};

export const REGIONS = {
  US: { name: '北米 🇺🇸', share: 0.4 },
  EU: { name: '欧州 🇪🇺', share: 0.35 },
  JP: { name: '日本 🇯🇵', share: 0.25 },
};

// Design choices. cost = unit BOM cost (USD, scaled by product.costScale), nre = one-time engineering cost.
export const DESIGN = [
  {
    id: 'soc', name: 'プロセッサ (SoC/MCU)',
    tip: '処理能力と消費電力・発熱はトレードオフ。高性能チップほど放熱設計とファームの複雑さが増す。',
    options: [
      { id: 'low', name: '低消費電力MCU', sub: 'Cortex-M4クラス', cost: 3, attr: { perf: -15, battery: 15 }, risk: { thermal: -10, fw: 5 } },
      { id: 'mid', name: 'ミドルレンジSoC', sub: 'Cortex-A7クラス', cost: 9, attr: { perf: 5 }, risk: {} },
      { id: 'high', name: 'ハイエンドSoC', sub: 'Cortex-A55 + NPU', cost: 22, attr: { perf: 25, battery: -15 }, risk: { thermal: 20, fw: 10 } },
    ],
  },
  {
    id: 'battery', name: 'バッテリー',
    tip: '大容量ほど駆動時間は伸びるが、重く大きくなり、安全対策（保護回路・セル品質）の重要度が上がる。',
    options: [
      { id: 'small', name: '小容量セル', sub: '軽量・薄型', cost: 2, attr: { battery: -15, design: 5 }, risk: { battery: -5 } },
      { id: 'std', name: '標準容量セル', sub: 'バランス型', cost: 4, attr: {}, risk: {} },
      { id: 'large', name: '大容量セル', sub: '長時間駆動', cost: 7, attr: { battery: 20, design: -10 }, risk: { battery: 12, thermal: 5 } },
    ],
  },
  {
    id: 'radio', name: '無線方式',
    tip: '認証済み無線モジュールは単価が高いが、電波認証（モジュラー認証）が楽でEMCリスクも低い。チップダウンは安いが高周波設計の腕が要る。',
    options: [
      { id: 'ble_mod', name: 'BLE 認証済みモジュール', sub: '単価高・認証が楽', cost: 4, attr: {}, risk: { emc: -10 }, certMult: 0.4 },
      { id: 'ble_chip', name: 'BLE チップダウン', sub: '単価安・RF設計が必要', cost: 1.5, nre: 15_000, attr: {}, risk: { emc: 18 }, certMult: 1.0 },
      { id: 'wifi_mod', name: 'Wi-Fi + BLE モジュール', sub: 'クラウド連携・高機能', cost: 7, attr: { perf: 10, battery: -10 }, risk: { emc: 0, fw: 8 }, certMult: 0.5 },
    ],
  },
  {
    id: 'pcb', name: '基板 (PCB)',
    tip: '層数を増やすとGNDプレーンを確保でき、ノイズ（EMC）に強く小型化もしやすいが、単価が上がる。',
    options: [
      { id: 'l2', name: '2層基板', sub: '最安', cost: 1, attr: { design: -5 }, risk: { emc: 20 } },
      { id: 'l4', name: '4層基板', sub: '標準', cost: 2.5, attr: {}, risk: {} },
      { id: 'hdi', name: '6層 HDI基板', sub: '高密度・小型', cost: 6, attr: { design: 8 }, risk: { emc: -10 } },
    ],
  },
  {
    id: 'enclosure', name: '筐体 (エンクロージャ)',
    tip: '射出成形は単価が安いが金型（ツーリング）が必要。CNCアルミは金型不要で高級感があるが単価が高く、金属がアンテナを遮蔽しやすい。',
    options: [
      { id: 'abs', name: 'ABS 射出成形', sub: '金型必要・最安', cost: 2, tooling: true, attr: { design: -5 }, risk: { mech: 5 }, color: '#2b2f36' },
      { id: 'pcgf', name: 'PC+ガラス繊維 射出成形', sub: '金型必要・高強度', cost: 3.5, tooling: true, attr: { durability: 10 }, risk: { mech: -8 }, color: '#e4e7eb' },
      { id: 'alu', name: 'アルミ CNC削り出し', sub: '金型不要・高級', cost: 18, tooling: false, attr: { design: 20, durability: 10 }, risk: { emc: 12, thermal: -10 }, color: '#aab3bd' },
    ],
  },
  {
    id: 'seal', name: '防水・防塵',
    tip: '防水等級を上げるにはガスケットや超音波溶着など構造の工夫が必要。等級なしは安いが屋外使用で故障しやすい。',
    options: [
      { id: 'none', name: '防水なし', sub: 'IPX0', cost: 0, attr: { durability: -10 }, risk: { water: 30 } },
      { id: 'ipx4', name: '生活防水', sub: 'IPX4', cost: 1, attr: {}, risk: {} },
      { id: 'ip67', name: '完全防水', sub: 'IP67 ガスケット+溶着', cost: 3, nre: 10_000, attr: { durability: 15 }, risk: { water: -15, mech: 5 } },
    ],
  },
  {
    id: 'firmware', name: 'ファームウェア開発体制',
    tip: '自動テスト（CI）やOTAアップデート基盤への投資は初期費用がかかるが、市場でのバグを大きく減らす。',
    options: [
      { id: 'outsource', name: '最小限の外注', sub: 'NRE 安', cost: 0, nre: 20_000, attr: { perf: -5 }, risk: { fw: 20 } },
      { id: 'inhouse', name: '社内開発', sub: '標準', cost: 0, nre: 50_000, attr: {}, risk: {} },
      { id: 'ci', name: '社内開発 + 自動テスト/OTA', sub: '品質重視', cost: 0.5, nre: 90_000, attr: { perf: 5 }, risk: { fw: -20 } },
    ],
  },
];

export const PROTO_OPTIONS = [
  { id: 'devboard', name: '開発ボード + 3Dプリント筐体', sub: 'Works-like / Looks-like 分離', cost: 8_000, weeks: 2, fidelity: 0.35,
    note: '安く速いが、実機とは部品配置も材料も違うため見つかる問題は限られる。' },
  { id: 'protopcb', name: '試作基板 + CNC/3Dプリント筐体', sub: 'EVT 標準', cost: 25_000, weeks: 4, fidelity: 0.6,
    note: '実際の回路設計を検証できる。一般的なEVTビルド。' },
  { id: 'softtool', name: '試作基板 + 簡易金型成形品', sub: '量産に近い試作', cost: 60_000, weeks: 6, fidelity: 0.85,
    note: '量産に近い材料・工法で作るため、多くの問題を早期に発見できる。高価。' },
];

export const DVT_BUILD = { cost: 30_000, weeks: 3 };

export const TESTS = [
  { id: 'thermal', risk: 'thermal', name: '熱・環境試験', sub: '恒温槽で高温/低温動作', cost: 8_000, weeks: 1 },
  { id: 'mech', risk: 'mech', name: '落下・振動試験', sub: '1.2m 落下 × 26方向', cost: 6_000, weeks: 1 },
  { id: 'emc', risk: 'emc', name: 'EMC プリスキャン', sub: '認証前の放射ノイズ測定', cost: 10_000, weeks: 1 },
  { id: 'battery', risk: 'battery', name: '電池安全試験', sub: '過充電・短絡・釘刺し', cost: 12_000, weeks: 2 },
  { id: 'water', risk: 'water', name: '防水試験', sub: 'IPX 噴流/浸水試験', cost: 5_000, weeks: 1 },
  { id: 'fw', risk: 'fw', name: 'ファーム長時間ストレス試験', sub: '72時間エージング + 自動回帰', cost: 7_000, weeks: 2 },
  { id: 'user', risk: null, name: 'ユーザビリティテスト', sub: '実ユーザー20名による評価', cost: 10_000, weeks: 2 },
];

export const PASS_THRESHOLD = 25; // risk below this passes a test

// Rule of 10: cost of fixing a problem grows the later it is found.
export const FIX_COST = {
  evt: { mult: 1, weeks: 1, label: 'EVT' },
  dvt: { mult: 3, weeks: 2, label: 'DVT' },
  cert: { mult: 5, weeks: 2, label: '認証' },
  mfg: { mult: 10, weeks: 3, label: 'PVT/量産' },
};
export const FIX_BASE_COST = 5_000;

export const CERTS = [
  { id: 'fcc', name: 'FCC Part 15', region: 'US', kind: 'radio', cost: 12_000, weeks: 3, desc: '米国の電波・EMC規制' },
  { id: 'ce', name: 'CE (RED)', region: 'EU', kind: 'radio', cost: 15_000, weeks: 3, desc: '欧州の無線機器指令' },
  { id: 'telec', name: '技適 (電波法)', region: 'JP', kind: 'radio', cost: 8_000, weeks: 2, desc: '日本の無線設備の技術基準適合証明' },
  { id: 'pse', name: 'PSE (電安法)', region: 'JP', kind: 'battery', cost: 5_000, weeks: 2, desc: '日本のリチウムイオン電池の安全基準' },
  { id: 'un383', name: 'UN38.3', region: '*', kind: 'battery', cost: 6_000, weeks: 2, desc: 'リチウム電池の輸送安全試験（全地域で必須）' },
];

export const FACTORIES = [
  { id: 'sz', name: '深圳 EMS', sub: '低コスト・大ロット', assembly: 3, yield: 0.91, moq: 3000, lead: 6, ship: 1.5 },
  { id: 'vn', name: 'ベトナム EMS', sub: '中コスト・関税リスク小', assembly: 4.2, yield: 0.93, moq: 2000, lead: 7, ship: 1.8 },
  { id: 'jp', name: '国内工場', sub: '高品質・小ロット', assembly: 10, yield: 0.975, moq: 500, lead: 4, ship: 0.5 },
];

export const TOOLING = [
  { id: 'soft', name: 'アルミ簡易金型', sub: '安い・寿命1万ショット', cost: 15_000, weeks: 2, shots: 10_000 },
  { id: 'hard', name: '鋼材本型', sub: '高い・寿命50万ショット', cost: 60_000, weeks: 6, shots: 500_000 },
];

export const PVT = { cost: 20_000, weeks: 3, fidelity: 0.5, yieldBonus: 0.04, skipPenalty: 0.04 };

export const QC = [
  { id: 'none', name: '出荷検査なし', sub: '不良の80%が市場流出', perUnit: 0, escape: 0.8 },
  { id: 'aql', name: '抜き取り検査 (AQL)', sub: '不良の30%が流出', perUnit: 0.3, escape: 0.3 },
  { id: 'full', name: '全数検査', sub: '不良の5%が流出', perUnit: 1.5, escape: 0.05 },
];

export const MARKETING = [
  { id: 'none', name: '広告なし', sub: '口コミのみ', cost: 0, mult: 0.65 },
  { id: 'std', name: '標準プロモーション', sub: 'SNS + レビュー機材配布', cost: 40_000, mult: 1.0 },
  { id: 'big', name: '大規模キャンペーン', sub: '広告 + 量販店棚確保', cost: 150_000, mult: 1.35 },
];

export const PHASES = [
  { id: 'concept', name: '企画', en: 'Concept' },
  { id: 'design', name: '設計', en: 'Design' },
  { id: 'evt', name: 'EVT', en: 'Engineering Validation' },
  { id: 'dvt', name: 'DVT', en: 'Design Validation' },
  { id: 'cert', name: '認証', en: 'Certification' },
  { id: 'mfg', name: 'PVT/量産', en: 'Manufacturing' },
  { id: 'launch', name: '発売', en: 'Launch' },
];

export const LEARN = {
  start: {
    title: 'ハードウェア開発の流れ',
    body: `ハードウェア製品は「企画 → 設計 → EVT → DVT → 認証 → PVT → 量産(MP) → 発売」という段階を踏んで世に出ます。
ソフトウェアと違い、出荷後の修正は極めて困難です。<b>問題をいかに早く見つけるか</b>がこのゲームの核心です。
チームの人件費は毎週 $${WEEKLY_BURN.toLocaleString()} かかります。時間もお金です。`,
  },
  concept: {
    title: '企画: 誰に、いくらで売るか',
    body: `ターゲット顧客と価格帯を決めます。プレミアム層はデザインと性能を重視し価格に寛容、エントリー層は価格に敏感です。
<b>市場調査</b>にお金をかけると顧客が何を重視するか（ニーズの重み）が分かります。
販売地域を増やすと市場は広がりますが、地域ごとに<b>認証</b>（FCC/CE/技適など）が必要です。`,
  },
  design: {
    title: '設計: トレードオフとBOM',
    body: `部品選定は常にトレードオフです。性能・コスト・消費電力・リスクのバランスを取りましょう。
<b>BOM (Bill of Materials)</b> = 部品表。1台あたりの部品コストで、量産数を掛けると巨額になります。
<b>NRE (Non-Recurring Engineering)</b> = 開発費・金型費など一度だけかかる費用。
選んだ部品が<b>潜在リスク</b>を生みますが、試作・試験をするまでその大きさは分かりません。`,
  },
  evt: {
    title: 'EVT: 動くかどうかの検証',
    body: `<b>EVT (Engineering Validation Test)</b> は「設計どおりに動くか」を確かめる最初の本格試作です。
試作の忠実度が高いほど多くの問題を見つけられますが、費用と時間がかかります。
ここでの設計修正は最も安く済みます。<b>「10倍の法則 (Rule of 10)」</b>: 後工程で見つかるほど修正コストは跳ね上がります。`,
  },
  dvt: {
    title: 'DVT: 設計が要求を満たすかの検証',
    body: `<b>DVT (Design Validation Test)</b> では量産に近い試作機で、信頼性試験（落下・熱・防水・EMC・電池安全など）を行います。
試験は並行して実施でき、期間は最も長い試験に揃います。費用は合計です。
リスク値が ${'25'} 未満なら合格。試験をしなかった項目は<b>リスクを抱えたまま</b>市場に出ることになります。`,
  },
  cert: {
    title: '認証: 売るための許可',
    body: `電波を出す製品は各国の認証が必須です（米国 FCC、欧州 CE、日本 技適）。リチウム電池は輸送のため <b>UN38.3</b>、日本では <b>PSE</b> も必要です。
<b>認証済みモジュール</b>を使うと試験が簡素化されます（モジュラー認証）。
EMCリスクが高いまま認証試験に臨むと不合格になり、修正と再試験で時間とお金を失います。`,
  },
  mfg: {
    title: 'PVT と量産',
    body: `<b>PVT (Production Validation Test)</b> は量産ラインで少量生産し、工程と歩留まりを検証します。
<b>歩留まり (Yield)</b> = 良品率。<b>MOQ</b> = 最小発注数。<b>金型 (Tooling)</b> は射出成形に必要で、寿命（ショット数）があります。
<b>出荷検査 (QC/AQL)</b> を厳しくすると不良品の市場流出が減ります。在庫を作りすぎると売れ残り、少なすぎると機会損失です。`,
  },
  launch: {
    title: '発売: 市場の審判',
    body: `いよいよ発売です。需要は魅力度・価格・発売時期・マーケティングで決まります。
<b>目標発売週 (W${TARGET_WEEK}) に遅れる</b>と年末商戦を逃し、需要が減少します。
見逃した設計リスクは<b>市場故障・返品・リコール</b>として表面化します。`,
  },
};

export const GLOSSARY = [
  ['BOM', 'Bill of Materials。部品表、または1台あたりの部品原価。'],
  ['NRE', 'Non-Recurring Engineering。設計費・金型費など一回限りの費用。'],
  ['EVT', 'Engineering Validation Test。機能が設計どおり動くかを検証する試作段階。'],
  ['DVT', 'Design Validation Test。信頼性・規格適合を検証する、量産に近い試作段階。'],
  ['PVT', 'Production Validation Test。量産ラインで工程と歩留まりを検証する段階。'],
  ['MP', 'Mass Production。量産。'],
  ['DFM', 'Design for Manufacturing。作りやすさを考慮した設計。'],
  ['EMS / CM', '電子機器受託製造サービス / 受託製造業者。'],
  ['MOQ', 'Minimum Order Quantity。最小発注数量。'],
  ['歩留まり (Yield)', '生産数に対する良品の割合。'],
  ['AQL', 'Acceptable Quality Limit。抜き取り検査の合格品質水準。'],
  ['EMC', 'Electromagnetic Compatibility。電磁ノイズを出しすぎず、受けても誤動作しない性質。'],
  ['技適', '日本の電波法に基づく技術基準適合証明。'],
  ['FCC / CE', '米国 / 欧州の規制適合マーク。無線機器は必須。'],
  ['UN38.3', 'リチウム電池の輸送安全性試験。'],
  ['PSE', '日本の電気用品安全法の適合マーク。'],
  ['金型 (Tooling)', '射出成形用の型。高価だが量産では単価を大きく下げる。'],
  ['10倍の法則', '不具合の修正コストは工程が進むごとに約10倍になるという経験則。'],
  ['OTA', 'Over-The-Air。無線でのファームウェア更新。'],
  ['IPコード', '防塵・防水性能の等級（例: IP67）。'],
];
