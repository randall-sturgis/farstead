import { CONFIG } from '../config.js';
import { ITEMS, TOOLS, WATERSKIN_DRINKS } from '../game/items.js';
import { carried, clockText } from '../game/state.js';
import { zoneName } from '../world/terrain.js';
import { PANELS } from './panels.js';

// Everything drawn over the 3D view: the safety banner, need bars, pack, message log, and panels.
// Plain HTML; the look is in style.css.

const el = (tag, className, parent, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  if (parent) parent.appendChild(node);
  return node;
};

export function createUI(g) {
  const root = document.getElementById('ui');

  const top = el('div', 'top', root);
  const banner = el('div', 'banner', top);
  const threatBar = el('div', 'threat', top);
  const threatFill = el('div', 'threat-fill', threatBar);
  const clock = el('div', 'clock', top);

  const bars = el('div', 'bars', root);
  const makeBar = (label, className) => {
    const row = el('div', 'bar-row', bars);
    el('span', 'bar-label', row, label);
    const track = el('div', 'bar-track', row);
    return el('div', `bar-fill ${className}`, track);
  };
  const fills = {
    health: makeBar('Health', 'health'),
    hunger: makeBar('Food', 'hunger'),
    thirst: makeBar('Water', 'thirst'),
    rest: makeBar('Rest', 'rest'),
  };

  const logBox = el('div', 'log', root);
  const pack = el('div', 'pack', root);
  const progress = el('div', 'progress', root);
  const progressLabel = el('span', '', progress);
  const progressFill = el('div', 'progress-fill', el('div', 'progress-track', progress));
  const tooltip = el('div', 'tooltip', root);
  const hurt = el('div', 'hurt', root);
  const veil = el('div', 'veil', root);
  const veilText = el('div', 'veil-text', veil);
  const panel = el('div', 'panel', root);

  let open = null; // { name, data, anchor, shown }
  let packShown = '';

  // --- Pack bar: rebuilt only when its contents change ---

  const drawPack = () => {
    const s = g.state;
    const signature = JSON.stringify([s.inv, s.tools, s.water, s.coin]);
    if (signature === packShown) return;
    packShown = signature;
    pack.replaceChildren();
    el('div', 'slot coin', pack, `${s.coin} coin`);
    for (const id of Object.keys(TOOLS)) {
      if (!s.tools[id]) continue;
      if (id === 'waterskin') {
        const skin = el('button', 'slot tool usable', pack, `Waterskin ${s.water}/${WATERSKIN_DRINKS}`);
        skin.title = 'Click to drink';
        skin.onclick = () => g.actions.drinkFromSkin();
      } else el('div', 'slot tool', pack, TOOLS[id].name);
    }
    for (const [id, count] of Object.entries(s.inv)) {
      const edible = !!ITEMS[id].eat;
      const slot = el(edible ? 'button' : 'div', `slot${edible ? ' usable' : ''}`, pack, `${ITEMS[id].name} ×${count}`);
      if (edible) {
        slot.title = 'Click to eat';
        slot.onclick = () => g.actions.eat(id);
      }
    }
    el('div', 'slot load', pack, `Pack ${carried(s)}/${CONFIG.player.carryLimit}`);
    const build = el('button', 'slot action', pack, 'Campfire (B)');
    build.onclick = () => g.actions.beginPlacing();
    const help = el('button', 'slot action', pack, 'Help (H)');
    help.onclick = () => ui.openPanel('intro');
  };

  // --- Panels ---

  const describe = () => PANELS[open.name](g, g.actions, open.data);
  const drawPanel = () => {
    if (!open) return;
    const spec = describe();
    const shown = JSON.stringify(spec, (key, value) => (typeof value === 'function' ? undefined : value));
    if (shown === open.shown) return;
    open.shown = shown;
    panel.replaceChildren();
    const head = el('div', 'panel-head', panel);
    el('h2', '', head, spec.title);
    el('button', 'close', head, '×').onclick = () => ui.closePanel();
    if (spec.text) el('p', 'panel-text', panel, spec.text);
    for (const section of spec.sections) {
      if (section.heading) el('h3', '', panel, section.heading);
      for (const row of section.rows) {
        const line = el('div', 'row', panel);
        const words = el('div', 'row-words', line);
        if (row.label) el('div', 'row-label', words, row.label);
        if (row.note) el('div', 'row-note', words, row.note);
        for (const button of row.buttons || []) {
          const b = el('button', 'row-button', line, button.label);
          b.disabled = !button.enabled;
          b.onclick = () => {
            button.run();
            drawPanel();
            drawPack();
          };
        }
      }
    }
  };

  const ui = {
    get panelOpen() { return !!open; },

    openPanel(name, data) {
      open = { name, data, anchor: data && data.x !== undefined ? { x: data.x, z: data.z } : null, shown: '' };
      panel.classList.add('open');
      drawPanel();
    },
    closePanel() {
      open = null;
      panel.classList.remove('open');
    },

    log(text, tone = '') {
      const line = el('div', `log-line ${tone}`, logBox, text);
      while (logBox.children.length > 6) logBox.firstChild.remove();
      setTimeout(() => line.classList.add('old'), 9000);
      setTimeout(() => line.remove(), 30000);
    },

    setTooltip(text, x, y) {
      tooltip.textContent = text || '';
      tooltip.style.display = text ? 'block' : 'none';
      tooltip.style.left = `${x + 16}px`;
      tooltip.style.top = `${y + 16}px`;
    },

    flashHurt() {
      hurt.classList.remove('flash');
      void hurt.offsetWidth; // restart the animation
      hurt.classList.add('flash');
    },

    showDeath(cause) {
      veil.className = 'veil dead';
      veilText.textContent = cause;
    },
    hideDeath() {
      veil.className = 'veil';
    },

    /** Called every frame with what the HUD needs to know. */
    update({ zone, danger, threat, job, sleeping, placing }) {
      const s = g.state;
      if (zone) {
        banner.textContent = zone.kind === 'town' ? 'Safe · Town' : zone.kind === 'camp' ? 'Safe · Your camp' : 'Safe · Firelight';
        banner.className = 'banner safe';
      } else {
        const mood = threat < CONFIG.wolves.minThreat ? 'quiet' : threat < 0.45 ? 'wolves about' : threat < 0.75 ? 'dangerous' : 'deadly';
        banner.textContent = `${zoneName(danger)} · ${mood}`;
        banner.className = `banner ${threat < CONFIG.wolves.minThreat ? 'calm' : threat < 0.45 ? 'uneasy' : 'danger'}`;
      }
      threatFill.style.width = `${Math.round((zone ? 0 : threat) * 100)}%`;
      clock.textContent = clockText(s.time);
      for (const need of Object.keys(fills)) {
        fills[need].style.width = `${Math.max(0, s[need])}%`;
        fills[need].classList.toggle('low', s[need] < CONFIG.needs.lowThreshold);
      }
      drawPack();
      drawPanel();

      progress.style.display = job ? 'flex' : 'none';
      if (job) {
        progressLabel.textContent = job.label;
        progressFill.style.width = `${Math.min(100, (job.elapsed / job.duration) * 100)}%`;
      }
      if (!g.run.dead) {
        veil.className = sleeping ? 'veil asleep' : 'veil';
        if (sleeping) veilText.textContent = 'Sleeping… click to wake';
      }
      document.body.classList.toggle('placing', !!placing);

      // Walking away from a thing closes its panel.
      if (open && open.anchor && Math.hypot(s.pos.x - open.anchor.x, s.pos.z - open.anchor.z) > 7) ui.closePanel();
    },
  };
  return ui;
}
