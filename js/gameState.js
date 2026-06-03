import { crewData } from "./data/crewData.js";
import { roleMap } from "./data/roleData.js";

const RESOURCE_KEYS = ["food", "oxygen", "power", "hull", "morale", "medical", "research"];

export const presets = {
  stable: {
    name: "安定航行チーム",
    difficulty: "初心者向け",
    description: "船長・医者・整備士・農業・警備を揃えた、まず20日生存を目指す編成。",
    roles: {
      aoi: "captain", mao: "doctor", shino: "mechanic", souma: "farmer", kafka: "guard", ren: "guard",
      luna: "worker", furika: "worker", botan: "worker", emma: "worker"
    }
  },
  research: {
    name: "研究開発チーム",
    difficulty: "中級者向け",
    description: "科学者を入れて後半の強化を狙う。食料と反乱が少し怖い。",
    roles: {
      aoi: "captain", furika: "scientist", mao: "doctor", shino: "mechanic",
      ren: "worker", luna: "worker", kafka: "worker", souma: "worker", botan: "worker", emma: "worker"
    }
  },
  field: {
    name: "現場突破チーム",
    difficulty: "上級者向け",
    description: "船長と科学者を外し、医療・修理・食料・警備で強引に耐える編成。",
    roles: {
      mao: "doctor", shino: "mechanic", kafka: "mechanic", souma: "farmer", ren: "guard", aoi: "guard", luna: "farmer",
      furika: "worker", botan: "worker", emma: "worker"
    }
  }
};

export function createInitialState(roleAssignments = presets.stable.roles) {
  return {
    version: "0.1.3",
    day: 1,
    survivedDays: 0,
    resources: {
      food: 100,
      oxygen: 100,
      power: 100,
      hull: 100,
      morale: 70,
      medical: 80,
      research: 0
    },
    crew: crewData.map(member => ({
      ...member,
      alive: true,
      role: roleAssignments[member.id] || "worker"
    })),
    foodZeroDays: 0,
    medicalZeroDays: 0,
    gameOver: false,
    deathReason: "",
    upgrade: null,
    pendingUpgrade: false,
    lastAction: null,
    lastTurnSummary: null,
    logs: [
      { type: "good", text: "宇宙船は出航した。10人の生存日数を伸ばそう。" }
    ]
  };
}

export function validateAssignments(assignments) {
  const counts = {};
  let total = 0;
  const messages = [];

  for (const member of crewData) {
    const roleId = assignments[member.id] || "worker";
    const role = roleMap[roleId];
    if (!role) {
      messages.push(`${member.name}の役職が不正です。`);
      continue;
    }
    counts[roleId] = (counts[roleId] || 0) + 1;
    total += role.cost;
  }

  for (const [roleId, count] of Object.entries(counts)) {
    const role = roleMap[roleId];
    if (role && count > role.max) {
      messages.push(`${role.name}は${role.max}人までです。`);
    }
  }

  if (total > 20) messages.push(`職能ポイントが${total}/20です。20以内にしてください。`);

  return {
    total,
    counts,
    valid: messages.length === 0,
    messages
  };
}

export function getAliveCrew(state) {
  return state.crew.filter(member => member.alive);
}

export function getRoleCounts(state) {
  const counts = { captain: 0, doctor: 0, mechanic: 0, scientist: 0, farmer: 0, guard: 0, worker: 0 };
  for (const member of getAliveCrew(state)) {
    counts[member.role] = (counts[member.role] || 0) + 1;
  }
  return counts;
}

export function getPointTotalFromState(state) {
  return state.crew.reduce((sum, member) => sum + (roleMap[member.role]?.cost || 0), 0);
}

export function clampResources(state) {
  for (const key of RESOURCE_KEYS) {
    if (key === "research") {
      state.resources[key] = Math.max(0, Math.round(state.resources[key]));
    } else {
      state.resources[key] = Math.min(100, Math.max(0, Math.round(state.resources[key])));
    }
  }
}

function addLog(state, text, type = "") {
  state.logs.unshift({ text, type });
  state.logs = state.logs.slice(0, 80);
}

function randomInt(max) {
  return Math.floor(Math.random() * max);
}

function chance(percent) {
  return Math.random() * 100 < percent;
}

function killRandomCrew(state, reason) {
  const alive = getAliveCrew(state);
  if (alive.length === 0) return null;
  const victim = alive[randomInt(alive.length)];
  const target = state.crew.find(member => member.id === victim.id);
  target.alive = false;
  state.resources.morale -= 15;
  addLog(state, `${target.name}が死亡した。原因：${reason}。士気-15。`, "danger");
  return target;
}

function workerBonus(counts) {
  return Math.min(4, Math.floor((counts.worker || 0) / 2));
}

function applyAction(state, actionId, counts) {
  const r = state.resources;
  const bonus = workerBonus(counts);
  state.lastAction = actionId;

  switch (actionId) {
    case "food": {
      const gain = 15 + bonus + counts.farmer * 5;
      r.food += gain;
      r.power -= 5;
      addLog(state, `食料確保を実行。食料+${gain}、電力-5。`, "good");
      break;
    }
    case "oxygen": {
      const gain = 18 + bonus + counts.mechanic * 4 + counts.scientist * 2;
      const moraleLoss = Math.max(0, 2 - counts.captain);
      r.oxygen += gain;
      r.power -= 8;
      r.morale -= moraleLoss;
      addLog(state, `酸素生成を実行。酸素+${gain}、電力-8、士気-${moraleLoss}。この日の酸素消費も半減。`, "good");
      break;
    }
    case "power": {
      const gain = 18 + bonus + counts.mechanic * 3 + counts.scientist * 3 + (state.upgrade === "power" ? 6 : 0);
      const oxygenLoss = Math.max(1, 3 - counts.mechanic);
      const moraleLoss = Math.max(0, 2 - counts.captain);
      r.power += gain;
      r.oxygen -= oxygenLoss;
      r.morale -= moraleLoss;
      addLog(state, `電力生成を実行。電力+${gain}、酸素-${oxygenLoss}、士気-${moraleLoss}。`, "good");
      break;
    }
    case "repair": {
      const gain = 12 + bonus + counts.mechanic * 5;
      r.hull += gain;
      r.food -= 3;
      addLog(state, `船体修理を実行。船体耐久+${gain}、食料-3。`, "good");
      break;
    }
    case "medical": {
      const gain = 12 + bonus + counts.doctor * 5;
      r.medical += gain;
      r.power -= 5;
      addLog(state, `医療対応を実行。医療状態+${gain}、電力-5。`, "good");
      break;
    }
    case "research": {
      const gain = 10 + bonus + counts.scientist * 5;
      r.research += gain;
      r.power -= 5;
      addLog(state, `研究開発を実行。研究値+${gain}、電力-5。`, "good");
      break;
    }
    case "rest": {
      const gain = 10 + counts.captain * 3;
      r.morale += gain;
      r.food -= 2;
      addLog(state, `休息を実行。士気+${gain}、食料-2。`, "good");
      break;
    }
    case "explore": {
      const guardBonus = counts.guard * 5;
      const scientistBonus = counts.scientist * 5;
      const roll = Math.random() * 100;
      if (roll < 15 + scientistBonus) {
        r.food += 20;
        r.power += 15;
        r.morale += 3;
        addLog(state, "外部探索が大成功。食料+20、電力+15、士気+3。", "good");
      } else if (roll < 50 + scientistBonus) {
        const keys = ["food", "oxygen", "power", "hull"];
        const key = keys[randomInt(keys.length)];
        r[key] += 15 + bonus;
        addLog(state, `外部探索が成功。${resourceName(key)}+${15 + bonus}。`, "good");
      } else if (roll < 80 + guardBonus) {
        r.morale -= 5;
        addLog(state, "外部探索は失敗。何も得られず、士気-5。", "warning");
      } else {
        r.medical -= 15;
        addLog(state, "外部探索で事故発生。医療状態-15。", "danger");
        const deathChance = Math.max(5, 25 - counts.guard * 8);
        if (chance(deathChance)) killRandomCrew(state, "外部探索中の事故");
      }
      break;
    }
    default:
      addLog(state, "不明な行動が選ばれたため、何もしなかった。", "warning");
  }
}

function applyDailyConsumption(state, actionId, counts) {
  const aliveCount = getAliveCrew(state).length;
  const r = state.resources;

  const oxygenBase = Math.max(1, Math.ceil(aliveCount * 0.75) - (state.upgrade === "oxygen" ? 2 : 0));
  const oxygenCost = actionId === "oxygen" ? Math.ceil(oxygenBase / 2) : oxygenBase;
  const powerCost = Math.max(1, 5 - (state.upgrade === "power" ? 2 : 0));
  const moraleCost = Math.max(0, 1 - counts.captain);

  r.food -= aliveCount;
  r.oxygen -= oxygenCost;
  r.power -= powerCost;
  r.morale -= moraleCost;

  addLog(state, `基本消費：食料-${aliveCount}、酸素-${oxygenCost}、電力-${powerCost}、士気-${moraleCost}。`);
}

function applyRoleEffects(state, counts) {
  const r = state.resources;

  const farmBonus = state.upgrade === "farm" ? 2 : 0;
  const foodGain = counts.farmer * (4 + farmBonus);
  const medicalGain = counts.doctor * 3;
  const hullGain = counts.mechanic * 3;
  const oxygenGain = counts.mechanic * (state.upgrade === "oxygen" ? 2 : 1);
  const powerGain = counts.scientist * (state.upgrade === "power" ? 2 : 1) + (r.power <= 50 ? counts.mechanic : 0);
  const researchGain = counts.scientist * 3;

  if (foodGain) r.food += foodGain;
  if (medicalGain) r.medical += medicalGain;
  if (hullGain) r.hull += hullGain;
  if (oxygenGain) r.oxygen += oxygenGain;
  if (powerGain) r.power += powerGain;
  if (researchGain) r.research += researchGain;

  const parts = [];
  if (foodGain) parts.push(`食料+${foodGain}`);
  if (medicalGain) parts.push(`医療+${medicalGain}`);
  if (hullGain) parts.push(`船体+${hullGain}`);
  if (oxygenGain) parts.push(`酸素+${oxygenGain}`);
  if (powerGain) parts.push(`電力+${powerGain}`);
  if (researchGain) parts.push(`研究+${researchGain}`);
  if (parts.length) addLog(state, `役職効果：${parts.join("、")}。`, "good");
}

function processRandomEvent(state, counts) {
  if (!chance(70)) {
    addLog(state, "夜は静かだった。大きなトラブルは起きなかった。");
    return;
  }

  const events = [
    oxygenLeak,
    foodContamination,
    meteorStrike,
    infection,
    crewArgument,
    mutinyWarning,
    powerShort,
    rescueSignal,
    storageFound,
    nightmare
  ];
  events[randomInt(events.length)](state, counts);
}

function oxygenLeak(state, counts) {
  let loss = 16;
  if (counts.mechanic > 0) loss = Math.ceil(loss / 2);
  if (state.resources.hull < 50) loss += 8;
  state.resources.oxygen -= loss;
  addLog(state, `イベント：酸素漏れ。酸素-${loss}${counts.mechanic > 0 ? "。整備士が被害を抑えた。" : "。整備士がいないため被害が大きい。"}`, "danger");
}

function foodContamination(state, counts) {
  let loss = 20;
  if (counts.doctor > 0 || counts.farmer > 0) loss = Math.ceil(loss / 2);
  state.resources.food -= loss;
  state.resources.medical -= 5;
  addLog(state, `イベント：食料汚染。食料-${loss}、医療-5。`, "danger");
}

function meteorStrike(state, counts) {
  let loss = 15;
  if (counts.mechanic > 0) loss -= 5;
  state.resources.hull -= loss;
  addLog(state, `イベント：小規模な隕石衝突。船体-${loss}。`, "danger");
  if (chance(25)) {
    state.resources.power -= 10;
    addLog(state, "衝撃で配電系にも異常。電力-10。", "warning");
  }
}

function infection(state, counts) {
  let loss = 20;
  if (counts.doctor > 0) loss = 10;
  state.resources.medical -= loss;
  addLog(state, `イベント：感染症発生。医療-${loss}${counts.doctor > 0 ? "。医者が拡大を抑えた。" : "。医者不在で危険。"}`, "danger");
  if (state.resources.medical < 40 && chance(25)) killRandomCrew(state, "感染症の悪化");
}

function crewArgument(state, counts) {
  let loss = 15;
  if (counts.captain > 0 || counts.guard > 0) loss = Math.ceil(loss / 2);
  state.resources.morale -= loss;
  addLog(state, `イベント：乗組員の口論。士気-${loss}。`, "warning");
  if (state.resources.morale < 30) {
    state.resources.morale -= 5;
    addLog(state, "低い士気のせいで口論が尾を引いた。追加で士気-5。", "danger");
  }
}

function mutinyWarning(state, counts) {
  if (state.resources.morale > 50) {
    state.resources.morale -= 5;
    addLog(state, "イベント：反乱の兆候。しかし士気がまだ高く、小さな不満で済んだ。士気-5。", "warning");
    return;
  }

  const controlPower = counts.captain * 20 + counts.guard * 15;
  if (chance(45 + controlPower)) {
    state.resources.morale -= 8;
    addLog(state, "イベント：反乱の兆候。船長・警備員の対応で鎮圧。士気-8。", "warning");
  } else {
    state.resources.food -= 10;
    state.resources.power -= 10;
    state.resources.morale -= 15;
    addLog(state, "イベント：反乱の兆候が暴動化。食料-10、電力-10、士気-15。", "danger");
    if (chance(20)) killRandomCrew(state, "船内暴動");
  }
}

function powerShort(state, counts) {
  let loss = 16;
  if (counts.mechanic > 0) loss = 8;
  if (state.upgrade === "power") loss = Math.max(4, loss - 4);
  state.resources.power -= loss;
  addLog(state, `イベント：電力ショート。電力-${loss}。`, "danger");
  if (state.resources.power < 30) {
    state.resources.medical -= 8;
    addLog(state, "医療設備の出力が落ちた。医療-8。", "warning");
  }
}

function rescueSignal(state, counts) {
  const successRate = 35 + counts.scientist * 20;
  if (chance(successRate)) {
    state.resources.food += 10;
    state.resources.oxygen += 10;
    state.resources.power += 10;
    addLog(state, "イベント：救難信号の解析に成功。食料+10、酸素+10、電力+10。", "good");
  } else {
    addLog(state, "イベント：救難信号を受信。しかし座標を特定できなかった。", "warning");
  }

  if (chance(10)) {
    state.resources.medical -= 10;
    addLog(state, "救難信号は罠だった。接近調査で負傷者が出た。医療-10。", "danger");
  }
}

function storageFound(state) {
  if (chance(50)) {
    state.resources.food += 15;
    addLog(state, "イベント：忘れられた倉庫を発見。食料+15、士気+3。", "good");
  } else {
    state.resources.power += 15;
    addLog(state, "イベント：予備バッテリーを発見。電力+15、士気+3。", "good");
  }
  state.resources.morale += 3;
}

function nightmare(state) {
  if (state.lastAction === "rest") {
    addLog(state, "イベント：悪夢を見る乗組員がいたが、休息日のため深刻化しなかった。", "good");
    return;
  }
  let loss = 10;
  if (state.resources.medical < 50) loss += 5;
  state.resources.morale -= loss;
  addLog(state, `イベント：悪夢を見る乗組員。士気-${loss}。`, "warning");
}

function applyResearchUnlock(state) {
  if (!state.upgrade && !state.pendingUpgrade && state.resources.research >= 50) {
    state.pendingUpgrade = true;
    addLog(state, "研究値が50に到達。研究強化を1つ選べるようになった。", "good");
  }
}

function processCrisis(state) {
  const r = state.resources;

  state.foodZeroDays = r.food <= 0 ? state.foodZeroDays + 1 : 0;
  state.medicalZeroDays = r.medical <= 0 ? state.medicalZeroDays + 1 : 0;

  if (state.foodZeroDays > 0) {
    r.morale -= 5;
    addLog(state, `食料が尽きている。飢餓${state.foodZeroDays}日目。士気-5。`, "danger");
    if (chance(25 + state.foodZeroDays * 10)) killRandomCrew(state, "飢餓");
  }

  if (r.power <= 0) {
    r.oxygen -= 5;
    r.medical -= 5;
    r.morale -= 3;
    addLog(state, "電力が尽き、生命維持と医療設備が不安定化。酸素-5、医療-5、士気-3。", "danger");
  }

  if (r.medical < 20 && chance(15)) {
    killRandomCrew(state, "医療状態の悪化");
  }
}

function checkGameOver(state) {
  const r = state.resources;
  const aliveCount = getAliveCrew(state).length;

  if (r.oxygen <= 0) return endGame(state, "酸素切れで全滅した");
  if (r.hull <= 0) return endGame(state, "船体耐久が0になり、宇宙船が崩壊した");
  if (r.morale <= 0) return endGame(state, "士気が0になり、反乱で制御不能になった");
  if (aliveCount <= 0) return endGame(state, "乗組員が全員死亡した");
  if (state.foodZeroDays >= 3) return endGame(state, "食料0が3日続き、飢餓崩壊した");
  if (state.medicalZeroDays >= 2) return endGame(state, "医療状態0が2日続き、感染・衰弱で崩壊した");
  return false;
}

function endGame(state, reason) {
  state.gameOver = true;
  state.deathReason = reason;
  addLog(state, `ゲームオーバー：${reason}`, "danger");
  return true;
}

export function playDay(state, actionId) {
  if (state.gameOver || state.pendingUpgrade) return state;

  const beforeResources = { ...state.resources };
  const beforeAlive = getAliveCrew(state).length;
  const turnDay = state.day;
  const countsBefore = getRoleCounts(state);
  addLog(state, `--- ${state.day}日目 ---`);
  applyAction(state, actionId, countsBefore);
  clampResources(state);

  const countsAfterAction = getRoleCounts(state);
  applyDailyConsumption(state, actionId, countsAfterAction);
  applyRoleEffects(state, countsAfterAction);
  processRandomEvent(state, countsAfterAction);
  processCrisis(state);
  applyResearchUnlock(state);
  clampResources(state);

  const afterResources = { ...state.resources };
  const deltas = Object.fromEntries(RESOURCE_KEYS.map(key => [key, afterResources[key] - beforeResources[key]]));
  state.lastTurnSummary = {
    day: turnDay,
    actionId,
    before: beforeResources,
    after: afterResources,
    deltas,
    aliveBefore: beforeAlive,
    aliveAfter: getAliveCrew(state).length
  };

  if (!checkGameOver(state)) {
    state.survivedDays += 1;
    state.day += 1;
  }

  return state;
}

export function applyUpgrade(state, upgradeId) {
  if (!state.pendingUpgrade) return state;
  const names = {
    oxygen: "酸素装置改良：毎日の酸素消費-2、整備士の酸素維持+1",
    farm: "栽培装置改良：農業担当の食料生産+2",
    power: "省電力化：毎日の電力消費-2、電力生成+6、科学者の電力維持+1"
  };
  state.upgrade = upgradeId;
  state.pendingUpgrade = false;
  addLog(state, `研究強化を獲得：${names[upgradeId]}。`, "good");
  return state;
}

export function resourceName(key) {
  const names = {
    food: "食料",
    oxygen: "酸素",
    power: "電力",
    hull: "船体",
    morale: "士気",
    medical: "医療",
    research: "研究"
  };
  return names[key] || key;
}

export function getRank(days) {
  if (days >= 50) return "S";
  if (days >= 35) return "A";
  if (days >= 20) return "B";
  if (days >= 10) return "C";
  return "D";
}
