// Single switch for every vendor-facing surface; flip to true to bring vendors back.
export const VENDORS_ENABLED = false

export function soonHtml (modifier = '') {
  return `<span class="soon-typing${modifier ? ' ' + modifier : ''}" aria-label="به‌زودی..."><span class="soon-word">به‌زودی</span><span class="soon-dots" aria-hidden="true"><i style="--i:0">.</i><i style="--i:1">.</i><i style="--i:2">.</i></span></span>`
}
