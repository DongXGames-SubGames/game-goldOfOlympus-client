import { computed, onBeforeUnmount, onMounted, shallowRef } from 'vue'

// All field-space values are relative to the top of the middle row and
// the left edge of the 1080-unit temple. The viewport may extend either side.
export function measureStage(width: number, height: number) {
  const landscape = width >= height
  const scale = landscape ? Math.min(width / 1660, height / 1188) : Math.min(width / 1080, height / 1850)
  const w = width / scale,
    h = height / scale
  const center = h / 2 - (landscape ? 6 : 0)
  const sideScale = Math.min(1, (w / 2 - 540) / 380)
  return {
    landscape,
    width: w,
    height: h,
    scale,
    center,
    fieldLeft: w / 2 - 540,
    sideScale: landscape ? sideScale : 1,
    actor: landscape
      ? { x: -198 + (1 - sideScale) * 170, y: 395, scale: 0.87 - (1 - sideScale) * 0.54 }
      : { x: 248, y: -130, scale: 0.85 },
  }
}
export type StageLayout = ReturnType<typeof measureStage>

export function useViewport() {
  const read = () =>
    measureStage(Math.max(document.documentElement.clientWidth, 1), Math.max(window.innerHeight, 1))
  const layout = shallowRef(read())
  function resize() {
    const next = read(),
      old = layout.value
    if (next.scale !== old.scale || next.width !== old.width || next.height !== old.height)
      layout.value = next
  }
  onMounted(() => {
    resize()
    window.addEventListener('resize', resize)
  })
  onBeforeUnmount(() => window.removeEventListener('resize', resize))
  const stageStyle = computed(() => {
    const { height, width, scale, center, fieldLeft, sideScale } = layout.value
    return {
      width: width + 'px',
      height: height + 'px',
      transform: 'scale(' + scale + ')',
      '--center': center + 'px',
      '--field-left': fieldLeft + 'px',
      '--side-scale': sideScale,
      '--pixel': 1 / scale + 'px',
    }
  })
  return {
    layout,
    stageStyle,
    landscape: computed(() => layout.value.landscape),
    logicalHeight: computed(() => layout.value.height),
    logicalWidth: computed(() => layout.value.width),
  }
}
