import { photo } from './realPhotos.js'
import rebar from './assets/metalino/products/rebar.svg'
import beam from './assets/metalino/products/beam.svg'
import coil from './assets/metalino/products/coil.svg'
import pipe from './assets/metalino/products/pipe.svg'
import profile from './assets/metalino/products/profile.svg'
import angleChannel from './assets/metalino/products/angle-channel.svg'
import wireCable from './assets/metalino/products/wire-cable.svg'
import stainless from './assets/metalino/products/stainless.svg'
import sections from './assets/metalino/products/sections.svg'
import billets from './assets/metalino/products/billets.svg'
import warehouse from './assets/metalino/products/warehouse.svg'
import vendor from './assets/metalino/products/vendor.svg'
import estimate from './assets/metalino/products/estimate.svg'
import analytics from './assets/metalino/products/analytics.svg'
import procurement from './assets/metalino/products/procurement.svg'
import truck from './assets/metalino/products/truck.svg'
import coilsTruck from './assets/metalino/products/coils-truck.svg'
import factory from './assets/metalino/products/factory.svg'
import plant from './assets/metalino/products/plant.svg'
import molten from './assets/metalino/products/molten.svg'

const real = (slot, fallback) => photo(slot) || fallback

export const images = {
  hero: real('home-hero', warehouse),
  rebar: real('category-rebar', rebar),
  beam: real('category-beam', beam),
  coil: real('category-coil', coil),
  pipe: real('category-pipe', pipe),
  profile: real('category-profile', profile),
  angleChannel: real('category-angle', angleChannel),
  wireCable: real('category-wire', wireCable),
  stainless: real('category-stainless', stainless),
  sections: real('category-sections', sections),
  billets: real('category-billets', billets),
  warehouse: real('category-warehouse', warehouse),
  vendor,
  estimate,
  analytics,
  procurement,
  truck,
  coilsTruck,
  factory,
  plant,
  molten,
  bars: null,
  angle: null
}
images.bars = images.rebar
images.angle = images.angleChannel

export function kindFor(category = '', name = '') {
  const product = String(name || '').trim()
  if (/بیلت|شمش/.test(product)) return 'billets'
  if (/میلگرد|آجدار|خاموت/.test(product)) return 'rebar'
  if (/نبشی|ناودانی/.test(product)) return 'angleChannel'
  if (/تیرآهن|تیر اهن|تیر/.test(product)) return 'beam'
  if (/لوله/.test(product)) return 'pipe'
  if (/پروفیل|قوطی/.test(product)) return 'profile'
  if (/استیل|ضدزنگ/.test(product)) return 'stainless'
  if (/ورق|کویل/.test(product)) return 'coil'
  if (/سیم|کابل|مفتول|توری/.test(product)) return 'wireCable'

  const value = String(category || '').trim()
  if (/میلگرد|آجدار|خاموت/.test(value)) return 'rebar'
  if (/نبشی و ناودانی/.test(value)) return 'sections'
  if (/تیرآهن|تیر اهن|ناودانی/.test(value)) return 'beam'
  if (/نبشی/.test(value)) return 'angleChannel'
  if (/ورق|کویل/.test(value)) return 'coil'
  if (/پروفیل/.test(value)) return 'profile'
  if (/لوله/.test(value)) return 'pipe'
  if (/استیل/.test(value)) return 'stainless'
  if (/سیم|کابل/.test(value)) return 'wireCable'
  return 'sections'
}

export function imageFor(category = '', name = '') {
  return images[kindFor(category, name)]
}

export function imageForProduct(attributes = {}, category = '', name = '') {
  const slot = String(attributes?.photo || '').trim()
  const direct = slot ? photo(slot) : ''
  if (direct) return direct
  const product = String(name || '')
  if (/کرکره|ورق گالوانیزه|گالوانیزه ورق/.test(product)) return photo('product-corrugated') || images.coil
  if (/تیرآهن گالوانیزه|گالوانیزه تیرآهن/.test(product)) return photo('product-beam-alt') || images.beam
  return imageFor(category, name)
}
