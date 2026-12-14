import catalog from './assets/metalino/scenes/catalog.jpg'
import factory from './assets/metalino/scenes/factory.jpg'
import factoryClose from './assets/metalino/scenes/factory-close.jpg'
import network from './assets/metalino/scenes/network.jpg'
import gantry from './assets/metalino/scenes/gantry.jpg'
import shield from './assets/metalino/scenes/shield.jpg'
import duskYard from './assets/metalino/scenes/dusk-yard.jpg'
import networkDusk from './assets/metalino/scenes/network-dusk.jpg'
import construction from './assets/metalino/scenes/construction.jpg'
import yardHero from './assets/metalino/scenes/yard-hero.jpg'
import freightHighway from './assets/metalino/scenes/freight-highway.jpg'
import freightHighwayWide from './assets/metalino/scenes/freight-highway-wide.jpg'
import beamYard from './assets/metalino/scenes/beam-yard.jpg'
import steelSite from './assets/metalino/scenes/steel-site.jpg'

export { catalog, factory, factoryClose, network, gantry, shield, duskYard, networkDusk, construction, yardHero, freightHighway, freightHighwayWide, beamYard, steelSite }

export function sceneBand ({ scene, eyebrow, title, text, actions = '', position = 'center', split = '', compact = false, mirror = true, className = '' }) {
  return `<section class="scene-band${compact ? ' scene-band--compact' : ''} ${className}" style="--scene-position:${position}">
    <div class="scene-band-media${mirror ? ' is-mirror' : ''}${split === 'top' ? ' is-top' : split === 'bottom' ? ' is-bottom' : ''}" style="background-image:url('${scene}')" aria-hidden="true"></div>
    <div class="scene-band-scrim" aria-hidden="true"></div>
    <div class="scene-band-copy">
      <span class="eyebrow">${eyebrow}</span>
      <h2>${title}</h2>
      <p>${text}</p>
      ${actions ? `<div class="scene-band-actions">${actions}</div>` : ''}
    </div>
  </section>`
}
