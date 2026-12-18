import type { SpineLayer } from '../game/presentation';

export type FeatureKind = 'intro' | 'free' | 'summary' | 'bigwin';

// Offsets use the centre of the live canvas, including summary torch anchors.
export function featureLayers(kind: FeatureKind, tier: number): SpineLayer[] {
  if(kind==='free')return [
    {name:'zs_game1_jieshao',animation:'game1_jiemian_in_sandian',next:'game1_jiemian_loop_sandian'},
    {name:'zs_game1_jieshao',animation:'game1_jiemian_in_kuang',next:'game1_jiemian_loop_kuang'},
    {name:'zs_game1_jieshao',animation:'game1_jiemian_in',next:'game1_jiemian_loop'},
  ];
  if(kind==='intro')return [
    {name:'jieshao_b',animation:'yun_loop_back',loop:true},
    {name:'jieshao_b',animation:'jieshao_in',next:'jieshao_loop'},
    {name:'zs_loading',animation:'logo_png',loop:false},
    ...Array.from({length:4},()=>({name:'hw_totalwin',animation:'huoju',loop:true})),
    {name:'jieshao_b',animation:'yun_loop_front',loop:true},
  ];
  if(kind==='bigwin')return [{name:'zs_win',animation:`in${tier}`,next:`loop${tier}`,y:-150},{name:'zs_win',animation:`dingping${tier}`,loop:false,y:-150}];
  return [
    {name:'zs_total',animation:'total_changjing_hou',loop:true},
    ...[-1130.5,-657,646,1134.5].map((x,i)=>({name:'hw_totalwin',animation:'huoju',loop:true,x,y:[38,102,104,40.5][i]})),
    {name:'zs_total',animation:'total_changjing_qian',loop:true},
    {name:'zs_eff_totalbj',animation:'epicwin',next:'loop'},
  ];
}
