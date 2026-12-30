import { resolveProfile } from '../resolve.mjs';
import { compareVersions, validateCollectionExport, validateProfile } from '../model.mjs';
import { downloadListing, renderSignals } from './community.mjs';
import {
  bindPaintingThumbnails, hudInfo, hudLabels, isPainting, paintingLabel, paintingThumbnail, targetLabel
} from './catalog.mjs';

// Keep the current form through a bookmark, a follow or a visit to a release.
// A profile change invalidates the preview. Only review can save a profile.
const drafts = new WeakMap();
const ordered = collection => [...collection.revisions].sort((a, b) => b.revision - a.revision);
const selected = state => state.mode === 'local' ? state.profiles?.find(p => p.id === state.selected) : null;
const hasCommunity = state => state.mode === 'catalog' && state.community === true;
const title = (page, id) => page.projects.get(id)?.title ?? id;
const manifest = (page, ref) => page.projects.get(ref.project)?.releases
  .find(row => row.manifest.version === ref.version)?.manifest;
const modCount = n => `${n} ${n === 1 ? 'mod' : 'mods'}`;
const checked = on => on ? ' checked' : '';
const isHud = m => m?.capability === 'web.hud/1';
const selectedMembers = ({ revision, draft }) => [
  ...revision.required, ...revision.optional.filter(ref => draft.choices.includes(ref.project))
];
const projectMap = catalog => new Map(catalog.projects.map(project => [project.id, project]));

function collectionType(projects, revision) {
  const members = [...revision.required, ...revision.optional].map(ref => manifest({ projects }, ref));
  if (members.every(isHud)) return 'Ground HUD';
  if (members.every(isPainting)) return 'Paintings';
  return '';
}

function hudSummary({ icon, esc }, features) {
  if (!features.length) return '';
  return `<section class="collection-hud full" aria-live="polite">
    <span class="small">Ground HUD</span>
    <ul>${[...new Set(features)].map(key => `<li>${icon(hudInfo[key].icon)}${esc(hudLabels[key])}</li>`).join('')}</ul>
  </section>`;
}

function exclusiveTarget(m) {
  if (isPainting(m)) return 'painting';
  if (m?.capability === 'web.accent/1') return `${m.scene} highlight`;
  if (m?.capability === 'web.palette/1') return 'palette';
  return null;
}

function bookmark({ state, icon, esc }, collection, compact = false) {
  const key = 'collection/' + collection.id;
  const saved = state.saved.includes(key);
  return `<button type="button" class="${compact ? 'tool' : 'smallbtn soft'}" data-bookmark="${esc(key)}"
    aria-pressed="${saved}" aria-label="${saved ? 'Remove from saved' : 'Save'} · ${esc(collection.title)}">
    ${icon('save')}${compact ? '' : saved ? 'Saved' : 'Save'}</button>`;
}

function card(ctx, collection, profile, projects) {
  const { art, icon, esc } = ctx;
  const latest = ordered(collection)[0];
  const type = collectionType(projects, latest);
  const pin = profile?.collections.find(item => item.id === collection.id);
  const status = !pin ? '' : pin.revision < latest.revision ? 'Update available' : `In ${profile.name} · r${pin.revision}`;
  return `<article class="tile collection-tile wrap">
    <div class="photo"><img loading="lazy" src="${esc(art(collection.art))}" alt="">
      <span class="tag">${icon(type === 'Ground HUD' ? 'monitor' : type ? 'image' : 'layers')}
        ${type ? type + ' · ' : ''}${modCount(latest.required.length + latest.optional.length)}</span>
    </div>
    <div class="detail">
      <h3><a href="#collection/${esc(collection.id)}">${esc(collection.title)}</a></h3>
      <span class="small">By ${esc(collection.by)} · Revision ${latest.revision}</span>
      <p>${esc(collection.description)}</p>
      ${hasCommunity(ctx.state) ? renderSignals(ctx, 'collection', collection) : ''}
      <div class="card-bottom">
        <span class="badge ${pin ? 'blue' : ''}">${esc(status || `${latest.required.length} required · ${latest.optional.length} optional`)}</span>
        ${profile ? bookmark(ctx, collection, true) : `<span class="collection-open" aria-hidden="true">View collection ${icon('arrow')}</span>`}
      </div>
    </div>
  </article>`;
}

function gallery(ctx) {
  const { state, icon, art, esc } = ctx;
  const profile = selected(state);
  const { collections, features } = state.catalog;
  const projects = projectMap(state.catalog);
  return `<div class="pair collection-heading">
    <div class="lead"><span class="eyebrow">Community</span>
      <h1>Collections</h1><p>${profile ? 'Try a set of mods together or share the ones you use.'
        : 'Choose a set of mods and download it for review in your local Web Client.'}</p></div>
    <div class="actions">
      <a class="btn soft" href="#open">${icon('download')} Open a collection</a>
      ${profile ? `<a class="btn primary" href="#share/${esc(profile.id)}">${icon('link')} Share my setup</a>` :
        `<a class="btn primary" href="#compose">${icon('pencil')} Open editor</a>`}
    </div>
  </div>
  ${collections.length ? `<div class="cards ${collections.length <= 2 ? 'two' : 'three'} collection-shelf">${collections.map(item => card(ctx, item, profile, projects)).join('')}</div>`
    : '<div class="box"><h2>No collections here yet</h2><p>Open a file from a friend or start your own collection.</p></div>'}
  <section class="topGap split collection-actions">
    <div class="box catalogCTA">
      <div class="eyebrow">${icon('pencil')} Creator Studio</div>
      <h2>Build your own</h2>
      <p>Pick exact versions, credit the creators and decide which mods are optional.</p>
      <div class="actions">
        <a class="smallbtn" href="#compose/new/blank">${icon('plus')} Start empty</a>
        ${profile && (profile.items.length || profile.collections.length) ? `<a class="smallbtn" href="#compose/from/${esc(profile.id)}">${icon('layers')} Use mods from ${esc(profile.name)}</a>` : ''}
        ${profile ? `<a class="smallbtn soft" href="#compose">Open editor ${icon('arrow')}</a>` :
          `<a class="smallbtn soft" href="#studio">Open Studio ${icon('arrow')}</a>`}
      </div>
    </div>
    <a class="box featureTitle collection-aside" href="${features.length ? '#galaxies' : '#discover'}">
      <img alt="" src="${esc(art(features.length ? 'dock' : 'glacier'))}">
      <span class="eyebrow">${icon(features.length ? 'globe' : 'grid')} ${features.length ? 'Galaxy projects' : 'Discover'}</span>
      <h3>${features.length ? 'Check galaxy requirements' : 'Browse individual mods'} ${icon('arrow')}</h3>
    </a>
  </section>`;
}

function copyName(collection, profiles) {
  const names = new Set(profiles.map(profile => profile.name.toLowerCase()));
  let suffix = '';
  for (let i = 2; ; i++) {
    const name = [...collection.title.trim()].slice(0, 64 - suffix.length).join('').trimEnd() + suffix;
    if (!names.has(name.toLowerCase())) return name;
    suffix = ' ' + i;
  }
}

function unavailable(ctx, reason, path = 'collections', action = 'Browse collections') {
  return `<section class="box"><h1>Collection unavailable</h1><p>${ctx.esc(reason)}</p>
    <div class="actions">${ctx.link(path, action, 'btn primary')}${ctx.link('open', 'Open a file')}</div></section>`;
}

function readPage(ctx) {
  const { state, root, route } = ctx;
  const [, id, number, raw, ...rest] = route.split('/');
  const collection = state.catalog.collections.find(item => item.id === id);
  if (!collection) return { error: unavailable(ctx, 'This collection is missing from the current catalog.') };
  const revisions = ordered(collection);
  const revision = number === undefined ? revisions[0] : revisions.find(item => String(item.revision) === number);
  if (!revision) return { error: unavailable(ctx, 'This revision is unavailable. Choose a published revision to compare.',
    'collection/' + id, 'View latest revision') };

  const profile = selected(state);
  const pin = profile?.collections.find(item => item.id === id);
  const offered = revision.optional.map(ref => ref.project);
  // An explicit trailing slash is the sender's choice to include no extras.
  const choices = raw === undefined ? offered.filter(project => pin?.choices.includes(project)) : raw ? raw.split(',') : [];
  if (rest.length || new Set(choices).size !== choices.length || choices.some(project => !offered.includes(project))) {
    return { error: unavailable(ctx, 'These optional choices do not match this revision.',
      `collection/${id}/${number}`, 'Choose options again') };
  }
  const key = JSON.stringify([route, revision.revision, state.mode, profile]);
  let draft = drafts.get(root);
  if (draft?.key !== key || (draft.id && state.profiles.some(p => p.id === draft.id))) {
    draft = { key, choices, keep: true, destination: 'new', name: profile ? copyName(collection, state.profiles) : '' };
    drafts.set(root, draft);
  }
  const projects = projectMap(state.catalog);
  const page = { ctx, collection, revision, revisions, profile, pin, projects, draft, shared: raw !== undefined };
  const groups = new Map();
  for (const ref of revision.optional) {
    const slot = exclusiveTarget(manifest(page, ref));
    if (!slot) continue;
    if (!groups.has(slot)) groups.set(slot, []);
    groups.get(slot).push(ref.project);
  }
  const overlap = [...groups].find(([, ids]) => ids.filter(id => draft.choices.includes(id)).length > 1);
  return { ...page, groups, overlap };
}

function swatch(value) {
  if (!/^[0-9A-F]{6}$/.test(value)) return '';
  return `<svg class="collection-color" viewBox="0 0 28 28" aria-hidden="true">
    <rect x="0" y="0" width="28" height="28" rx="6" fill="#${value}"/></svg>`;
}

function sample({ esc, icon }, m) {
  if (!m) return '';
  if (isPainting(m)) return `<span class="collection-capability">${icon('image')} ${paintingLabel}</span>`;
  if (isHud(m)) {
    const key = m.features.length === 1 ? m.features[0] : null;
    const label = key ? hudLabels[key] : `${m.features.length} HUD readouts`;
    return `<span class="collection-capability">${icon(key ? hudInfo[key].icon : 'monitor')} ${esc(label)}</span>`;
  }
  if (m.capability === 'web.accent/1') return `<span class="collection-chip">${swatch(m.color)}<code>#${esc(m.color)}</code></span>`;
  if (m.capability !== 'web.palette/1') return '';
  return `<span class="collection-strip" aria-hidden="true">${['BaseLight', 'AccentDark', 'AccentLight', 'Highlight', 'TextLight']
    .map(field => swatch(m.ground[field])).join('')}</span>`;
}

function member(page, ref, optional) {
  const { ctx: { esc, art }, draft, profile } = page;
  const project = page.projects.get(ref.project);
  const m = manifest(page, ref);
  const id = esc(ref.project);
  const path = `#project/${id}/${esc(ref.version)}`;
  const pin = profile?.items.find(item => item.project === ref.project);
  const referral = hasCommunity(page.ctx.state) && project?.source && new URL(project.source).origin !== location.origin
    ? ` data-community-referral="project/${id}"` : '';
  const name = esc(title(page, ref.project));
  const on = draft.choices.includes(ref.project);
  // A newer project release is a separate choice. The member link and file
  // export must keep the exact version selected by the collection's curator.
  const latest = project?.releases.reduce((best, { manifest }) =>
    compareVersions(manifest.version, best) > 0 ? manifest.version : best, ref.version);
  const requirements = Object.entries(m?.requires ?? {}).map(([project, version]) =>
    `<a href="#project/${esc(project)}/${esc(version)}">${esc(title(page, project))} ${esc(version)}</a>`);
  return `<div class="rowEntry collection-member">
    ${isPainting(m) ? paintingThumbnail(page.ctx, m) : m ? `<img alt="" src="${esc(art(project.art))}">` : ''}
    <div class="flex">
      <h4><a class="featureTitle" href="${path}">${name}</a> <span class="small">v${esc(ref.version)}</span></h4>
      ${project ? `<span class="small">${isHud(m) ? 'Ground HUD · ' : isPainting(m) ? 'Painting · ' : ''}By ${esc(project.by)}${project.source
        ? ` · <a href="${esc(project.source)}" target="_blank" rel="noopener noreferrer"${referral}>Source</a>` : ''}</span>` : ''}
      ${m ? `<p>${esc(project.description)}</p>` : '<p class="warn">This release is unavailable.</p>'}
      ${requirements.length ? `<span class="small">Requires ${requirements.join(', ')}</span>` : ''}
      ${pin ? `<p class="positive">Pinned separately in ${esc(profile.name)} at ${esc(pin.version)}</p>` : ''}
      ${latest && latest !== ref.version ? `<p><a href="#project/${id}/${esc(latest)}">View newer release v${esc(latest)}</a>.
        This collection keeps v${esc(ref.version)}.</p>` : ''}
    </div>
    ${optional ? `<label class="collection-extra">
      ${sample(page.ctx, m)}
      <span><input type="checkbox" id="extra-${id}" data-extra="${id}" aria-label="Include ${name}"${checked(on)}>
        ${on ? 'Included' : 'Include'}</span></label>`
      : `<a class="collection-required" href="${path}" aria-label="Required release · ${name} ${esc(ref.version)}">
        ${sample(page.ctx, m)}<span class="badge blue">Required</span></a>`}
  </div>`;
}

function contents(page) {
  const { ctx: { esc }, revision, draft, groups, shared, overlap } = page;
  const choices = [...groups].filter(([, ids]) => ids.length > 1);
  const paintings = [...revision.required, ...revision.optional].filter(ref => isPainting(manifest(page, ref)));
  return `<section class="box">
    <div class="pair full"><h2>Inside the collection</h2>
      <span class="small">${revision.required.length} required · ${revision.optional.length} optional</span></div>
    ${paintings.length ? `<p>One picture appears in every matching ${paintingLabel} frame on your Web Client.
      ${paintings.length > 1 ? 'If you include several paintings, choose one in profile review.' : ''}</p>` : ''}
    ${revision.required.length ? `<div class="list">${revision.required.map(ref => member(page, ref, false)).join('')}</div>` : ''}
    ${revision.optional.length ? `<div class="pair full"><h3>Optional extras</h3>
      <span aria-live="polite" class="small">${draft.choices.length} selected</span></div>
      ${shared ? '<p>These choices started from the shared file. You can change them here.</p>' : ''}
      ${revision.optional.filter(ref => isHud(manifest(page, ref))).length > 1
        ? '<p>Choose as many ground HUD extras as you like.</p>' : ''}
      ${choices.filter(([slot]) => slot !== overlap?.[0]).map(([slot]) => `<p>Choose one ${esc(slot)} or leave the options off.</p>`).join('')}
      ${overlap ? `<p class="callout attn">More than one ${esc(overlap[0])} is selected. Keep your choices and review which one to use in the local manager.</p>` : ''}
      <div class="list">${revision.optional.map(ref => member(page, ref, true)).join('')}</div>` : ''}
  </section>`;
}

function revisionChanges(page, previous) {
  const { revision, ctx: { esc } } = page;
  const versionMap = item => new Map(['required', 'optional'].flatMap(role =>
    item[role].map(ref => [ref.project, `${ref.version} · ${role}`])));
  const before = versionMap(previous), after = versionMap(revision);
  const differences = [];
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    if (before.get(id) === after.get(id)) continue;
    differences.push(`<li><strong>${esc(title(page, id))}</strong>
      ${esc(before.get(id) ?? 'New')} → ${esc(after.get(id) ?? 'Removed')}</li>`);
  }
  return `<div class="column full">
    <h3>Revision ${previous.revision} → ${revision.revision}</h3>
    ${differences.length ? `<ul>${differences.join('')}</ul>` : '<p>The same releases and options are available.</p>'}
  </div>`;
}

function history(page) {
  const { ctx: { esc }, collection, revision, revisions, pin } = page;
  const older = revisions.find(item => item.revision < revision.revision);
  const pinned = revisions.find(item => item.revision === pin?.revision);
  const compare = pinned && pinned !== revision ? pinned : older;
  return `<section class="box">
    <div class="pair full"><h2>Release notes</h2>
      <time class="small" datetime="${esc(revision.publishedAt)}">${esc(revision.publishedAt.slice(0, 10))}</time></div>
    <p class="collection-notes">${esc(revision.notes)}</p>
    ${compare ? revisionChanges(page, compare) : ''}
    ${revisions.length > 1 ? `<details id="collection-history"><summary>Revision history</summary>
      <div class="list">${revisions.map(item => `<div class="rowEntry">
        <div class="flex"><strong>Revision ${item.revision}</strong>
          <span class="small"> · ${esc(item.publishedAt.slice(0, 10))}</span><p>${esc(item.notes)}</p></div>
        ${revision === item ? '<span class="badge">Viewing</span>' :
          `<a class="smallbtn" href="#collection/${esc(collection.id)}/${item.revision}">View r${item.revision}</a>`}
      </div>`).join('')}</div></details>` : ''}
  </section>`;
}

function profileDraft(page) {
  const { draft, collection, revision, profile } = page;
  const next = structuredClone(profile);
  const remove = draft.destination === 'remove';
  if (draft.destination === 'new') {
    while (!draft.id || page.ctx.state.profiles.some(p => p.id === draft.id)) {
      draft.id = 'p-' + [...crypto.getRandomValues(new Uint8Array(16))]
        .map(n => n.toString(16).padStart(2, '0')).join('');
    }
    next.id = draft.id;
    next.name = draft.name.trim();
  }
  if (!remove && !draft.keep) {
    next.items = [];
    next.winners = {};
    next.collections = [];
  }
  const position = next.collections.findIndex(item => item.id === collection.id);
  const entry = { id: collection.id, revision: revision.revision, choices: [...draft.choices] };
  if (remove) next.collections = next.collections.filter(item => item.id !== collection.id);
  else if (position < 0) next.collections.push(entry);
  else next.collections[position] = entry;
  // A palette can supply its own original highlight. A release still needed
  // through another collection or an accent must keep its saved choice.
  if (position >= 0 && Object.keys(next.winners).length) {
    const { items } = resolveProfile(page.ctx.state.catalog, { ...next, name: profile.name });
    const retained = new Set(items.map(ref => ref.project));
    for (const [slot, id] of Object.entries(next.winners)) {
      if (!retained.has(id)) delete next.winners[slot];
    }
  }
  return next;
}

function highlights({ esc }, palette) {
  if (!palette) return '';
  return `<dl class="collection-highlights">
    ${['ground', 'space'].map(scene => {
      const color = palette[scene].Highlight;
      return `<div><dt>${scene === 'ground' ? 'Ground' : 'Space'} highlight</dt>
        <dd class="collection-chip">${swatch(color)}<code>#${esc(color)}</code></dd></div>`;
    }).join('')}
  </dl>`;
}

function summary(page) {
  const { ctx: { state, esc }, profile, draft } = page;
  const before = resolveProfile(state.catalog, profile);
  const proposal = profileDraft(page);
  // A partially typed name must not change the release preview.
  const after = resolveProfile(state.catalog, { ...proposal, name: profile.name });
  const row = (label, entries) => entries.length
    ? `<div><span>${label}</span><strong>${esc(entries.join(', '))}</strong></div>` : '';
  const old = new Map(before.items.map(ref => [ref.project, ref.version]));
  const changed = [], kept = [], added = [];
  for (const { project, version } of after.items) {
    const name = title(page, project);
    if (!old.has(project)) added.push(name);
    else if (old.get(project) !== version) changed.push(`${name} ${old.get(project)} → ${version}`);
    else kept.push(name);
    old.delete(project);
  }
  const removed = [...old.keys()].map(id => title(page, id));
  const names = refs => refs.map(ref => title(page, ref.project));
  const inactive = draft.destination !== 'remove' && !after.issues.length && !after.conflicts.length
    ? selectedMembers(page).filter(ref => !after.active.some(item => item.project === ref.project)) : [];
  const messages = after.conflicts.map(({ target, options }) => {
    return `Choose a ${targetLabel(target)} in review. Options include ${options.map(id => title(page, id)).join(', ')}.`;
  });
  const painting = after.active.find(ref => isPainting(manifest(page, ref)));
  const hiddenArt = inactive.filter(ref => isPainting(manifest(page, ref)));
  const hiddenColors = inactive.filter(ref => !isPainting(manifest(page, ref)));
  if (hiddenArt.length) messages.push(`${names(hiddenArt).join(', ')} will stay inactive. You can change the painting in review.`);
  if (hiddenColors.length) messages.push(`Your saved colors take priority over ${names(hiddenColors).join(', ')}. Check the colors in review.`);
  if (after.issues.length) messages.push(after.issues[0]);
  return `<div class="full collection-summary" aria-live="polite">
    ${after.issues.length && !after.items.length ? '' : `
      ${row('Added', added)}${row('Version', changed)}${row('Kept', kept)}
      ${row(draft.destination === 'new' ? 'Left out' : 'Removed', removed)}`}
    ${hudSummary(page.ctx, after.hud)}
    ${painting ? row('Painting', [`${title(page, painting.project)} v${painting.version}`]) : ''}
    ${highlights(page.ctx, after.palette)}
    ${messages.map(item => `<p class="callout attn">${esc(item)}</p>`).join('')}
  </div>`;
}

function reviewPanel(page) {
  const { ctx: { esc, icon }, profile, draft, pin, revision, collection } = page;
  const separate = draft.destination === 'new';
  const removing = draft.destination === 'remove';
  const name = esc(profile.name);
  const empty = !revision.required.length && !draft.choices.length;
  const full = !pin && draft.keep && profile.collections.length >= 64;
  const restricted = !removing && (empty || full);
  const other = profile.items.length || profile.collections.some(item => item.id !== collection.id);
  const action = removing ? 'Review removal' : separate ? 'Review new profile' : 'Review changes';
  return `<form class="box collection-plan" id="collection-plan">
    <span class="eyebrow">${icon('layers')} Profile preview</span>
    <h2>${removing ? 'Remove collection' : separate ? 'Try it separately' : 'Edit your profile'}</h2>
    ${pin ? `<div class="column small">
      <span>${name} uses <a href="#collection/${esc(collection.id)}/${pin.revision}">revision ${pin.revision}</a>.</span>
      <span>${pin.choices.length ? `Extras in ${name} · ${esc(pin.choices.map(id => title(page, id)).join(', '))}` : 'No collection extras selected.'}</span>
    </div>` : ''}
    <label class="field">Destination
      <select id="collection-destination">
        <option value="new"${separate ? ' selected' : ''}>New profile</option>
        <option value="edit"${draft.destination === 'edit' ? ' selected' : ''}>${pin ? 'Edit' : 'Add to'} ${name}</option>
        ${pin ? `<option value="remove"${removing ? ' selected' : ''}>Remove from ${name}</option>` : ''}
      </select>
    </label>
    ${separate ? `<label class="field">New profile name
      <input id="collection-name" value="${esc(draft.name)}" required autocomplete="off"></label>` : ''}
    ${!removing && other ? `<label class="collection-keep">
      <input type="checkbox" id="collection-keep"${checked(draft.keep)}>Keep my other mods</label>` : ''}
    ${removing ? `<p>Remove this collection from ${name}. Separate pins and other collections stay in place.</p>`
      : separate ? `<p>${draft.keep && other ? `Start with a copy of ${name}.` : 'Start with this collection alone.'} ${name} stays unchanged.</p>`
      : !draft.keep && other ? `<p class="callout attn">Keep only this collection in ${name}. This removes all other collections and separate pins from that profile.</p>`
      : `<p>Only ${name} will change. You can check the choices before saving.</p>`}
    ${full ? '<p class="callout attn">This profile already has 64 collections. Start a separate profile with only this collection or free a slot in your library.</p>'
      : !removing && empty ? '<p class="callout attn">Choose at least one extra to try this collection.</p>' : summary(page)}
    <button class="btn primary full" type="submit"${restricted ? ' disabled' : ''}>${action} ${icon('arrow')}</button>
    <small>Review your choices and any conflicts before you save.</small>
  </form>`;
}

function toolsPanel(page) {
  const { ctx: { state, icon, esc }, collection, revision, draft, profile } = page;
  const id = esc(collection.id);
  const choices = esc(draft.choices.join(','));
  const canRevise = profile && state.localCollectionIds?.includes(collection.id);
  const selected = selectedMembers(page);
  const selectedHud = !profile && selected.map(ref => manifest(page, ref)).filter(isHud).flatMap(m => m.features);
  const selectedArt = selected.filter(ref => isPainting(manifest(page, ref)));
  const local = new Set(profile ? state.localIds : []);
  const localRefs = collection.revisions.some(row => [...row.required, ...row.optional].some(ref => local.has(ref.project)));
  return `<section class="box">
    <div class="eyebrow">${icon('link')} Collection file</div>
    <h3>${profile ? 'Take a copy' : 'Use in the local manager'}</h3>
    <p>The file includes revision history, project IDs, exact versions and your choices for revision ${revision.revision}. Your profile, game files and artwork stay private.</p>
    ${localRefs ? '<small class="warm">This file references local releases. Anyone opening it needs those exact projects in their own catalog.</small>' : ''}
    ${!profile && selectedArt.length ? `<p>Painting · ${esc(selectedArt.map(ref => title(page, ref.project)).join(', '))}</p>` : ''}
    ${!profile ? hudSummary(page.ctx, selectedHud) + '<p>In your local Web Client, go to Mods, choose Collections, then Open a collection to review this file.</p>' : ''}
    <button class="btn full ${profile ? 'soft' : 'primary'}" type="button" id="collection-download"
      ${draft.downloading ? 'disabled aria-busy="true"' : ''}>
      ${icon('download')} ${profile ? 'Save collection file' : 'Download collection JSON'}</button>
    <div class="linklist full">
      <a href="#compose/${id}/${revision.revision}/${choices}">Edit a copy ${icon('pencil')}</a>
      ${canRevise ? `<a href="#compose/revise/${id}">Create the next revision ${icon('plus')}</a>` : ''}
      ${profile ? `<a href="#share/${esc(profile.id)}">Share ${esc(profile.name)} ${icon('link')}</a>` : ''}
    </div>
  </section>`;
}

function detail(page) {
  const { ctx, collection, revision, revisions, profile } = page;
  const { state, esc, art, icon } = ctx;
  const key = 'collection/' + collection.id;
  const following = profile && state.following.includes(key);
  const latest = revisions[0];
  const type = collectionType(page.projects, revision);
  return `<nav class="crumb wrap" aria-label="Breadcrumb">
    <a href="#collections">Collections</a>${icon('next')}<strong>${esc(collection.title)}</strong>
  </nav>
  <div class="split collection-page wrap">
    <div class="stack full">
      <div class="hero collection-cover full">
        <img class="cover" src="${esc(art(collection.art))}" alt=""><div class="shade"></div>
        <div class="hero-content">
          <div class="eyebrow">${icon('layers')} Collection by ${esc(collection.by)}</div>
          <h1>${esc(collection.title)}</h1>
          <div class="who">Revision ${revision.revision} <span class="dot"></span>
            ${type ? type + ' <span class="dot"></span>' : ''}
            ${modCount(revision.required.length + revision.optional.length)}</div>
        </div>
      </div>
      ${profile || revisions.length > 1 ? `<div class="actions full">
        ${profile ? `${bookmark(ctx, collection)}
          <button type="button" class="smallbtn ${following ? 'following' : 'soft'}" data-follow="${esc(key)}"
            aria-pressed="${following}" aria-label="${following ? 'Unfollow' : 'Follow'} ${esc(collection.title)}">
            ${icon(following ? 'check' : 'plus')} ${following ? 'Following' : 'Follow'}</button>` : ''}
        ${revisions.length > 1 ? `<select class="selector right" id="collection-revision" aria-label="View revision">
          ${revisions.map(item => `<option value="${item.revision}"${item === revision ? ' selected' : ''}>
            Revision ${item.revision}${item === latest ? ' · Latest' : ''}</option>`).join('')}</select>` : ''}
      </div>` : ''}
      <p class="intro collection-notes">${esc(collection.description)}</p>
      ${latest !== revision ? `<div class="callout full">You’re viewing revision ${revision.revision}.
        <a href="#${esc(key)}/${latest.revision}">See revision ${latest.revision}</a></div>` : ''}
      ${contents(page)}
      ${history(page)}
    </div>
    <aside class="stack full collection-side">
      ${profile ? reviewPanel(page) : ''}
      ${toolsPanel(page)}
      ${renderSignals(ctx, 'collection', collection, true)}
    </aside>
  </div>`;
}

export function renderCollections(ctx) {
  if (ctx.route === 'collections') {
    drafts.delete(ctx.root);
    return gallery(ctx);
  }
  const page = readPage(ctx);
  return page.error ?? detail(page);
}

export function bindCollections(ctx) {
  if (ctx.route === 'collections') return;
  const page = readPage(ctx);
  if (page.error) return;
  bindPaintingThumbnails(ctx);
  const { draft, revision, collection, groups, profile } = page;
  const { root, notify } = ctx;
  const get = id => root.querySelector('#' + id);
  function redraw(control) {
    const open = get('collection-history')?.open;
    const top = control.getBoundingClientRect().top;
    ctx.render();
    if (open && get('collection-history')) get('collection-history').open = true;
    const next = get(control.id);
    if (next) {
      next.focus({ preventScroll: true });
      window.scrollBy(0, next.getBoundingClientRect().top - top);
    }
  }

  get('collection-revision')?.addEventListener('change', event => {
    ctx.go(`collection/${collection.id}/${event.target.value}`);
  });
  root.querySelectorAll('[data-extra]').forEach(control => control.addEventListener('change', () => {
    const changed = control.dataset.extra;
    const group = [...groups.values()].find(ids => ids.includes(changed));
    const replaced = draft.choices.filter(id => control.checked && group?.includes(id) && id !== changed);
    draft.choices = revision.optional.map(ref => ref.project).filter(id =>
      id === changed ? control.checked : draft.choices.includes(id) && !replaced.includes(id));
    redraw(control);
    if (replaced.length) notify(`Selected ${title(page, changed)} in place of ${replaced.map(id => title(page, id)).join(', ')}.`);
  }));
  get('collection-download')?.addEventListener('click', async event => {
    if (draft.downloading) return;
    const selection = { revision: revision.revision, choices: [...draft.choices] };
    try {
      if (hasCommunity(ctx.state)) {
        draft.downloading = true;
        event.currentTarget.disabled = true;
        event.currentTarget.setAttribute('aria-busy', 'true');
        await downloadListing(ctx, 'collection/' + collection.id, selection);
        return;
      }
      const data = validateCollectionExport({
        kind: 'outpost-collection', schema: 1, collection, ...selection
      }, ctx.state.catalog);
      if (new TextEncoder().encode(JSON.stringify(data, null, 2) + '\n').length > 2 * 1024 * 1024) {
        throw new Error('This file exceeds 2 MiB. Edit a copy to start a new history.');
      }
      ctx.save(`${collection.id}.r${revision.revision}.json`, data);
    } catch (error) {
      notify(error.message);
    } finally {
      // Signals or option changes may have redrawn this page during the download.
      if (draft.downloading) {
        draft.downloading = false;
        const button = drafts.get(root) === draft && get('collection-download');
        if (button) {
          button.disabled = false;
          button.removeAttribute('aria-busy');
        }
      }
    }
  });

  if (!profile) return;
  get('collection-destination').addEventListener('change', event => {
    draft.destination = event.target.value;
    draft.keep = true;
    redraw(event.target);
  });
  get('collection-name')?.addEventListener('input', event => {
    draft.name = event.target.value;
  });
  get('collection-keep')?.addEventListener('change', event => {
    draft.keep = event.target.checked;
    redraw(event.target);
  });
  get('collection-plan').addEventListener('submit', async event => {
    event.preventDefault();
    const removing = draft.destination === 'remove';
    if (removing && !page.pin) return;
    if (!removing && !(revision.required.length || draft.choices.length)) return;
    if (draft.destination === 'new') draft.name = get('collection-name').value;
    try {
      await ctx.review(validateProfile(profileDraft(page)));
    } catch (error) {
      notify(error.message);
    }
  });
}
