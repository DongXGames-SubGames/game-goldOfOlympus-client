// Rules: original goldOfOlympus/langs/en.json PAYTABLE; published module 44125.
// The symbol distribution below is a local demonstration model, not original RTP.
export const BETS = [10,20,40,60,80,100,120,140,160,180,200,250,300,400,500,600,700,800,900,1000,1500,2000,2500,3000,4000,5000,7500,10000];
export const MULTIPLIERS = [2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 50, 100, 250, 500];
export const PAYTABLE = [
  [10, 25, 50], [2.5, 10, 25], [2, 5, 15], [1.5, 2, 12],
  [1, 1.5, 10], [0.8, 1.2, 8], [0.5, 1, 5], [0.4, 0.9, 4], [0.3, 0.7, 2],
];
export type Scenario = 'random' | 'no-win' | 'win' | 'multiplier' | 'free';
export interface Tile { id: string; symbol: number; multiplier?: number }
export type Board = Tile[][];
export interface Pay { symbol: number; count: number; amount: number; ids: string[] }
export interface Step { board: Board; pays: Pay[]; rawWin: number }
export interface Spin {
  free: boolean; steps: Step[]; scatterCount: number; scatterWin: number;
  awarded: number; remaining: number; multiplier: number; multiplierAdded: number;
  tumbleWin: number; totalWin: number; capped: boolean;
}
export interface Round {
  version: 1; id: string; seed: number; created: number; bet: number; cost: number;
  rush: boolean; purchased: boolean; spins: Spin[]; totalWin: number; capped: boolean;
}
export function randomSource(seed: number) {
  let state = seed >>> 0;
  return () => {
    state += 0x6D2B79F5;
    let t = state;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
export function evaluate(board: Board, bet: number): Pay[] {
  return PAYTABLE.flatMap((payout, symbol) => {
    const tiles = board.flat().filter(tile => tile.symbol === symbol);
    if (tiles.length < 8) return [];
    return [{ symbol, count: tiles.length, amount: Math.round(bet * payout[tiles.length >= 12 ? 2 : tiles.length >= 10 ? 1 : 0]!), ids: tiles.map(t => t.id) }];
  });
}
export function validateBoard(board: Board): boolean {
  return Array.isArray(board) && board.length === 6 && board.every(col => Array.isArray(col) && col.length === 5 && col.every(t => typeof t.id === 'string' && Number.isInteger(t.symbol) && t.symbol >= 0 && t.symbol <= 10 && (t.symbol !== 10 || MULTIPLIERS.includes(t.multiplier!)))) && new Set(board.flat().map(t => t.id)).size === 30;
}
export function constrainScatters(board: Board, preserved: ReadonlySet<string> = new Set()): Board {
  let count=board.flat().filter(tile=>tile.symbol===9&&preserved.has(tile.id)).length;
  return board.map(column=>column.map(tile=>{
    if(tile.symbol!==9 || preserved.has(tile.id))return tile;
    return ++count>6?{...tile,symbol:8}:tile;
  }));
}
export function generateRound(bet: number, seed: number, scenario: Scenario = 'random', purchased = false, rush = false): Round {
  if (!BETS.includes(bet)) throw new Error('Invalid bet');
  const random = randomSource(seed);
  let tileIndex = 0;
  const create = (free: boolean): Tile => {
    const r = random();
    let symbol = 8;
    if (r < (free ? 0.025 : rush ? 0.03 : 0.015)) symbol = 9;
    else if (r < (free ? 0.085 : 0.05)) symbol = 10;
    else {
      const weights = [5, 6, 8, 10, 13, 14, 15, 16, 18];
      let n = random() * weights.reduce((a, b) => a + b, 0);
      symbol = weights.findIndex(w => (n -= w) < 0);
      if (symbol < 0) symbol = 8;
    }
    return { id: `${seed}-${tileIndex++}`, symbol, ...(symbol === 10 ? { multiplier: MULTIPLIERS[Math.min(14, Math.floor(-Math.log(Math.max(0.00001, random())) * 2.3))]! } : {}) };
  };
  // The source paytable defines Scatter rewards through six only. The local
  // generator stays within that domain instead of inventing a higher tier.
  const board = (free: boolean): Board => constrainScatters(Array.from({ length: 6 }, () => Array.from({ length: 5 }, () => create(free))));
  const scriptedBoard = (kind: Scenario): Board => {
    const b = Array.from({ length: 6 }, (_, c) => Array.from({ length: 5 }, (_, r) => ({ id: `${seed}-${tileIndex++}`, symbol: (c * 5 + r) % 9 } as Tile)));
    const flat = b.flat();
    if (kind === 'win' || kind === 'multiplier') for (let i = 0; i < 8; i++) flat[i]!.symbol = 8;
    if (kind === 'multiplier') { flat[23]!.symbol = 10; flat[23]!.multiplier = 5; }
    if (kind === 'free') for (const i of [0, 9, 18, 27]) flat[i]!.symbol = 9;
    return b;
  };
  const round: Round = { version: 1, id: `goo-${Date.now()}-${seed}`, created: Date.now(), seed, bet, cost: purchased ? bet * 100 : Math.round(bet * (rush ? 1.2 : 1)), rush, purchased, spins: [], totalWin: 0, capped: false };
  let remaining = 0, freeMultiplier = 0;
  for (let index = 0; index === 0 || remaining > 0; index++) {
    if (index > 300) throw new Error('Demo generation guard exceeded');
    const free = index > 0;
    if (free) remaining--;
    let current = index === 0 && (purchased || scenario !== 'random') ? scriptedBoard(purchased ? 'free' : scenario) : board(free);
    const steps: Step[] = [];
    let tumbleWin = 0;
    while (true) {
      if (steps.length > 100) throw new Error('Demo tumble guard exceeded');
      const pays = evaluate(current, bet);
      const rawWin = pays.reduce((n, p) => n + p.amount, 0);
      steps.push({ board: current, pays, rawWin });
      tumbleWin += rawWin;
      if (!pays.length) break;
      const removed = new Set(pays.flatMap(p => p.ids));
      const preserved = new Set(current.flat().map(tile=>tile.id));
      current = constrainScatters(current.map(col => {
        const kept = col.filter(t => !removed.has(t.id));
        return [...Array.from({ length: 5 - kept.length }, () => create(free)), ...kept];
      }),preserved);
    }
    const scatterCount = current.flat().filter(t => t.symbol === 9).length;
    const scatterWin = scatterCount >= 6 ? bet * 100 : scatterCount === 5 ? bet * 5 : scatterCount === 4 ? bet * 3 : 0;
    const multiplierAdded = tumbleWin > 0 ? current.flat().reduce((n, t) => n + (t.multiplier ?? 0), 0) : 0;
    if (free && tumbleWin > 0) freeMultiplier += multiplierAdded;
    // The published client applies collected multipliers when a new multiplier
    // lands on a winning spin. A free-spin total is retained between spins.
    const multiplier = free ? (multiplierAdded > 0 ? Math.max(1, freeMultiplier) : 1) : Math.max(1, multiplierAdded);
    const awarded = free ? (scatterCount >= 3 ? 5 : 0) : (scatterCount >= 4 ? 15 : 0);
    remaining += awarded;
    const value = tumbleWin * multiplier + scatterWin;
    const totalWin = Math.min(value, bet * 5000 - round.totalWin);
    const capped = value >= bet * 5000 - round.totalWin;
    round.spins.push({ free, steps, scatterCount, scatterWin, awarded, remaining, multiplier: free ? freeMultiplier : multiplierAdded, multiplierAdded, tumbleWin, totalWin, capped });
    round.totalWin += totalWin;
    if (capped) { round.capped = true; break; }
  }
  return round;
}
