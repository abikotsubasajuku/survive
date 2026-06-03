import { crewData } from "./data/crewData.js";
import { roles, roleMap } from "./data/roleData.js";
import { actions } from "./data/actionData.js";
import {
  presets,
  createInitialState,
  validateAssignments,
  playDay,
  applyUpgrade,
  getAliveCrew,
  getRoleCounts,
  getPointTotalFromState,
  getRank,
  resourceName
} from "./gameState.js";
import { saveGame, loadGame, hasSave, deleteSave } from "./storage.js";

const app = document.querySelector("#app");
let state = null;
let customAssignments = { ...presets.stable.roles };

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function roleName(roleId) {
  return roleMap[roleId]?.name || "不明";
}

function render() {
  if (!state) return renderTitle();
  if (state.gameOver) return renderGameOver();
  return renderGame();
}

function renderTitle() {
  const canLoad = hasSave();
  app.innerHTML = `
    <main class="screen">
      <section class="hero">
        <h1>宇宙船サバイバル<br>Ver.0.1.3</h1>
        <p>10人の乗組員に役職を割り振り、食料・酸素・電力・船体・士気・医療を管理して、何日生き残れるかを試す一人用シミュレーションです。</p>
      </section>

      <section class="card">
        <h2>おすすめ編成で始める</h2>
        <div class="button-grid">
          ${Object.entries(presets).map(([id, preset]) => `
            <button class="btn" data-preset="${id}">
              ${preset.name}：${preset.difficulty}
            </button>
            <div class="subtle">${preset.description}</div>
          `).join("")}
        </div>
      </section>

      <section class="card">
        <h2>自分で編成する</h2>
        <p class="subtle">職能ポイント20以内で、10人全員に役職を割り振ります。</p>
        <button class="btn secondary" data-screen="custom">編成画面へ</button>
      </section>

      <section class="card">
        <h2>セーブデータ</h2>
        <div class="button-grid">
          <button class="btn good" data-load ${canLoad ? "" : "disabled"}>続きから</button>
          <button class="btn danger" data-delete-save ${canLoad ? "" : "disabled"}>セーブ削除</button>
        </div>
      </section>

      <p class="footer-note">スマホ縦画面・オフライン・後のアプリ化を想定した試作版です。</p>
    </main>
  `;

  app.querySelectorAll("[data-preset]").forEach(button => {
    button.addEventListener("click", () => startGame(presets[button.dataset.preset].roles));
  });
  app.querySelector("[data-screen='custom']").addEventListener("click", renderCustomAssign);
  app.querySelector("[data-load]").addEventListener("click", () => {
    const saved = loadGame();
    if (saved) {
      state = saved;
      render();
    }
  });
  app.querySelector("[data-delete-save]").addEventListener("click", () => {
    if (confirm("セーブデータを削除しますか？")) {
      deleteSave();
      renderTitle();
    }
  });
}

function renderCustomAssign() {
  const validation = validateAssignments(customAssignments);
  app.innerHTML = `
    <main class="screen">
      <div class="topbar">
        <div class="day-badge">自分で編成</div>
        <div class="small-actions">
          <button class="btn secondary" data-back>戻る</button>
        </div>
      </div>

      <section class="card">
        <div class="point-box">
          <div>
            <h2>役職割り振り</h2>
            <div class="subtle">合計20ポイント以内。全員に役職を設定します。</div>
          </div>
          <div class="point-number">${validation.total}/20</div>
        </div>
        ${validation.messages.length ? `<div class="notice danger">${validation.messages.map(escapeHtml).join("<br>")}</div>` : `<div class="notice good">この編成で開始できます。</div>`}
      </section>

      <section class="card">
        <h3>乗組員</h3>
        ${crewData.map(member => `
          <div class="assignment-row">
            <div>
              <div class="crew-name">${member.name}</div>
              <div class="crew-meta">${member.type} / ${member.note}</div>
            </div>
            <select data-role-select="${member.id}">
              ${roles.map(role => `
                <option value="${role.id}" ${customAssignments[member.id] === role.id ? "selected" : ""}>
                  ${role.name}（${role.cost}）
                </option>
              `).join("")}
            </select>
          </div>
        `).join("")}
      </section>

      <button class="btn good" data-start-custom ${validation.valid ? "" : "disabled"}>この編成で出航</button>
    </main>
  `;

  app.querySelector("[data-back]").addEventListener("click", renderTitle);
  app.querySelectorAll("[data-role-select]").forEach(select => {
    select.addEventListener("change", () => {
      customAssignments[select.dataset.roleSelect] = select.value;
      renderCustomAssign();
    });
  });
  app.querySelector("[data-start-custom]")?.addEventListener("click", () => startGame(customAssignments));
}

function startGame(assignments) {
  state = createInitialState(assignments);
  saveGame(state);
  renderGame();
}

function renderGame() {
  const counts = getRoleCounts(state);
  const aliveCount = getAliveCrew(state).length;
  const pointTotal = getPointTotalFromState(state);

  app.innerHTML = `
    <main class="screen game-screen">
      <div class="topbar">
        <div>
          <div class="day-badge">${state.day}日目 / 生存${state.survivedDays}日</div>
          <div class="mini-status">生存者 ${aliveCount}/10人 ・ 職能 ${pointTotal}/20 ・ 強化 ${upgradeLabel(state.upgrade)}</div>
        </div>
        <div class="small-actions">
          <button class="btn secondary" data-title>タイトル</button>
          <button class="btn danger" data-new>最初から</button>
        </div>
      </div>

      <div class="game-layout">
        <div class="main-column">
          <section class="card status-card">
            <div class="card-head">
              <div>
                <h2>宇宙船ステータス</h2>
                <div class="subtle">危険な資源から優先して対応します。赤は25以下、黄は50以下です。</div>
              </div>
              ${renderDangerChips()}
            </div>
            ${renderStats()}
          </section>

          ${renderLastTurnSummary()}
          ${state.pendingUpgrade ? renderUpgradePanel() : renderActionPanel()}
        </div>

        <aside class="side-column">
          <details class="card collapsible" ${state.logs.length <= 1 ? "" : "open"}>
            <summary>直近ログ</summary>
            <div class="log-list compact-log">
              ${state.logs.slice(0, 18).map(log => `<div class="log-item ${log.type || ""}">${escapeHtml(log.text)}</div>`).join("")}
            </div>
          </details>

          <details class="card collapsible">
            <summary>乗組員 ${aliveCount}/10</summary>
            <div class="crew-list compact-crew">
              ${state.crew.map(member => `
                <div class="crew-row ${member.alive ? "" : "dead"}">
                  <div>
                    <div class="crew-name">${member.name}${member.alive ? "" : "（死亡）"}</div>
                    <div class="crew-meta">${member.type}</div>
                  </div>
                  <div class="role-pill">${roleName(member.role)}</div>
                </div>
              `).join("")}
            </div>
          </details>

          <details class="card collapsible">
            <summary>役職人数</summary>
            <div class="role-count-grid">
              ${Object.entries(counts).map(([roleId, count]) => `
                <div class="role-count">
                  <span>${roleName(roleId)}</span><b>${count}</b>
                </div>
              `).join("")}
            </div>
          </details>
        </aside>
      </div>
    </main>
  `;

  bindGameButtons();
}


function actionName(actionId) {
  return actions.find(action => action.id === actionId)?.name || "不明な方針";
}

function deltaClass(delta) {
  if (delta > 0) return "positive";
  if (delta < 0) return "negative";
  return "zero";
}

function formatDelta(delta) {
  if (delta > 0) return `+${Math.round(delta)}`;
  return `${Math.round(delta)}`;
}

function renderDeltaBadge(key) {
  const summary = state.lastTurnSummary;
  if (!summary || !summary.deltas || !(key in summary.deltas)) return "";
  const delta = summary.deltas[key];
  if (delta === 0) return `<span class="delta-badge zero">±0</span>`;
  return `<span class="delta-badge ${deltaClass(delta)}">${formatDelta(delta)}</span>`;
}

function renderDangerChips() {
  const r = state.resources;
  const dangers = [];
  if (r.oxygen <= 25) dangers.push("酸素危険");
  if (r.hull <= 25) dangers.push("船体危険");
  if (r.food <= 25) dangers.push("食料危険");
  if (r.morale <= 25) dangers.push("士気危険");
  if (r.medical <= 25) dangers.push("医療危険");
  if (r.power <= 25) dangers.push("電力危険");
  if (!dangers.length) return `<div class="danger-chips"><span class="chip good">安定</span></div>`;
  return `<div class="danger-chips">${dangers.slice(0, 3).map(text => `<span class="chip danger">${text}</span>`).join("")}</div>`;
}

function renderLastTurnSummary() {
  const summary = state.lastTurnSummary;
  if (!summary) {
    return `
      <section class="card summary-card empty-summary">
        <h2>前日の変化</h2>
        <p class="subtle">まだ方針を選んでいません。方針を押すと、ここに「何がどれだけ増減したか」が表示されます。</p>
      </section>
    `;
  }

  const entries = [
    ["food", "食料"],
    ["oxygen", "酸素"],
    ["power", "電力"],
    ["hull", "船体"],
    ["morale", "士気"],
    ["medical", "医療"],
    ["research", "研究"]
  ];

  const majorChanges = entries
    .map(([key, label]) => ({ key, label, delta: summary.deltas[key] || 0 }))
    .filter(item => item.delta !== 0)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

  const aliveText = summary.aliveAfter !== summary.aliveBefore
    ? `<span class="chip danger">生存者 ${summary.aliveBefore}→${summary.aliveAfter}</span>`
    : `<span class="chip good">死亡者なし</span>`;

  return `
    <section class="card summary-card">
      <div class="card-head compact-head">
        <div>
          <h2>${summary.day}日目の結果</h2>
          <div class="subtle">選択：${actionName(summary.actionId)}</div>
        </div>
        ${aliveText}
      </div>
      <div class="change-grid">
        ${majorChanges.length ? majorChanges.slice(0, 7).map(item => `
          <div class="change-item ${deltaClass(item.delta)}">
            <span>${item.label}</span>
            <b>${formatDelta(item.delta)}</b>
          </div>
        `).join("") : `<div class="notice">資源の変化はありません。</div>`}
      </div>
    </section>
  `;
}

function renderStats() {
  const entries = [
    ["food", "食料"],
    ["oxygen", "酸素"],
    ["power", "電力"],
    ["hull", "船体耐久"],
    ["morale", "士気"],
    ["medical", "医療状態"],
    ["research", "研究値"]
  ];

  return `
    <div class="stats-grid">
      ${entries.map(([key, label]) => {
        const value = state.resources[key];
        const percent = key === "research" ? Math.min(100, value * 2) : value;
        const level = percent <= 25 ? "low" : percent <= 50 ? "mid" : "";
        return `
          <div class="stat">
            <div class="stat-name"><span>${label}</span><span class="stat-right">${renderDeltaBadge(key)}<b>${Math.round(value)}</b></span></div>
            <div class="bar ${level}"><span style="width:${Math.max(0, Math.min(100, percent))}%"></span></div>
          </div>
        `;
      }).join("")}
    </div>
  `;
}

function renderActionPanel() {
  return `
    <section class="card">
      <h2>今日の方針を選ぶ</h2>
      <p class="subtle">1日に選べる方針は1つだけです。どれを優先し、どれを諦めるかがテストの中心です。</p>
      <div class="actions-grid">
        ${actions.map(action => `
          <button class="action-card" data-action="${action.id}">
            <strong>${action.name}</strong>
            <span>${action.short}</span>
            <span>${action.description}</span>
          </button>
        `).join("")}
      </div>
    </section>
  `;
}

function renderUpgradePanel() {
  return `
    <section class="card">
      <h2>研究強化を選択</h2>
      <p class="subtle">研究値が50に到達しました。Ver.0.1では1プレイにつき1つだけ強化できます。</p>
      <div class="button-grid">
        <button class="btn good" data-upgrade="oxygen">酸素装置改良：毎日の酸素消費-2、整備士の酸素維持+1</button>
        <button class="btn good" data-upgrade="farm">栽培装置改良：農業担当の食料生産+2</button>
        <button class="btn good" data-upgrade="power">省電力化：毎日の電力消費-2、電力生成+6</button>
      </div>
    </section>
  `;
}

function bindGameButtons() {
  app.querySelector("[data-title]").addEventListener("click", () => {
    saveGame(state);
    state = null;
    renderTitle();
  });
  app.querySelector("[data-new]").addEventListener("click", () => {
    if (confirm("現在のプレイを終了して最初から始めますか？")) {
      deleteSave();
      state = null;
      renderTitle();
    }
  });

  app.querySelectorAll("[data-action]").forEach(button => {
    button.addEventListener("click", () => {
      state = playDay(state, button.dataset.action);
      saveGame(state);
      render();
    });
  });

  app.querySelectorAll("[data-upgrade]").forEach(button => {
    button.addEventListener("click", () => {
      state = applyUpgrade(state, button.dataset.upgrade);
      saveGame(state);
      render();
    });
  });
}

function upgradeLabel(upgrade) {
  if (!upgrade) return "なし";
  const labels = {
    oxygen: "酸素装置改良",
    farm: "栽培装置改良",
    power: "省電力化"
  };
  return labels[upgrade] || upgrade;
}

function renderGameOver() {
  const rank = getRank(state.survivedDays);
  const aliveCount = getAliveCrew(state).length;
  app.innerHTML = `
    <main class="screen">
      <section class="hero">
        <p class="subtle">航行記録終了</p>
        <h1 class="result-title">GAME OVER</h1>
        <p>${escapeHtml(state.deathReason)}</p>
      </section>

      <section class="card">
        <h2>最終スコア</h2>
        <div class="rank">${rank}</div>
        <div class="stats-grid">
          <div class="stat"><div class="stat-name"><span>生存日数</span></div><div class="stat-value">${state.survivedDays}日</div></div>
          <div class="stat"><div class="stat-name"><span>生存者</span></div><div class="stat-value">${aliveCount}/10人</div></div>
        </div>
      </section>

      <section class="card">
        <h2>最終資源</h2>
        ${renderStats()}
      </section>

      <section class="card">
        <h2>最後のログ</h2>
        <div class="log-list">
          ${state.logs.slice(0, 20).map(log => `<div class="log-item ${log.type || ""}">${escapeHtml(log.text)}</div>`).join("")}
        </div>
      </section>

      <div class="button-grid">
        <button class="btn good" data-retry>もう一度遊ぶ</button>
        <button class="btn secondary" data-title>タイトルへ</button>
      </div>
    </main>
  `;

  deleteSave();
  app.querySelector("[data-retry]").addEventListener("click", () => startGame(presets.stable.roles));
  app.querySelector("[data-title]").addEventListener("click", () => {
    state = null;
    renderTitle();
  });
}

window.addEventListener("DOMContentLoaded", renderTitle);
