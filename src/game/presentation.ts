/** Thresholds read from published BigWinPanel and SceneComp, in integer cents. */
export function bigWinTier(amount: number, bet: number): 0 | 1 | 2 | 3 | 4 {
  if (bet <= 0 || amount < bet * 20) return 0;
  return amount < bet * 50 ? 1 : amount < bet * 100 ? 2 : amount < bet * 150 ? 3 : 4;
}
export const hudTone = (value: number) => value < 10 ? 'lv' : value < 20 ? 'lan' : value < 100 ? 'zi' : 'hong';
export function bigWinDuration(amount:number,bet:number){
  const tier=bigWinTier(amount,bet);if(!tier)return 0;
  const thresholds=[10,20,50,100,150];
  const span=tier===4?50:thresholds[tier+1]!-thresholds[tier]!;
  const last=Math.min(1,(amount/bet-thresholds[tier]!)/span)*(1.5+tier);
  return Array.from({length:tier},(_,i)=>1.5+i).reduce((a,b)=>a+b,0)+last;
}
export interface SpineLayer {
  name: string;
  animation: string;
  next?: string;
  loop?: boolean;
  x?: number;
  /** Offset from vertical stage center, in the original 1080-unit projection. */
  y?: number;
  scale?: number;
  skin?: string;
}
