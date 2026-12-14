export function autoplayStopReason(openingBalance: number, balance: number, roundWin: number, bet: number, lossMultiple: number, winMultiple: number): 'loss'|'win'|null {
  if(lossMultiple>0 && openingBalance-balance>=bet*lossMultiple)return 'loss';
  if(winMultiple>0 && roundWin>=bet*winMultiple)return 'win';
  return null;
}
export const AUTO_COUNTS = [10,25,50,75,100,500,1000] as const;
export type LimitMode = 'multiple'|'amount';
/** Custom currency is parsed as decimal text, never rounded from invalid precision. */
export function limitCents(value:string|number,mode:LimitMode,bet:number):number|null {
  const text=String(value).trim();
  if(!/^\d+(?:\.\d{1,2})?$/.test(text))return null;
  const n=Number(text),cents=mode==='multiple'?n*bet:Math.round(n*100);
  return Number.isSafeInteger(cents)&&cents>=0?cents:null;
}
export function validateAutoLimits(loss:number|null,win:number|null,cost:number):'invalid'|'lossTooSmall'|null {
  if(loss===null||win===null)return 'invalid';
  return loss>0&&loss<=cost?'lossTooSmall':null;
}
export function autoplayAmountStop(openingBalance:number,balance:number,roundWin:number,loss:number,win:number):'loss'|'win'|null {
  if(loss>0&&openingBalance-balance>=loss)return 'loss';
  if(win>0&&roundWin>=win)return 'win';
  return null;
}
export const summaryAutoClose=(remaining:number,stopOnFeature:boolean)=>remaining>0&&!stopOnFeature?8:0;
