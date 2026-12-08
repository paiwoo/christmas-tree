/**
 * 唯一主配色：星尘极光（银白 + 冰蓝）。
 * 收敛成单一高纯度冷色系，避免杂色破坏星尘通透感。
 */
export const PALETTES = [
  {
    id: 'stardust',
    name: '星尘冰蓝',
    c0: '#5ba8ff',
    c1: '#a8dcff',
    c2: '#f6fbff',
    swatch: 'linear-gradient(145deg, #5ba8ff, #f6fbff)',
    bloom: 1.0,
  },
];

export const byId = (id) => PALETTES.find((p) => p.id === id) || PALETTES[0];
