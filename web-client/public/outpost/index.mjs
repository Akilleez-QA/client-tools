import { initCommunity, renderTrending, bindTrending, bindCommunity } from './ui/community.mjs';
import { icon } from './icons.mjs';
import { renderCatalog, bindCatalog, card } from './ui/catalog.mjs';
import { renderCollections, bindCollections } from './ui/collections.mjs';
import { renderCompose, bindCompose } from './ui/compose.mjs';
import { renderShare, bindShare } from './ui/share.mjs';
import { renderUpdates, bindUpdates } from './ui/updates.mjs';
import { renderLibrary, bindLibrary } from './ui/library.mjs';
import { renderPalette, bindPalette } from './ui/palette.mjs';
import { renderStudio, bindStudio } from './ui/studio.mjs';
import { renderHud, bindHud } from './ui/hud.mjs';
import { renderGuides, bindGuides } from './ui/guides.mjs';

const root = document.querySelector('#outpost');
const search = document.querySelector('#siteQuery');
const bar = document.querySelector('#context');
const message = document.querySelector('#message');
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = text => String(text ?? '').replace(/[&<>"']/g, ch => entities[ch]);
const art = key => 'art/' + encodeURIComponent(key) + '.svg';
const link = (path, label, style = 'btn') =>
  `<a class="${esc(style)}" href="#${esc(path)}">${esc(label)}</a>`;

let timer, searchTimer, request = 0;
let renderer;
const position = new Map();
history.scrollRestoration = 'manual';

function notify(label) {
  clearTimeout(timer);
  message.textContent = label;
  timer = setTimeout(() => { message.textContent = ''; }, 4800);
}

function save(name, value) {
  const mime = { type: 'application/json' };
  let file = new Blob([JSON.stringify(value, null, 2) + '\n'], mime);
  if (file.size > 2 * 1024 * 1024) file = new Blob([JSON.stringify(value)], mime);
  const href = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 30000);
}

function go(path) {
  if (location.hash === '#' + path) return navigate();
  location.hash = path;
}

async function exchange(change) {
  const response = await fetch('api/' + (change ? 'action' : 'state'), {
    cache: 'no-store', credentials: 'same-origin', redirect: 'error',
    ...(change && {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Outpost-Token': ctx.state.token },
      body: JSON.stringify({ ...change, revision: ctx.state.revision }),
    }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'The library could not complete that action.');
  return result;
}

let changes = Promise.resolve();
function mutate(action, payload = {}) {
  if (ctx.state.mode !== 'local') return Promise.reject(new Error('Open Mods on your local Web Client first.'));
  const next = changes.then(async () => {
    const state = await exchange({ action, payload });
    ctx.state = state;
    navigation();
    return state;
  });
  changes = next.catch(() => {});
  return next;
}

function review(profile) {
  ctx.draft = structuredClone(profile);
  return go('review');
}

const ctx = {
  root, esc, art, icon, link, go, save, notify, mutate, render, review,
  state: null, query: '', route: '', draft: null, card: (kind, entry) => card(ctx, kind, entry),
};

const groups = [
  ['discover', ['discover', 'project', 'preview', 'feature', 'new', 'trending']],
  ['collections', ['collections', 'collection', 'open']],
  ['library', ['library', 'share', 'review', 'updates']],
  ['galaxies', ['galaxies']],
  ['tools', ['tools', 'studio', 'compose', 'palette', 'import', 'guides', 'hud']],
];

function navigation() {
  const first = ctx.route.split('/')[0];
  const active = groups.find(([, keys]) => keys.includes(first))?.[0];
  document.querySelectorAll('.nav a').forEach(a => {
    const here = a.hash === '#' + active;
    if (here) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
    a.classList.toggle('active', here);
  });
  const { mode, boot, updates } = ctx.state;
  const count = n => n ? `<span class="count">${n}</span>` : '';
  const pending = boot.changed ? '<a href="#library" class="return">Next launch</a>' : '';
  const total = updates.mods.length + updates.collections.length + Number(!!updates.client);
  const mine = mode === 'local';
  document.querySelector('.headerRight').hidden = !mine;
  bar.innerHTML = (mine ?
    `<a class="return" href="/">${icon('back')} Web Client</a><span class="sep"></span>
      <span class="mode">${boot.mode === 'multi' ? 'Web Multi' : boot.mode === 'solo' ? 'Web Solo' : 'Library'}${pending ? ' · ' : ''}${pending}</span>` :
    `<span class="eyebrow">${icon('globe')} Catalog</span>`) +
    `<nav class="right" aria-label="Activity">
      ${ctx.state.community || ctx.state.communityURL ? `<a href="#trending">${icon('star')} Trending</a>` : ''}
      <a href="#new">${icon('spark')} New mods ${mine ? count(updates.newMods.length + updates.newCollections.length) : ''}</a>
      <a href="#updates">${icon('refresh')} Updates ${count(total)}</a>
      <a class="mode" href="#guides">${icon('book')} Guides</a>
    </nav>`;
  for (const a of bar.querySelectorAll('a[href^="#"]'))
    if (a.hash === '#' + first) a.setAttribute('aria-current', 'page');
}

const views = new Map();
function group(paths, draw, bind) {
  for (const key of paths.split(' ')) views.set(key, [draw, bind]);
}
group('discover project feature preview galaxies', renderCatalog, bindCatalog);
group('trending', renderTrending, bindTrending);
group('collections collection', renderCollections, bindCollections);
group('share open', renderShare, bindShare);
group('compose', renderCompose, bindCompose);
group('library review', renderLibrary, bindLibrary);
group('new updates', renderUpdates, bindUpdates);
group('tools studio import', renderStudio, bindStudio);
group('hud', renderHud, bindHud);
group('guides', renderGuides, bindGuides);
group('palette', renderPalette, bindPalette);

const tools = new Map([
  ['texture', 'Texture'], ['painting', 'Painting'], ['iff', 'Iff'],
  ['table', 'Table'], ['stf', 'Stf'], ['tre', 'Tre'],
]);
const styleLoads = new Map();
async function toolPage(id) {
  const name = tools.get(id);
  if (!name) return;
  if (!styleLoads.has(id)) {
    const sheet = document.createElement('link');
    sheet.rel = 'stylesheet';
    sheet.href = 'tools/' + id + '.css';
    styleLoads.set(id, new Promise((resolve, reject) => {
      sheet.onload = resolve;
      sheet.onerror = () => reject(new Error('Cannot load tool styles.'));
    }));
    document.head.append(sheet);
  }
  const [module] = await Promise.all([import('./tools/' + id + '.mjs'), styleLoads.get(id)]);
  return [module['render' + name], module['bind' + name]];
}

let releaseView;
function render() {
  if (!renderer) return;
  if (typeof releaseView === 'function') releaseView();
  releaseView = null;
  const [draw, bind] = renderer;
  root.innerHTML = draw(ctx);
  releaseView = bind?.(ctx);
  document.title = (root.querySelector('h1')?.textContent || 'Mods') + ' · JAFFM Outpost';
}

function report(error) {
  root.innerHTML = `<section class="box">
    <h1>Couldn’t open this page</h1><p class="wrap">${esc(error.message)}</p>
    <div class="actions"><button class="btn primary" id="retry">Reload</button>${link('discover','Browse mods')}</div>
    </section>`;
  root.querySelector('#retry').onclick = () => location.reload();
}

async function navigate() {
  const epoch = ++request;
  clearTimeout(searchTimer);
  const path = location.hash.slice(1) || 'discover';
  const [route, query] = path.split('?');
  const [key, part] = route.split('/');
  const prev = ctx.route;
  if (prev) position.set(prev, window.scrollY);
  if (key !== 'review' && prev === 'review') ctx.draft = null;
  ctx.route = route;
  ctx.query = new URLSearchParams(query).get('q')?.slice(0,110) || '';
  const typing = document.activeElement === search && key === 'discover';
  if (!typing) search.value = ctx.query;
  try {
    const next = key === 'tools' && part ? await toolPage(part) : views.get(key);
    if (epoch !== request) return;
    renderer = next ?? [() => `<div class="box"><h1>Page unavailable</h1>${link('discover','Browse mods')}</div>`];
    navigation();
    render();
    if (!typing) root.focus({ preventScroll: true });
    const returning = ['discover','collections','library','tools'].includes(key) &&
      /^(project|feature|preview|collection|review|tools\/)/.test(prev);
    window.scrollTo(0, returning ? position.get(route) || 0 : 0);
  } catch (e) { report(e); }
}

function find() {
  clearTimeout(searchTimer);
  const value = search.value.trim();
  const path = value ? 'discover?q=' + encodeURIComponent(value) : 'discover';
  if (ctx.route === 'discover') {
    history.replaceState(null, '', '#' + path);
    navigate();
  } else go(path);
}

document.querySelector('#searchForm').onsubmit = event => {
  event.preventDefault();
  find();
  search.blur();
  root.focus({ preventScroll: true });
};
search.oninput = () => {
  clearTimeout(searchTimer);
  if (ctx.route === 'discover') searchTimer = setTimeout(find, 180);
};
document.addEventListener('keydown', event => {
  if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey &&
    !event.target.closest('input,textarea,select,[contenteditable],dialog')) {
    event.preventDefault();
    search.focus();
    search.select();
  }
});
document.querySelector('#skip').onclick = e => { e.preventDefault(); root.focus(); };
root.addEventListener('click', async e => {
  const button = e.target.closest('button[data-follow],button[data-bookmark]');
  if (!button || button.disabled) return;
  const key = button.dataset.follow || button.dataset.bookmark;
  const follow = !!button.dataset.follow;
  button.disabled = true;
  try {
    await mutate(follow ? 'follow' : 'bookmark', { key });
    if (!button.isConnected) return;
    render();
    const on = ctx.state[follow ? 'following' : 'saved'].includes(key);
    notify(follow ? on ? 'Following in this library' : 'No longer following' : on ? 'Saved in your library' : 'Removed from saved');
  } catch (error) { notify(error.message); button.disabled = false; }
});

try {
  ctx.state = await exchange();
  bindCommunity(ctx);
  // Only the listing signals and rankings depend on this optional request.
  void initCommunity(ctx);
  window.addEventListener('hashchange', navigate);
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
  await navigate();
} catch (e) { report(e); }
