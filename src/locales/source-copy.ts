import { locale } from './i18n';
const texts={
  rushCard:['每次转动触发免费游戏的机会提高2倍。','Triggering a Bonus Game is 2 times more likely on every spin.','Peluang untuk membuka Game Bonus menjadi 2 kali lebih besar pada setiap putaran.','အလှည့်တိုင်းတွင် အပိုဆုရနိုင်ခြေ ၂ ဆတိုးသည်။'],
  noLimit:['无限制','NO LIMIT','TANPA BATAS','ကန့်သတ်ချက်မရှိ'],
  custom:['自定义金额','CUSTOM AMOUNT','JUMLAH KHUSUS','စိတ်ကြိုက်ပမာဏ'],
  multiple:['投注倍数','BET MULTIPLE','KELIPATAN TARUHAN','လောင်းကြေးအဆ'],
  amount:['金额','AMOUNT','JUMLAH','ပမာဏ'],
  lossTooSmall:['亏损限额必须大于单局投注金额。','Loss limit must exceed the cost of one spin.','Batas kerugian harus melebihi biaya satu putaran.','အရှုံးကန့်သတ်ချက်သည် တစ်လှည့်ကုန်ကျငွေထက် ပိုရပါမည်။'],
  settings:['更多设置','MORE SETTINGS','PENGATURAN LAIN','အခြားဆက်တင်များ'],
  turboHint:['连续快速停止：可开启极速模式。','Try Turbo for faster spins.','Coba Turbo untuk putaran lebih cepat.','ပိုမြန်ရန် Turbo ကို ဖွင့်နိုင်သည်။'],
  freeCopy:['见证宙斯的神力，当雷暴降临时，将有更多倍率符号落在转轴上！收集它们以提高累进倍率！','Witness the might of Zeus as the thunderstorm starts, and more Multiplier symbols land on the reels! Collect them to increase the progressive multiplier!','Saksikan keagungan Zeus saat badai mulai berderu, dan lebih banyak simbol Multiplier berhenti di rel! Kumpulkan semuanya agar pengganda terus meningkat!','မိုးကြိုးမုန်တိုင်းစတင်ချိန်တွင် ဇုစ်၏စွမ်းအားကို ကြည့်ပါ။ မြှောက်ကိန်းသင်္ကေတများ ပိုမိုကျလာမည်။ စုဆောင်းပြီး စုစုပေါင်းမြှောက်ကိန်းကို တိုးပါ။'],
  records:['记录','RECORDS','CATATAN','မှတ်တမ်းများ'],
  transaction:['交易编号','TRANSACTION ID','ID TRANSAKSI','အလှည့်နံပါတ်'],
  replay:['回放','REPLAY','PUTAR ULANG','ပြန်ကြည့်ရန်'],
  tumble:['连消','TUMBLE','RUNTUH','ဆက်တိုက်အကြိမ်'],
  gameInfo:['游戏信息','GAME INFORMATION','INFORMASI PERMAINAN','ဂိမ်းအချက်အလက်'],
  howWin:['如何获胜','HOW TO WIN','CARA MENANG','အနိုင်ရနည်း'],
  gameInfoBody:['6列5行，任意位置中奖。投注档位可在底栏调整。普通转动、Bonus Rush 与购买免费均使用所选基础投注计算派彩。','6 reels and 5 rows. Symbols pay anywhere. Adjust the base bet in the footer. Normal spins, Bonus Rush and purchased free spins use the selected base bet for payouts.','6 gulungan dan 5 baris. Simbol membayar di mana saja. Ubah taruhan dasar di bagian bawah. Semua mode memakai taruhan dasar untuk pembayaran.','၆ ကော်လံ၊ ၅ တန်းတွင် မည်သည့်နေရာမဆို အနိုင်ရနိုင်သည်။ အောက်ခြေတွင် မူလလောင်းကြေး ပြောင်းနိုင်သည်။'],
  rushRule:['Bonus Rush 每次收费为基础投注的1.2倍。原版说明免费触发频率提高2倍；本试玩采用本地演示概率。','Bonus Rush costs 1.2× the base bet. The original describes twice the bonus frequency; this demo uses a local probability model.','Bonus Rush berbiaya 1,2× taruhan dasar. Versi asli menyebut frekuensi bonus dua kali lipat; demo memakai model lokal.','Bonus Rush ကုန်ကျငွေသည် မူလလောင်းကြေး၏ ၁.၂ ဆဖြစ်သည်။ စမ်းသပ်ဂိမ်းသည် စက်တွင်းကျပန်းပုံစံကို သုံးသည်။'],
  buyRule:['Zeus Power 购买价格为基础投注的100倍，进入15次免费游戏。免费期间暂停Rush附加投注，结束后恢复。','Zeus Power costs 100× the base bet and awards 15 free spins. Rush is suspended during free spins and restored afterwards.','Zeus Power berbiaya 100× taruhan dasar dan memberi 15 putaran gratis. Rush dijeda selama bonus, lalu dipulihkan.','Zeus Power သည် လောင်းကြေး၏ ၁၀၀ ဆဖြင့် အခမဲ့ ၁၅ ကြိမ်ပေးသည်။ အခမဲ့အလှည့်အတွင်း Rush ကို ခေတ္တရပ်သည်။'],
  hintScatter:['4个以上Scatter触发15次免费','4+ SCATTERS AWARD 15 FREE SPINS','4+ SCATTER MEMBERI 15 PUTARAN GRATIS','SCATTER ၄ ခုဖြင့် အခမဲ့ ၁၅ ကြိမ်'],
  hintRetrigger:['3个以上Scatter追加5次免费','3+ SCATTERS AWARD 5 EXTRA SPINS','3+ SCATTER MEMBERI 5 PUTARAN TAMBAHAN','SCATTER ၃ ခုဖြင့် အပို ၅ ကြိမ်'],
  hintMulti:['倍率符号相加后乘连消赢额','MULTIPLIERS COMBINE TO MULTIPLY TUMBLE WINS','PENGALI DIJUMLAHKAN UNTUK KEMENANGAN RUNTUH','မြှောက်ကိန်းများ ပေါင်း၍ အနိုင်ငွေကို မြှောက်သည်'],
  hintRetained:['免费期间累计倍率保留','COLLECT MULTIPLIERS DURING FREE SPINS','KUMPULKAN PENGALI SELAMA PUTARAN GRATIS','အခမဲ့အလှည့်တွင် မြှောက်ကိန်းများ စုပါ'],
} as const;
export type CopyKey=keyof typeof texts;
export const copy=(key:CopyKey)=>texts[key][({zh:0,en:1,id:2,mm:3} as const)[locale.value]];
