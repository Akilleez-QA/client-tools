import { readDDS } from '../tools/dds.mjs';
import { cabinObstacles } from './cabin-floor.mjs';
import { bindShipInput } from './ship-input.mjs';

const exterior = [['bow','Front'],['side','Side'],['stern','Engines'],['top','Top'],['belly','Underside']];
const interior = props => [
  ['ramp','Ramp'], ['bridge','Cockpit'], ['pilot',props ? 'Pilot seat' : 'Pilot view'], ['aft','Aft cabin'],
  ...(props ? [['terminal','Terminal']] : [])
];
const modes = [['exterior','Exterior'],['interior','Interior'],['textures','Textures']];
const tips = {
  exterior: 'Drag to orbit · Scroll to zoom · Shift-drag to pan',
  interior: 'Drag to look around · Move with WASD or the direction pad · Scroll to zoom',
  textures: 'Select a texture to inspect its original pixels and mip levels.'
};
const url = key => 'preview-media/' + encodeURIComponent(key);
const count = value => value.toLocaleString('en-US');
// Three 16-bit indices take six bytes, exactly eight Base64 characters.
const faces = ({ parts }) => parts.reduce((n, p) => n + p.i.length / 8, 0);
const labels = new Map([
  ['collar.dds','Collar'], ['console.dds','Console'], ['hull.dds','Hull'],
  ['interior.dds','Interior panels'], ['recess.dds','Recess'],
  ['yt1300_cockpitchair_s01.dds','Pilot chair'],
  ['frn_all_data_terminal_wall_s2_base.dds','Terminal housing'],
  ['frn_all_data_terminal_wall_s2_scr.dds','Terminal screen']
]);

export function localShip(ctx, feature) {
  const model = ctx.state.localShip;
  if (model && model.id === feature.id && model.kit === feature.delivery?.kit) return model;
}

export function shipPoster(ctx, feature, hero = false) {
  const info = localShip(ctx, feature);
  if (!info) return '';
  const file = info.posters?.hull;
  const src = file ? `src="${ctx.esc(url(file))}"` : 'data-ship-cover';
  return `<img class="ship-cover${hero ? ' cover' : ''}" alt="" ${src}>`;
}

function buttons(items, attr) {
  return items.map(([value,title],i)=>`<button type="button" data-${attr}="${value}" aria-pressed="${i===0}">${title}</button>`).join('');
}

// Render the FLR triangles and POB barriers in the same frame as walking.
// The ship's nose points up and the heading turns with the camera.
function deckPlan(info) {
  const floor = info.floor.map(face => {
    const [x,y,z,b,u,c,d,v,e] = face.map(Number);
    const fill = y !== u || y !== v ? '#91734b' : y > 0 ? '#365d73' : '#284354';
    return `<polygon points="${x},${-z} ${b},${-c} ${d},${-e}" fill="${fill}" stroke="${fill}" stroke-width=".04"/>`;
  });
  const walls = cabinObstacles(info).map(box => {
    const [x,,z,x1,,z1] = box.map(Number);
    return `<rect x="${x}" y="${-z1}" width="${x1-x}" height="${z1-z}" fill="#98afbd"/>`;
  });
  return `<div class="ship-plan" role="img" aria-label="Deck plan. Cockpit at the top, ramp in gold. The arrow shows your position and heading." hidden>
    Cockpit
    <svg viewBox="-2.85 -6.6 5.7 13.2" aria-hidden="true">
      ${floor.join('')}${walls.join('')}
      <g data-heading>
        <circle r=".55" fill="#0c1c28" stroke="#a8ffec" stroke-width=".07"/>
        <path d="M0 -.54 .39 .32 0 .16 -.39 .32Z" fill="#8bf5da"/>
      </g>
    </svg>
    Aft
  </div>`;
}

export function shipInspector(ctx, feature) {
  const info = localShip(ctx, feature);
  if (!info) return '';
  const { esc, icon } = ctx;
  const poster = info.posters?.hull;
  return `<section class="ship" data-ship aria-label="3D ship viewer">
    <div class="ship-bar">
      <div role="group" class="ship-tabs" aria-label="View the ship">${buttons(modes,'zone')}</div>
      <div class="ship-options">
        <label class="ship-detail"><span>Hull</span>
          <select aria-label="Hull detail"><option value="near">High detail</option><option value="far">Low detail</option>
          <option value="compare">Compare detail</option></select>
        </label>
        <button type="button" data-plan aria-pressed="false" hidden>${icon('layers')} Deck plan</button>
        <button type="button" data-wire aria-pressed="false">${icon('grid')} Wireframe</button>
        <button type="button" data-expand aria-label="Expand viewer" title="Expand viewer" aria-pressed="false">
          <svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5"/></svg>
        </button>
      </div>
    </div>
    <div class="ship-stage">
      <canvas class="ship-scene" tabindex="0" aria-label="Interactive ship model. Drag or use arrow keys to turn. Plus and minus zoom. Home resets the camera. Move inside with WASD." hidden></canvas>
      <img class="ship-still" alt="" ${poster ? `src="${esc(url(poster))}"` : 'hidden'}>
      <div class="ship-load" role="status">Loading the ship…</div>
      <div class="ship-comparison" hidden>
        <span>Low detail</span><span>High detail</span>
        <div class="ship-seam"><b aria-hidden="true">↔</b></div>
        <input type="range" min="0" max="100" value="50" aria-label="Compare hull detail">
      </div>
      ${deckPlan(info)}
      <div class="ship-walk" role="group" aria-label="Move through the cabin" hidden>
        <button data-move="forward" aria-label="Move forward">↑</button>
        <button data-move="left" aria-label="Step left">←</button>
        <button data-move="back" aria-label="Move back">↓</button>
        <button data-move="right" aria-label="Step right">→</button>
      </div>
      <div class="ship-zoom" role="group" aria-label="Camera controls" hidden>
        <button type="button" data-step="out" aria-label="Zoom out">−</button>
        <button type="button" data-step="in" aria-label="Zoom in">+</button>
        <button type="button" data-step="home">Reset</button>
      </div>
      <div class="ship-textures" hidden>
        <div class="ship-map"><canvas role="img"></canvas></div>
        <div class="ship-picker">
          <div class="eyebrow">Texture maps</div>
          <div class="ship-swatches" role="group" aria-label="Choose a texture"></div>
          <p class="ship-map-info"></p>
          <label>Mip level <select aria-label="Mip level"></select></label>
        </div>
      </div>
    </div>
    <div class="ship-deck">
      <div class="ship-angles" role="group" aria-label="Exterior viewpoints">${buttons(exterior,'camera')}</div>
      <div class="ship-angles" role="group" aria-label="Interior viewpoints" hidden>${buttons(interior(info.props),'camera')}</div>
      <span class="ship-stats"></span>
    </div>
    <div class="ship-hint" aria-live="polite">${tips.exterior}</div>
  </section>
  <div class="ship-credit">
    <span>3D assets by ${esc(feature.by)}${info.props ? ' · Chair and terminal from local game files' : ''}</span>
    <span class="ship-links">
      <a href="${esc(feature.source)}/tree/${esc(info.kit)}/art" rel="noreferrer noopener" target="_blank">Source artwork ${icon('next')}</a>
      <a href="${esc(feature.source)}/blob/${esc(info.kit)}/LICENSE" rel="noreferrer noopener" target="_blank">Noncommercial license ${icon('next')}</a>
    </span>
  </div>`;
}

async function read(file, signal) {
  const res = await fetch(url(file), { signal, credentials:'same-origin', redirect:'error', cache:'no-store' });
  if (!res.ok) throw new Error('Reload to reconnect to the private gallery.');
  return file.endsWith('.json') ? res.json() : readDDS(await res.arrayBuffer());
}

async function media(info, signal) {
  const names = [...new Set(info.materials.map(m=>m.map))];
  const fetchPair = async ([key,file])=>[key, await read(file,signal)];
  const [models,maps,engine] = await Promise.all([
    Promise.all(Object.entries(info.models).map(fetchPair)).then(Object.fromEntries),
    Promise.all(names.map(name=>fetchPair([name,name]))),
    import('./ship-render.mjs').catch(()=>null)
  ]);
  return { models, textures: new Map(maps), engine };
}

async function renderCover(info) {
  const controller = new AbortController();
  const data = await media(info,controller.signal);
  if (data.engine) {
    try {
      const canvas = document.createElement('canvas');
      const ignore = () => {};
      const scene = data.engine.createShipView(canvas, info, data, controller.signal, ignore, ignore);
      const image = scene.cover();
      if (image) return image;
    } catch {
      // A browser without WebGL can still show the actual hull atlas.
    } finally { controller.abort(); }
  }
  const canvas = document.createElement('canvas');
  const map = info.materials.find(m=>m.texture==='hull.dds').map;
  draw(canvas, data.textures.get(map).levels[0]);
  return canvas.toDataURL('image/webp', .9);
}

// Retain one still per local listing for this tab. The decoded meshes, maps
// and graphics context can be released as soon as the image is drawn.
const covers = new WeakMap();
export function bindShipPosters({ root, state }) {
  const images = root.querySelectorAll('[data-ship-cover]');
  if (!images.length) return;
  const info = state.localShip;
  if (!covers.has(info)) covers.set(info, renderCover(info));
  covers.get(info).then(url => {
    for (const image of images) if (image.isConnected) image.src = url;
  }).catch(() => {
    covers.delete(info);
    for (const image of images) image.alt = 'Local ship cover unavailable';
  });
}

function draw(canvas, level) {
  const { width, height, pixels } = level;
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  const image = context.createImageData(width,height);
  image.data.set(pixels);
  // A specular channel is independent of diffuse color in these materials.
  for (let i=3; i<image.data.length; i+=4) image.data[i] = 255;
  context.putImageData(image,0,0);
}

function setupTextures(root, info, textures) {
  const holder = root.querySelector('.ship-swatches'), canvas = root.querySelector('.ship-map canvas');
  const caption = root.querySelector('.ship-map-info'), mip = root.querySelector('.ship-picker select');
  const maps = [...new Map(info.materials.map(m=>[m.map,m.texture]))];
  maps.sort(([,a],[,b])=>Number(b==='hull.dds')-Number(a==='hull.dds'));
  for (const [file,name] of maps) {
    const image = textures.get(file);
    const button = document.createElement('button');
    button.type = 'button';
    const thumb = document.createElement('canvas');
    thumb.setAttribute('aria-hidden','true');
    draw(thumb, image.levels.find(m=>m.width<=64) ?? image.levels.at(-1));
    const label = labels.get(name) || name;
    button.append(thumb, label);
    button.onclick = () => {
      for (const child of holder.children) child.setAttribute('aria-pressed',String(child===button));
      canvas.setAttribute('aria-label',label+' texture');
      caption.textContent = name+' · '+image.format+' · '+image.levels.length+' levels';
      mip.replaceChildren(...image.levels.map((level,i)=>new Option(i+' · '+level.width+' × '+level.height,i)));
      mip.onchange = ()=>draw(canvas,image.levels[mip.selectedIndex]);
      mip.onchange();
    };
    holder.append(button);
  }
  holder.firstElementChild.onclick();
}

export function bindShip(ctx, feature) {
  const root = ctx.root.querySelector('[data-ship]'), info = localShip(ctx,feature);
  if (!root || !info) return;
  const controller = new AbortController(), { signal } = controller;
  const one = selector => root.querySelector(selector);
  const many = selector => [...root.querySelectorAll(selector)];
  const canvas = one('.ship-scene'), still = one('.ship-still'), status = one('.ship-load');
  const choices = many('[data-zone]'), groups = many('.ship-angles');
  const plan = one('.ship-plan'), planToggle = one('[data-plan]'), heading = one('[data-heading]');
  function position([x,,z], yaw) {
    if (!plan.hidden) heading.setAttribute('transform', 'translate('+x+' '+(-z)+') rotate('+(yaw*180/Math.PI)+')');
  }
  const detail = one('.ship-detail select'), wire = one('[data-wire]'), expand = one('[data-expand]');
  const compare = one('.ship-comparison'), range = one('.ship-comparison input'), handle = one('.ship-seam');
  const toggle = (list, selected) => list.forEach(button=>button.setAttribute('aria-pressed', String(button === selected)));
  const selected = { exterior:'bow', interior:'ramp' };
  const active = { ...selected };
  const rendering = new AbortController();
  signal.addEventListener('abort', () => rendering.abort(), { once: true });
  let scene, counts, zone = 'exterior', error = '';
  function message(text) {
    status.textContent = text;
    status.hidden = !text;
  }
  function updateStats() {
    if (!counts) return;
    one('.ship-stats').textContent = zone === 'textures' ? counts.maps+' maps' :
      zone === 'interior' ? count(counts.cabin)+' triangles · '+info.lights.length+' lights' :
      detail.value === 'compare' ? count(counts.far)+' vs '+count(counts.near)+' triangles' :
      count(counts[detail.value])+' triangles';
  }
  function divide() {
    const fraction = range.valueAsNumber/100;
    range.setAttribute('aria-valuetext',range.value+'% low detail, '+(100-range.valueAsNumber)+'% high detail');
    compare.style.setProperty('--split',range.value+'%');
    compare.firstElementChild.hidden = fraction < .16;
    compare.children[1].hidden = fraction > .84;
    scene?.detail(detail.value, fraction);
  }
  function mark(name) {
    for (const group of groups) toggle([...group.children],group.querySelector('[data-camera="'+name+'"]'));
  }
  function display(next) {
    const changed = zone !== next;
    zone = next;
    const maps = zone === 'textures', cabin = zone === 'interior';
    toggle(choices, one('[data-zone="'+zone+'"]'));
    root.dataset.zone = zone;
    groups[0].hidden = zone !== 'exterior' || !scene;
    groups[1].hidden = !cabin || !scene;
    one('.ship-detail').hidden = groups[0].hidden;
    one('.ship-textures').hidden = !maps;
    one('.ship-walk').hidden = planToggle.hidden = groups[1].hidden;
    plan.hidden = planToggle.hidden || planToggle.getAttribute('aria-pressed') !== 'true';
    one('.ship-zoom').hidden = wire.hidden = canvas.hidden = maps || !scene;
    compare.hidden = groups[0].hidden || detail.value !== 'compare';
    one('.ship-hint').textContent = tips[zone];
    const poster = info.posters?.[cabin ? 'cabin' : 'hull'];
    still.hidden = maps || !!scene || !poster;
    if (!still.hidden) still.src = url(poster);
    message(maps || scene ? '' : error);
    scene?.show(!maps);
    if (!maps && scene) {
      if (changed) {
        scene.enter(cabin);
        mark(active[zone]);
      }
      divide();
    }
    updateStats();
  }
  // A native modal keeps search shortcuts and keyboard focus inside the
  // viewer. Move the same canvas so expansion preserves the current pose.
  const overlay = document.createElement('dialog');
  overlay.className = 'ship-overlay';
  overlay.setAttribute('aria-label','Expanded ship viewer');
  function setExpanded(open) {
    if (open === overlay.open) return;
    if (open) {
      root.after(overlay);
      overlay.append(root);
      overlay.showModal();
    } else {
      overlay.close();
      overlay.before(root);
      overlay.remove();
    }
    root.classList.toggle('is-expanded',open);
    expand.title = open ? 'Exit expanded view' : 'Expand viewer';
    expand.setAttribute('aria-label',expand.title);
    expand.setAttribute('aria-pressed',String(open));
    (open && !canvas.hidden ? canvas : expand).focus({ preventScroll:true });
  }
  expand.onclick = () => setExpanded(!overlay.open);
  overlay.oncancel = e => { e.preventDefault(); setExpanded(false); };
  signal.addEventListener('abort', () => setExpanded(false), { once:true });
  function failure(text) {
    rendering.abort();
    scene = null;
    error = text;
    display(zone);
  }
  for (const button of choices) {
    button.disabled = true;
    button.onclick = () => {
      display(button.dataset.zone);
      if (!canvas.hidden) canvas.focus({preventScroll:true});
    };
  }
  for (const button of many('[data-camera]')) {
    button.onclick = () => {
      const name = button.dataset.camera;
      selected[zone] = active[zone] = name;
      scene.visit(name);
      mark(name);
      canvas.focus({preventScroll:true});
    };
  }
  planToggle.onclick = () => {
    planToggle.setAttribute('aria-pressed',String(plan.hidden));
    display(zone);
    canvas.focus({ preventScroll:true });
  };
  wire.onclick = () => {
    const enabled = wire.getAttribute('aria-pressed') !== 'true';
    wire.setAttribute('aria-pressed',String(enabled));
    scene.wireframe(enabled);
    canvas.focus({ preventScroll:true });
  };
  detail.onchange = () => { range.value = '50'; display(zone); };
  range.oninput = divide;
  handle.onpointerdown = event => {
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    range.focus({preventScroll:true});
    handle.setPointerCapture(event.pointerId);
  };
  handle.onpointermove = event => {
    if (!handle.hasPointerCapture(event.pointerId)) return;
    const box = compare.getBoundingClientRect();
    range.value = Math.round((event.clientX - box.left)*100/box.width);
    divide();
  };
  handle.ondblclick = () => { range.value = '50'; divide(); };
  const reset = () => {
    range.value = '50'; divide();
    scene?.reset();
    mark(active[zone] = selected[zone]);
  };
  one('[data-step="home"]').onclick = reset;
  one('[data-step="in"]').onclick = () => scene?.zoom(1.23);
  one('[data-step="out"]').onclick = () => scene?.zoom(1/1.23);

  async function init() {
    const { models, textures, engine } = await media(info, signal);
    if (signal.aborted) return;
    counts = { near:faces(models.near), far:faces(models.far), cabin:faces(models.cabin), maps:textures.size };
    setupTextures(root,info,textures);
    if (engine) {
      try {
        canvas.hidden = false;
        const moved = () => {
          if (active[zone]) mark(active[zone] = '');
        };
        scene = engine.createShipView(canvas, info, { models,textures }, rendering.signal, moved, failure, position);
        bindShipInput(canvas, root, { ...scene, reset }, rendering.signal);
      } catch (e) {
        rendering.abort();
        scene = null;
        error = e.message || 'This browser could not open the 3D view.';
      }
    } else error = 'The 3D renderer could not load. Reload to reconnect.';
    choices.forEach(button=>{ button.disabled = false; });
    display('exterior');
  }
  for (const el of [wire,one('.ship-detail'),...groups]) el.hidden = true;
  init().catch(e=>{
    if (signal.aborted) return;
    canvas.hidden = true;
    message(e.message || 'Cannot load the local ship. Reload to reconnect.');
  });
  return () => { controller.abort(); };
}
