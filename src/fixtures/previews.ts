// Display-only examples. Amounts and the base bet are in integer cents.
export const previews = [
  { id: 'free', kind: 'free', amount: 0 },
  { id: 'summary', kind: 'summary', amount: 2380 },
  { id: 'big', kind: 'bigwin', amount: 2500, title: 'BIG WIN' },
  { id: 'super', kind: 'bigwin', amount: 5880, title: 'SUPER WIN' },
  { id: 'mega', kind: 'bigwin', amount: 12000, title: 'MEGA WIN' },
  { id: 'epic', kind: 'bigwin', amount: 18400, title: 'EPIC WIN' },
] as const
export type Preview = (typeof previews)[number]
