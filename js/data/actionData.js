export const actions = [
  { id: "food", name: "食料確保", short: "食料+15 / 電力-5", description: "食料を増やす。農業担当がいるとさらに伸びる。" },
  { id: "oxygen", name: "酸素生成", short: "酸素+18以上 / 電力-8", description: "酸素を直接回復する。整備士・科学者・一般船員がいると回復量が増える。" },
  { id: "power", name: "電力生成", short: "電力+18以上 / 酸素-3", description: "発電・蓄電を優先する。整備士・科学者・一般船員がいると回復量が増える。" },
  { id: "repair", name: "船体修理", short: "船体+12 / 食料-3", description: "船体耐久を回復する。整備士がいるとさらに強い。" },
  { id: "medical", name: "医療対応", short: "医療+12 / 電力-5", description: "医療状態を回復する。医者がいるとさらに強い。" },
  { id: "research", name: "研究開発", short: "研究+10 / 電力-5", description: "研究値を増やす。50に到達すると強化を1つ選べる。" },
  { id: "rest", name: "休息", short: "士気+10 / 食料-2", description: "士気を回復する。船長がいるとさらに安定する。" },
  { id: "explore", name: "外部探索", short: "資源獲得チャンス / 事故リスク", description: "危険だが、大きく資源を得られる可能性がある。" }
];
