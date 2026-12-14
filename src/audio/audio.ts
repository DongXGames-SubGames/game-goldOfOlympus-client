import { asset } from '../shared/assets';
import { bigWinDuration } from '../game/presentation';
export class GameAudio {
  muted = false;
  musicEnabled = true;
  private music?: HTMLAudioElement;
  private musicName = '';
  private effects = new Set<HTMLAudioElement>();
  private tileVoices = new Set<HTMLAudioElement>();
  private unlocked = false;
  private feature?:HTMLAudioElement;
  private counter?:HTMLAudioElement;
  private featureKind='';
  private fades=new Map<HTMLAudioElement,{from:number;to:number;elapsed:number;duration:number;done?:()=>void}>();
  private raf=0;
  private last=0;
  private featureElapsed=0;
  private featureSwitchAt=Infinity;
  private recent=new Map<string,number>();
  private fade(audio:HTMLAudioElement,to:number,duration:number,done?:()=>void){this.fades.set(audio,{from:audio.volume,to,elapsed:0,duration,done});this.startFades();}
  private startFades(){if(!this.raf)this.raf=requestAnimationFrame(this.tick);}
  private tick=(now:number)=>{
    this.raf=0;const dt=this.last&&!document.hidden?Math.min((now-this.last)/1000,.1):0;this.last=now;
    if(this.featureKind==='bigwin'){this.featureElapsed+=dt;if(this.featureElapsed>=this.featureSwitchAt){this.featureSwitchAt=Infinity;this.bigWinLoop();}}
    for(const [audio,f]of this.fades){f.elapsed+=dt;audio.volume=f.from+(f.to-f.from)*Math.min(1,f.elapsed/f.duration);if(f.elapsed>=f.duration){this.fades.delete(audio);f.done?.();}}
    if(this.fades.size||this.featureKind==='bigwin')this.startFades();
  };
  private bigWinLoop(){
    const old=this.feature;if(old)this.fade(old,0,1,()=>{old.pause();old.removeAttribute('src');});
    const next=new Audio(asset('resources/goldOfOlympus/main/sounds/music_bigwin2.mp3'));next.loop=true;next.volume=0;this.feature=next;
    if(!this.muted&&this.musicEnabled&&!document.hidden)void next.play().catch(()=>{});this.fade(next,.45,2);
  }
  unlock() { this.unlocked = true; }
  musicTrack(free: boolean) {
    const name = free ? 'music_bonus' : 'Maintheme';
    if (name !== this.musicName) {
      const old=this.music;if(old)this.fade(old,0,.5,()=>{old.pause();old.removeAttribute('src');});
      this.music = new Audio(asset(`resources/goldOfOlympus/sounds/${name}.mp3`));
      this.music.loop = true; this.music.volume = 0;this.fade(this.music,.3,.5); this.musicName = name;
    }
    if (!this.muted && this.musicEnabled && this.unlocked && !document.hidden && !this.featureKind) void this.music!.play().catch(() => {});
    else this.music?.pause();
    if(this.feature){if(!this.muted&&this.musicEnabled&&!document.hidden)void this.feature.play().catch(()=>{});else this.feature.pause();}
    if(this.counter){if(!this.muted&&!document.hidden)void this.counter.play().catch(()=>{});else this.counter.pause();}
    if(!this.muted&&this.unlocked&&!document.hidden)for(const effect of this.effects)void effect.play().catch(()=>{});
  }
  featureTrack(kind:string,tier=1,amount=0,bet=100){
    this.endFeature();
    const path=kind==='bigwin'?'main/sounds/music_bigwin':kind==='summary'?'sounds/totalwin_environment':kind==='intro'?'sounds/startpage_ambient':kind==='free'?'sounds/introduction_environment':'';
    if(!path)return;
    this.featureKind=kind;
    if(this.music){const music=this.music;this.fade(music,0,.5,()=>music.pause());}this.feature=new Audio(asset(`resources/goldOfOlympus/${path}.mp3`));this.feature.loop=true;this.feature.volume=0;this.fade(this.feature,.45,.5);
    this.featureElapsed=0;this.featureSwitchAt=kind==='bigwin'?Math.max(0,bigWinDuration(amount,bet)-1):Infinity;this.startFades();
    if(!this.muted&&this.musicEnabled&&this.unlocked&&!document.hidden)void this.feature.play().catch(()=>{});
    if(kind==='summary'){this.counter=new Audio(asset('resources/goldOfOlympus/sounds/Totalwin_counter_loop.mp3'));this.counter.loop=true;this.counter.volume=.4;if(!this.muted)void this.counter.play().catch(()=>{});}
  }
  finishCounter(){this.counter?.pause();this.counter?.removeAttribute('src');this.counter=undefined;}
  endFeature(){if(this.feature){const old=this.feature;this.fade(old,0,.5,()=>{old.pause();old.removeAttribute('src');});}this.feature=undefined;this.featureKind='';this.featureSwitchAt=Infinity;this.finishCounter();if(this.music)this.fade(this.music,.3,.5);}
  play(name: string, volume = 0.6) {
    if (this.muted || !this.unlocked || document.hidden) return;
    // Tile cues share one voice per event; planned music and counters have their own channels.
    const now=performance.now();if(/General button click|Bet Buttons|click_spin/.test(name)&&now-(this.recent.get(name)??-1000)<70)return;this.recent.set(name,now);
    if(this.effects.size>=16){const old=this.tileVoices.values().next().value;if(old){old.pause();old.removeAttribute('src');this.effects.delete(old);this.tileVoices.delete(old);}else return;}
    const aliases:Record<string,string>={startPage_trans:'startpage_transitions',totalwin_counter_end:'Totalwin_counter_end'};
    if(name==='totalwin_counter_end'||name==='bigwin_end')this.finishCounter();
    name=aliases[name]??name;
    const directory=['music_bigwin','music_bigwin2','bigwin_end','rune_lit'].includes(name)?'main/sounds':'sounds';
    const audio = new Audio(asset(`resources/goldOfOlympus/${directory}/${name}.mp3`));
    audio.volume = volume;
    this.effects.add(audio);
    if(/reel_fall|symbol_appear/.test(name))this.tileVoices.add(audio);
    const cleanup = () => { this.effects.delete(audio);this.tileVoices.delete(audio); audio.removeAttribute('src'); };
    audio.addEventListener('ended',cleanup,{once:true});
    audio.addEventListener('error',cleanup,{once:true});
    void audio.play().catch(cleanup);
  }
  toggleMute(value: boolean) { this.muted=value; if(value) {this.music?.pause();this.feature?.pause();this.counter?.pause();for(const a of this.effects){a.pause();a.removeAttribute('src');}this.effects.clear();this.tileVoices.clear();} }
  pause() { this.music?.pause();this.feature?.pause();this.counter?.pause(); for (const a of this.effects) a.pause(); }
  destroy() { this.pause();this.endFeature();cancelAnimationFrame(this.raf);for(const a of this.fades.keys()){a.pause();a.removeAttribute('src');}this.fades.clear(); this.music?.removeAttribute('src'); for(const a of this.effects)a.removeAttribute('src'); this.effects.clear(); }
}
