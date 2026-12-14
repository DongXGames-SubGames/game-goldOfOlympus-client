import { BETS, validateBoard, type Round } from './rules';
export const STORAGE_KEY = 'gold-of-olympus.demo.v1';
export interface History { round: Round; balanceAfter: number }
export interface State { version: 1; balance: number; bet: number; rush: boolean; pending: Round | null; history: History[] }
export const freshState = (): State => ({ version: 1, balance: 1000000, bet: 200, rush: false, pending: null, history: [] });
export function validRound(r: unknown): r is Round {
  if (!r || typeof r !== 'object') return false;
  const v = r as Round;
  const nonnegative=(n:unknown)=>Number.isSafeInteger(n) && (n as number)>=0;
  return v.version === 1 && typeof v.id === 'string' && Number.isSafeInteger(v.seed) && Number.isSafeInteger(v.created) && BETS.includes(v.bet) && typeof v.rush==='boolean' && typeof v.purchased==='boolean' && v.cost===(v.purchased?v.bet*100:Math.round(v.bet*(v.rush?1.2:1))) && nonnegative(v.totalWin) && v.totalWin <= v.bet * 5000 && Array.isArray(v.spins) && v.spins.length > 0 && v.spins.length <= 301 && v.spins.every(s => typeof s.free==='boolean' && [s.totalWin,s.tumbleWin,s.scatterWin,s.multiplier,s.multiplierAdded,s.awarded,s.remaining,s.scatterCount].every(nonnegative) && s.scatterCount<=6 && Array.isArray(s.steps) && s.steps.length > 0 && s.steps.length <= 101 && s.steps.every(t => validateBoard(t.board) && nonnegative(t.rawWin) && Array.isArray(t.pays) && t.pays.every(p=>Number.isInteger(p.symbol)&&p.symbol>=0&&p.symbol<9&&nonnegative(p.amount)&&Number.isInteger(p.count)&&p.count>=8&&p.count<=30&&Array.isArray(p.ids)&&p.ids.length===p.count&&p.ids.every(id=>typeof id==='string')))) && v.spins.reduce((n,s) => n + s.totalWin,0) === v.totalWin;
}
export function loadState(storage: Pick<Storage, 'getItem'>): { state: State; warning: boolean } {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return { state: freshState(), warning: false };
    const s = JSON.parse(raw) as State;
    if (s.version !== 1 || !Number.isSafeInteger(s.balance) || s.balance < 0 || !BETS.includes(s.bet) || typeof s.rush !== 'boolean' || !Array.isArray(s.history) || (s.pending !== null && !validRound(s.pending))) throw new Error('Invalid save');
    s.history = s.history.filter(h => validRound(h.round) && Number.isSafeInteger(h.balanceAfter)).slice(0,20);
    return { state: s, warning: false };
  } catch { return { state: freshState(), warning: true }; }
}
export function persist(state: State, storage: Pick<Storage, 'setItem'> = localStorage) { storage.setItem(STORAGE_KEY, JSON.stringify(state)); }
export function begin(state: State, round: Round, storage: Pick<Storage, 'setItem'> = localStorage): State {
  if (state.pending || !validRound(round) || round.cost > state.balance || state.history.some(h => h.round.id === round.id)) throw new Error('Cannot begin round');
  const next = { ...state, balance: state.balance - round.cost, pending: round };
  persist(next, storage);
  return next;
}
export function settle(state: State, id: string, storage: Pick<Storage, 'setItem'> = localStorage): State {
  if (!state.pending || state.pending.id !== id) return state;
  const round = state.pending;
  if (state.history.some(h => h.round.id === id)) throw new Error('Duplicate round');
  const balance = state.balance + round.totalWin;
  const next = { ...state, balance, pending: null, history: [{ round, balanceAfter: balance }, ...state.history].slice(0,20) };
  persist(next, storage);
  return next;
}
