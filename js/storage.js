const SAVE_KEY = "spaceshipSurvivalV01";

export function saveGame(state) {
  localStorage.setItem(SAVE_KEY, JSON.stringify(state));
}

export function loadGame() {
  const raw = localStorage.getItem(SAVE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (error) {
    console.warn("セーブデータの読み込みに失敗しました", error);
    return null;
  }
}

export function hasSave() {
  return Boolean(localStorage.getItem(SAVE_KEY));
}

export function deleteSave() {
  localStorage.removeItem(SAVE_KEY);
}
