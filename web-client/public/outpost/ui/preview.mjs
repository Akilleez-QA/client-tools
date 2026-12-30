import { hostedLink } from './community.mjs';
import { readDDS } from '../tools/dds.mjs';
import { createModelView } from './mesh-view.mjs';

const media = (ctx, id) => ctx.state.localPreviews?.find(item => item.id === id)?.subjects ?? [];
const url = name => 'preview-media/' + encodeURIComponent(name);
const number = n => n.toLocaleString('en-US');
const modes = [['compare','Compare'],['wire','Wireframe'],['diffuse','Texture'],['normal','Normal map']];
const geometry = parts => ({
  faces: parts.reduce((n, p) => n + p.i.length / 8, 0),
  vertices: parts.reduce((n, p) => n + p.v.length / 32, 0),
});
const size = map => `${number(map.width)} × ${number(map.height)}`;
async function bytes(file, signal) {
  const response = await fetch(url(file), {signal, credentials:'same-origin', redirect:'error', cache:'no-store'});
  if (!response.ok) throw Error('The local preview is unavailable. Reload to reconnect.');
  return new Uint8Array(await response.arrayBuffer());
}
async function picture(file, signal) {
  return readDDS(await bytes(file,signal));
}
async function shapes(file, signal) {
  return JSON.parse(new TextDecoder().decode(await bytes(file, signal)));
}
function drawMap(canvas, data) {
  const { width, height, pixels } = data;
  canvas.width = width;
  canvas.height = height;
  const layer = new ImageData(new Uint8ClampedArray(pixels),width,height);
  // A material alpha channel is not necessarily object opacity.
  for (let i = 3; i < layer.data.length; i += 4) layer.data[i] = 255;
  canvas.getContext('2d').putImageData(layer, 0, 0);
}
export function previewCover(ctx, item, hero = false) {
  const subject = media(ctx,item.id)[0];
  const cls = 'pv-cover' + (hero ? ' cover' : '');
  if (subject?.poster) return `<img class="${cls}" src="${ctx.esc(url(subject.poster))}" alt="">`;
  return `<div class="${cls} pv-plain" aria-hidden="true">${ctx.icon('layers')}</div>`;
}
function inventory(ctx, id) {
  const stats = ctx.state.localPreviews?.find(item => item.id === id)?.inventory;
  if (!stats) return '';
  const counts = [
    ['Textures', stats.textures], ['Static meshes', stats.meshes],
    ['Skinned meshes', stats.skinned], ['Shaders', stats.shaders]
  ];
  const gb = n => (n / 1e9).toFixed(1) + ' GB';
  return `<section class="pv-inventory">
    <header><div class="eyebrow">Preview build</div><h2>Inside the ${number(stats.packs)} archives</h2>
    <p>${number(stats.resources)} unique file paths · ${gb(stats.installedBytes)} assembled${stats.transferBytes ?
      ' · '+gb(stats.transferBytes)+' in transfer files' : ''}</p></header>
    <dl>${counts.map(([type, value]) => `<div><dt>${type}</dt><dd>${number(value)}</dd></div>`).join('')}</dl>
  </section>`;
}
// The signed feed carries metadata only. A local gallery serves media on
// its own origin, with no cross-origin requests from the game gateway.
function galleryLink(ctx, item) {
  const { state } = ctx;
  if (state.mode !== 'local' || state.feed?.status !== 'current' ||
      !/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/outpost\/$/.test(state.communityURL) ||
      !['127.0.0.1', 'localhost'].includes(location.hostname)) return '';
  return hostedLink(ctx, 'preview/' + item.id, 'Open local gallery');
}

export function renderExhibit(ctx, item) {
  const { esc, icon } = ctx;
  const samples = media(ctx,item.id);
  const gallery = !samples.length && galleryLink(ctx, item);
  const nav = samples.map(({title,poster},i) => `<button type="button" class="pv-sample" data-sample="${i}" aria-pressed="${i===0}">
    ${poster ? `<img alt="" src="${esc(url(poster))}">` : ''}<span>${esc(title)}</span></button>`).join('');
  return `<section class="pv wrap" data-preview>
    <div class="pv-head">
      <div><span class="eyebrow">${icon('image')} Client only · In development</span>
        <h1>${esc(item.title)}</h1>
        <div class="who">By ${esc(item.by)} · Estimated release size of ${item.approximateGB} GB</div>
      </div>
      <span class="badge yellow">Preview only</span>
    </div>
    ${samples.length ? `<div class="pv-main">
      <div class="pv-gallery">
        <div class="pv-flex" role="group" aria-label="Model and texture views">
          ${modes.map(([key,label]) => `<button type="button" data-view="${key}" aria-pressed="${key==='compare'}">${label}</button>`).join('')}
        </div>
        <div class="pv-stage">
          <img alt="" data-still hidden>
          <canvas data-model tabindex="0" aria-label="Rotate the model with arrow keys. Use plus and minus to zoom. Home resets the view."></canvas>
          <canvas data-map role="img" hidden></canvas>
          <div class="pv-split" hidden>
            <span>Original</span><span>HD</span>
            <div class="pv-line"></div><div class="pv-handle"><b aria-hidden="true">↔</b></div>
            <input type="range" min="0" max="100" value="50" aria-label="Original and HD comparison">
          </div>
          <div class="pv-state" role="status"></div>
          <div class="pv-controls" aria-label="Camera controls">
            <button type="button" aria-label="Zoom out" data-step="out">−</button>
            <button type="button" aria-label="Zoom in" data-step="in">+</button>
            <button type="button" data-step="reset">Reset</button>
          </div>
        </div>
        <div class="pv-materials pv-flex" hidden></div>
        <div class="pv-instructions small" data-help>Drag to rotate · Scroll to zoom · Shift + drag to pan</div>
      </div>
      <aside class="pv-side">
        <div class="eyebrow">Local assets</div>
        <h2 data-name>${esc(samples[0].title)}</h2>
        <div class="pv-data" aria-live="polite"></div>
        <p class="small pv-note" hidden></p>
        <div class="pv-choose" role="group" aria-label="Choose an object">${nav}</div>
      </aside>
    </div>` : gallery ? `<section class="box">
      <h2>Model comparison</h2>
      <p>The models and textures stay in your local catalog. Open the gallery to compare them in a separate tab.</p>
      ${gallery}
    </section>` : '<p class="callout">This listing has no model files attached here.</p>'}
    ${inventory(ctx,item.id)}
    <div class="pv-copy"><section><h2>About this project</h2><p>${esc(item.description)}</p>
      <p>Other players keep their own visuals. Your galaxy needs no server patch.</p></section>
      <section><h2>Release status</h2>
        <p>The archives are still in development. Downloads and installation are unavailable.</p>
        ${samples.length ? '<p>The objects here come from local files. The viewer leaves your installation unchanged.</p>' : ''}
        <a class="lnk" href="#guides/Archives">How TRE archives work ${icon('arrow')}</a></section></div>
  </section>`;
}

export function bindExhibit(ctx, item) {
  const samples = media(ctx,item.id);
  if (!samples.length) return;
  const panel = ctx.root.querySelector('[data-preview]');
  const get = s => panel.querySelector(s);
  const model = get('[data-model]'), map = get('[data-map]'), still = get('[data-still]');
  const status = get('.pv-state'), rows = get('.pv-data'), help = get('[data-help]');
  const views = [...panel.querySelectorAll('[data-view]')];
  const buttons = [...panel.querySelectorAll('[data-sample]')];
  let modelError = '';
  let current, task, view, hd, references, normal, selected = 'compare';
  const split = get('.pv-split'), range = get('.pv-split input');
  const materialsBar = get('.pv-materials');
  function divide() {
    const ratio = range.valueAsNumber / 100;
    split.style.setProperty('--cut',range.value+'%');
    range.setAttribute('aria-valuetext',range.value+'% original, '+(100-range.valueAsNumber)+'% HD');
    const labels = split.querySelectorAll('span');
    labels[0].hidden = ratio * split.clientWidth < 112;
    labels[1].hidden = (1-ratio) * split.clientWidth < 74;
    view?.setSplit(ratio);
  }
  range.oninput = divide;
  const observe = new ResizeObserver(() => {
    if (!split.hidden && view) divide();
  });
  observe.observe(split);
  // Keep the whole seam draggable. The surrounding model remains available
  // for orbiting, even at the vertical center of the viewer.
  const handle = get('.pv-handle');
  handle.onpointerdown = event => {
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    range.focus({ preventScroll: true });
    handle.setPointerCapture(event.pointerId);
  };
  handle.onpointermove = event => {
    if (!handle.hasPointerCapture(event.pointerId)) return;
    const box = split.getBoundingClientRect();
    if (!box.width) return;
    const cut = (event.clientX-box.left)/box.width;
    range.value = String(cut < 0.015 ? 0 : cut > 0.985 ? 100 : Math.round(cut * 100));
    divide();
  };
  handle.ondblclick = () => { range.value = '50'; divide(); };
  const waiting = text => {status.textContent = text; status.hidden = !text;};
  function dispose() {
    task?.abort();
    view?.dispose();
    view = hd = references = normal = null;
  }
  async function select(mode) {
    const job = task, item = current;
    selected = mode;
    for (const button of views) button.setAttribute('aria-pressed',String(button.dataset.view === selected));
    const spatial = ['compare','wire'].includes(mode);
    const texture = mode === 'diffuse' || mode.startsWith('source-');
    split.hidden = !view || mode !== 'compare';
    materialsBar.hidden = !texture;
    for (const button of materialsBar.children) button.setAttribute('aria-pressed', String(button.dataset.map === mode));
    if (texture) views.find(el => el.dataset.view === 'diffuse').setAttribute('aria-pressed','true');
    get('.pv-controls').hidden = !spatial || !view;
    model.hidden = !spatial || !view;
    map.hidden = true;
    help.textContent = '';
    still.hidden = !!view || !spatial || !item.poster;
    if (!hd) return;
    waiting('');
    if (spatial && view) {
      view.setMode(mode);
      if (mode === 'compare') divide();
      help.textContent = mode === 'compare' ? 'Drag the divider to either edge for a full view · Drag the model to rotate' :
        'Drag to rotate · Scroll to zoom · Shift + drag to pan';
      return;
    }
    if (spatial) {
      help.textContent = modelError || 'Select Texture to inspect the surface maps.';
      return;
    }
    try {
      const isNormal = mode === 'normal';
      if (isNormal && !normal) {
        waiting('Reading normal map…');
        const loaded = await picture(item.normal,job.signal);
        if (task !== job || selected !== mode) return;
        normal = loaded;
      }
      const source = isNormal ? normal : mode.startsWith('source-') ? references[Number(mode.slice(7))] : hd;
      drawMap(map,source.levels[0]);
      const label = isNormal ? 'HD normal map' : materialsBar.querySelector('[aria-pressed="true"]').textContent;
      map.setAttribute('aria-label', item.title + ' · ' + label);
      map.hidden = false;
      waiting('');
      help.textContent = `${size(source)} · ${source.format} · ${source.levels.length} mip levels` + (modelError ? ' · ' + modelError : '');
    } catch (e) { if (task === job && selected === mode) waiting(e.message); }
  }
  function table(base, changed, original, enhanced) {
    const line = (k,a,b) => `<span>${k}</span><span>${a}</span><strong>${b}</strong>`;
    const resolution = texture => texture.width === texture.height ? number(texture.width)+'²' : size(texture);
    const sizes = [...new Set(original.map(resolution))];
    const textures = sizes.length === 1 && original.length > 1 ? original.length+' × '+sizes[0] : original.map(resolution).join(', ');
    rows.innerHTML = line('', 'Original', 'HD')
      + line('Triangles',number(base.faces),number(changed.faces))
      + line('Vertices',number(base.vertices),number(changed.vertices))
      + line('Texture',textures,resolution(enhanced));
  }
  async function load(index) {
    dispose();
    task = new AbortController();
    const job = task, { signal } = task;
    const item = current = samples[index];
    buttons.forEach((el,i)=>el.setAttribute('aria-pressed',String(index===i)));
    get('[data-name]').textContent = item.title;
    const note = get('.pv-note');
    note.textContent = item.note ?? '';
    note.hidden = !item.note;
    modelError = '';
    help.textContent = rows.textContent = '';
    split.hidden = materialsBar.hidden = true;
    materialsBar.replaceChildren();
    model.hidden = map.hidden = true;
    get('.pv-controls').hidden = true;
    views.forEach(el=>{el.disabled=true; el.hidden=el.dataset.view==='normal'&&!item.normal;});
    if (item.poster) still.src = url(item.poster);
    still.hidden = !item.poster;
    waiting('Reading the mesh and textures…');
    try {
      const [parts,base,diffuse,originals] = await Promise.all([
        shapes(item.parts,signal),shapes(item.referenceParts,signal),picture(item.hd,signal),
        Promise.all(item.originals.map(file=>picture(file,signal)))
      ]);
      if (task !== job || signal.aborted || !model.isConnected) return;
      hd = diffuse;references = originals;
      table(geometry(base),geometry(parts),originals,hd);
      ['HD texture', ...originals.map((_,i)=>originals.length === 1 ? 'Original texture' : 'Original texture '+(i+1))]
        .forEach((text,i) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.dataset.map = i ? 'source-'+(i-1) : 'diffuse';
          button.textContent = text;
          button.onclick = () => select(button.dataset.map);
          materialsBar.append(button);
        });
      if (selected.startsWith('source-') && !originals[Number(selected.slice(7))]) selected = 'source-0';
      const materials = new Map(originals.map((source,i)=>[String(i),{original:source.levels[0],hd:hd.levels[0]}]));
      model.hidden = false;
      try {
        const next = await createModelView(model,parts,materials,{signal,referenceParts:base,camera:item.camera});
        if (task !== job || signal.aborted) return next.dispose();
        view = next;
      } catch (e) {
        if (signal.aborted) return;
        model.hidden = true;
        modelError = e.message || 'The model could not be displayed.';
      }
      if (task !== job || signal.aborted) return;
      views.forEach(el=>{el.disabled=!view && ['wire','compare'].includes(el.dataset.view);});
      await select(!view ? 'diffuse' : selected === 'normal' && !item.normal ? 'compare' : selected);
    } catch (e) {
      if (!signal.aborted) waiting(e.message);
    }
  }
  model.addEventListener('modelviewerror',e=>{
    view?.dispose();view=null;
    views.filter(el => ['wire','compare'].includes(el.dataset.view)).forEach(el=>{el.disabled=true;});
    modelError = e.detail;
    void select('diffuse');
  });
  views.forEach(el=>el.onclick=()=>select(el.dataset.view));
  buttons.forEach((el,i)=>el.onclick=()=>load(i));
  get('[data-step="in"]').onclick=()=>view?.zoom(1.2);
  get('[data-step="out"]').onclick=()=>view?.zoom(1/1.2);
  get('[data-step="reset"]').onclick=()=>{
    range.value='50';
    divide();
    view?.reset();
  };
  void load(0);
  return () => { observe.disconnect(); dispose(); };
}
