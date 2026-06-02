export const roles = [
  { id: "captain", name: "船長", cost: 4, max: 1, description: "士気低下と反乱リスクを抑える。" },
  { id: "doctor", name: "医者", cost: 3, max: 2, description: "医療状態を回復し、感染症被害を軽減する。" },
  { id: "mechanic", name: "整備士", cost: 3, max: 3, description: "船体を修理し、故障イベントを軽減する。" },
  { id: "scientist", name: "科学者", cost: 4, max: 2, description: "研究値を増やし、未知イベントに強くなる。" },
  { id: "farmer", name: "農業担当", cost: 2, max: 3, description: "毎日食料を生産し、食料汚染に強くなる。" },
  { id: "guard", name: "警備員", cost: 2, max: 3, description: "反乱・口論・探索事故を軽減する。" },
  { id: "worker", name: "一般船員", cost: 1, max: 10, description: "低コストの作業補助。方針効果を少し強化する。" }
];

export const roleMap = Object.fromEntries(roles.map(role => [role.id, role]));
