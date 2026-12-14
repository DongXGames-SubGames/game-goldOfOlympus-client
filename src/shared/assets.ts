export const asset = (path: string) => `${import.meta.env.BASE_URL}game/${path}`;
export const art = (name: string) => asset(`sprites/goldOfOlympus/main/images/${name}.png`);
export const background = (name: string) => asset(`resources/goldOfOlympus/game/bg/mobile/${name}.png`);
export const SYMBOL_ART = ['icon_high4', 'icon_high3', 'icon_high2', 'icon_high1', 'icon_a', 'icon_k', 'icon_q', 'icon_j', 'icon_10', 'icon_scatter'];
export const symbolArt = (symbol: number) => art(SYMBOL_ART[symbol] ?? 'bet_bg_1');
export async function decodeImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}
