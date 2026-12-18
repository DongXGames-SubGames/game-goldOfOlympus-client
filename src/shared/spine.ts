import type {StageLayout} from '../app/viewport'
import { BLEND_MODES, BaseTexture, Container, Renderer, Graphics, type IRendererOptions } from 'pixi.js';
import { TextureAtlas } from '@pixi-spine/base';
import { AtlasAttachmentLoader, SkeletonJson, Spine, type SkeletonData } from '@pixi-spine/runtime-3.8';
import { asset, decodeImage } from './assets';
import { hudTone } from '../game/presentation';

// This transparent canvas sits above the DOM. Accumulate light in RGB only:
// the black parts of an additive atlas must not occlude the scene beneath it.
export function createLightRenderer(options: Partial<IRendererOptions>) {
  const renderer = new Renderer(options);
  const lights = {
    contextChange(gl: WebGLRenderingContext) {
      renderer.state['blendModes'][BLEND_MODES.ADD] = [gl.ONE, gl.ONE, gl.ZERO, gl.ONE];
    },
  };
  lights.contextChange(renderer.gl);
  renderer.runners.contextChange.add(lights);
  return renderer;
}

const skeletons = new Map<string, SkeletonData>();
const ownedTextures = new Set<BaseTexture>();
const pending = new Map<string, Promise<SkeletonData>>();
export async function loadSpine(name: string): Promise<SkeletonData> {
  if (skeletons.has(name)) return skeletons.get(name)!;
  if (pending.has(name)) return pending.get(name)!;
  const promise = (async () => {
    const directory = `spine/goldOfOlympus/game/mobile/${name}/`;
    const [jsonResponse, atlasResponse] = await Promise.all([fetch(asset(`${directory}${name}.json`)), fetch(asset(`${directory}${name}.atlas`))]);
    if (!jsonResponse.ok || !atlasResponse.ok) throw new Error(`Spine ${name}`);
    const [json, text] = await Promise.all([jsonResponse.json(), atlasResponse.text()]);
    const pages = [...text.matchAll(/^([^\r\n]+\.png)\r?$/gm)].map(m => m[1]!);
    const pageTextures = new Map<string, BaseTexture>();
    try {
      // Limit concurrent image decodes, important on mobile WebView.
      for (const page of pages) pageTextures.set(page, BaseTexture.from(await decodeImage(asset(directory + page))));
      const atlas = new TextureAtlas(text, (page, done) => done(pageTextures.get(page)!));
      const parser = new SkeletonJson(new AtlasAttachmentLoader(atlas));
      const data = parser.readSkeletonData(json);
      skeletons.set(name, data);
      for (const texture of pageTextures.values()) ownedTextures.add(texture);
      return data;
    } catch (error) {
      for (const texture of pageTextures.values()) texture.destroy();
      throw error;
    }
  })();
  pending.set(name, promise);
  try { return await promise; } finally { pending.delete(name); }
}
export class SceneSpines {
  renderer: Renderer;
  stage = new Container();
  actor?: Spine;
  opening?: Spine;
  private hud?:Spine;
  private buy?:Spine;
  private hudColor='';
  private effects: Array<{ spine: Spine; end: number; mask?: Graphics }> = [];
  private raf = 0;
  private previous = 0;
  private clock = 0;
  speed = 1;
  private disposed = false;
  private layout!:StageLayout;
  private actorMask = new Graphics();
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new Renderer({ view: canvas, width: 1080, height: 2340, backgroundAlpha: 0, antialias: true, resolution: 1, powerPreference: 'low-power' });
    // This geometry clips the actor; it must never paint into the title screen
    // while the actor has not been created and assigned its mask yet.
    this.actorMask.renderable = false;
    this.stage.addChild(this.actorMask);
    document.addEventListener('visibilitychange', this.visibility);
  }
  private visibility = () => { if (document.hidden) { cancelAnimationFrame(this.raf); this.raf = 0; } else this.start(); this.previous = 0; };
  private tick = (now: number) => {
    this.raf = 0;
    if (this.disposed || document.hidden) return;
    const delta = (this.previous ? Math.min((now - this.previous) / 1000, 0.07) : 0)*this.speed;
    this.previous = now;
    this.clock+=delta*1000;
    for (const child of this.stage.children) if (child instanceof Spine && child.visible) child.update(delta);
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const effect = this.effects[i]!;
      if (this.clock > effect.end) { this.stage.removeChild(effect.spine); effect.spine.destroy({ children: true, texture: false, baseTexture: false }); if(effect.mask){this.stage.removeChild(effect.mask);effect.mask.destroy();} this.effects.splice(i,1); }
    }
    this.renderer.render(this.stage);
    if (this.stage.children.some(c => c instanceof Spine && c.visible)) this.start();
  };
  start() { if (!this.raf && !this.disposed && !document.hidden) this.raf = requestAnimationFrame(this.tick); }
  resize(layout: StageLayout) {
    this.layout=layout
    const {width,height,fieldLeft,center,landscape,actor}=layout
    this.renderer.resize(width,height)
    this.stage.position.set(fieldLeft,center)
    // Clip in field space; the title cannot ever draw a visible mask.
    this.actorMask.clear().beginFill(0xffffff)
    if (landscape) this.actorMask.drawRect(-fieldLeft,-center,fieldLeft+86,center+495)
    else this.actorMask.drawRect(-fieldLeft,-center,width,center-563)
    this.actorMask.endFill()
    this.actorMask.renderable=false
    if(this.actor) {
      this.actor.position.set(actor.x, actor.y)
      this.actor.scale.set(actor.scale)
    }
    if(this.opening) this.layoutOpening(this.opening)
    this.start()
  }
  private layoutOpening(spine:Spine) {
    const {landscape,center,height}=this.layout
    spine.position.set(540,height/2-center+(landscape?72:90))
    spine.scale.set(landscape?.99:1.05)
  }
  async showOpening() {
    const data = await loadSpine('zs_loading');
    if (this.disposed) return;
    if (this.opening) { this.stage.removeChild(this.opening); this.opening.destroy({ children:true, texture:false, baseTexture:false }); }
    const spine = new Spine(data);
    spine.autoUpdate = false;
    this.layoutOpening(spine);
    spine.state.setAnimation(0,'in',false);
    spine.state.addAnimation(0,'loop',true,0);
    this.opening = spine;
    this.stage.addChild(spine);
    this.start();
  }
  async showActor(free = false, multiplier = 0) {
    if (this.opening) this.opening.visible = false;
    if (!this.actor) {
      const data = await loadSpine('zs_zhousi');
      if (this.disposed) return;
      this.actor = new Spine(data);
      this.actor.autoUpdate = false;
      const {x,y,scale}=this.layout.actor;
      this.actor.position.set(x,y);
      this.actor.scale.set(scale);
      this.actor.mask=this.actorMask;
      this.stage.addChild(this.actor);
    }
    this.actor.visible = true;
    this.actor.skeleton.setSkinByName(free && multiplier<50 ? 'qin' : 'jin');
    this.actor.skeleton.setSlotsToSetupPose();
    this.actor.state.setAnimation(0,'loop',true);
    this.start();
  }
  async showHud(value:number,free:boolean){
    if(free){
      if(this.buy)this.buy.visible=false;
      if(!this.hud){const data=await loadSpine('zs_eff_duobei');if(this.disposed)return;this.hud=new Spine(data);this.hud.autoUpdate=false;this.hud.position.set(110,-480);this.stage.addChild(this.hud);}
      this.hud.visible=true;const color=hudTone(value);
      if(color!==this.hudColor){if(this.hudColor)void this.effect('zs_eff_duobei',`${this.hudColor}_qiehuan${['lv','zi'].includes(this.hudColor)?'6':''}`,110,-480,1,1000);this.hud.state.setAnimation(0,color,true);this.hudColor=color;}
    }else{
      if(this.hud)this.hud.visible=false;
      if(!this.buy){const data=await loadSpine('zs_eff_buy');if(this.disposed)return;this.buy=new Spine(data);this.buy.autoUpdate=false;this.buy.position.set(109.5,-462.5);this.buy.state.setAnimation(0,'goumai',true);this.stage.addChild(this.buy);}
      this.buy.visible=true;
    }
    this.start();
  }
  actorWin(level=1) { if (this.actor) { this.actor.state.setAnimation(0,`show${Math.min(4,Math.max(1,level))}`,false); this.actor.state.addAnimation(0,'loop',true,0); this.start(); } }
  hideActor() { if (this.actor) this.actor.visible = false;if(this.buy)this.buy.visible=false;if(this.hud)this.hud.visible=false; }
  async effect(name: string, animation: string, x: number, y: number, scale = 1, lifetime = 1200, skin?: string) {
    const data = await loadSpine(name);
    if (this.disposed) return;
    const spine = new Spine(data);
    spine.autoUpdate = false;
    // The original sweep is anchored to the roll area with pivot.x = -78.
    // Its beam must be clipped to the reel opening, not the whole screen.
    const mask=name==='zs_effect_saoguang' ? new Graphics() : undefined;
    if(mask){mask.beginFill(0xffffff).drawRect(85,-355,923,742).endFill();mask.renderable=false;this.stage.addChild(mask);spine.mask=mask;}
    spine.position.set(x+(mask?78:0),y+(mask?32:0));
    spine.scale.set(scale);
    if(skin){spine.skeleton.setSkinByName(skin);spine.skeleton.setSlotsToSetupPose();}
    spine.state.setAnimation(0,animation,false);
    this.stage.addChild(spine);
    this.effects.push({ spine, end: this.clock + lifetime, mask });
    this.start();
  }
  clearEffects() {
    for (const {spine,mask} of this.effects) { this.stage.removeChild(spine); spine.destroy({children:true,texture:false,baseTexture:false});if(mask){this.stage.removeChild(mask);mask.destroy();} }
    this.effects.length = 0;
  }
  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    document.removeEventListener('visibilitychange',this.visibility);
    this.clearEffects();
    this.stage.destroy({children:true,texture:false,baseTexture:false});
    this.renderer.destroy(false);
    // This standalone page has one scene owner; destroy cached GPU sources on unmount.
    for (const texture of ownedTextures) texture.destroy();
    ownedTextures.clear(); skeletons.clear();
  }
}
