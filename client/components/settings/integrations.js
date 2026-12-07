import { field, groupLabel, help, select, textInput } from './fields.js';
import {
  LIST_FIELDS_CLASSES,
  LIST_ROW_CLASSES,
  STATUS_ROW_CLASSES,
  inlineButton,
  removeButton,
} from './listRows.js';

const SCOPE_OPTIONS = [
  { value: 'agenda', label: 'Agenda (read-only)' },
  { value: 'calendar', label: 'Calendar and tasks (read and write)' },
];

/** @param {string} scope */
function scopeLabel(scope) {
  return scope === 'calendar' ? 'calendar and tasks, read and write' : 'agenda, read-only';
}

/**
 * Integrations: bearer tokens for clients that cannot follow the SSO login.
 * An agenda token lets the Glance widget read `/api/glance/agenda`; a calendar
 * token lets a Termate assistant session read and change events and tasks.
 * Tokens are created and revoked here right away; they are not part of the
 * settings draft that Save writes.
 * @param {HTMLElement} pane
 */
export function renderIntegrationsSection(pane) {
  pane.appendChild(
    help(
      'Tokens let apps outside the browser reach Nodecal. An agenda token only reads the ' +
        'upcoming agenda (Glance). A calendar token can also create, edit and delete events ' +
        'and tasks (Termate assistant sessions). A token is shown once, when it is created.',
    ),
  );

  const created = document.createElement('div');
  const list = document.createElement('div');
  list.className = 'modal-field';

  let label = 'Glance';
  const labelInput = textInput(label, { placeholder: 'Label (e.g. Glance phone)' }, (v) => {
    label = v;
  });
  let scope = 'agenda';
  const scopeSelect = select(scope, SCOPE_OPTIONS, (v) => {
    scope = v;
  });
  const create = inlineButton('Create token', 'primary', async (el) => {
    el.disabled = true;
    try {
      const res = await fetch('/api/integrations/tokens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label, scope }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      showCreated(created, await res.json());
      await loadTokens(list);
    } catch (err) {
      created.replaceChildren(help(`Could not create a token: ${err.message}`));
    } finally {
      el.disabled = false;
    }
  });

  const createRow = document.createElement('div');
  createRow.className = STATUS_ROW_CLASSES;
  createRow.append(labelInput, scopeSelect, create);
  pane.appendChild(field('New token', createRow));
  pane.appendChild(created);

  pane.appendChild(groupLabel('Active tokens'));
  pane.appendChild(list);
  loadTokens(list);
}

/**
 * The new token with a copy button. It is never retrievable again.
 * @param {HTMLElement} host
 * @param {{ token: string, label: string }} result
 */
function showCreated(host, result) {
  const value = document.createElement('input');
  value.type = 'text';
  value.readOnly = true;
  value.value = result.token;
  value.addEventListener('focus', () => value.select());

  const copy = inlineButton('Copy', 'ghost', async (el) => {
    try {
      await navigator.clipboard.writeText(result.token);
      el.textContent = 'Copied';
    } catch {
      value.select();
    }
  });

  const row = document.createElement('div');
  row.className = STATUS_ROW_CLASSES;
  row.append(value, copy);
  const note = help(`Copy the token for “${result.label}” now; it will not be shown again.`);
  note.dataset.tone = 'ok';
  host.replaceChildren(field('', row), note);
}

/** @param {HTMLElement} list */
async function loadTokens(list) {
  list.replaceChildren(help('Loading…'));
  let tokens;
  try {
    const res = await fetch('/api/integrations/tokens');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    tokens = await res.json();
  } catch (err) {
    list.replaceChildren(help(`Could not load tokens: ${err.message}`));
    return;
  }
  if (!tokens.length) {
    list.replaceChildren(help('No tokens yet.'));
    return;
  }
  list.replaceChildren();
  for (const token of tokens) list.appendChild(tokenRow(list, token));
}

/**
 * @param {HTMLElement} list
 * @param {{ id: string, label: string, scope: string, createdAt: string, lastUsedAt: string|null }} token
 */
function tokenRow(list, token) {
  const row = document.createElement('div');
  row.className = LIST_ROW_CLASSES;

  const text = document.createElement('div');
  text.className = LIST_FIELDS_CLASSES;
  const name = document.createElement('strong');
  name.textContent = token.label;
  const used = token.lastUsedAt ? `last used ${formatWhen(token.lastUsedAt)}` : 'never used';
  text.append(
    name,
    help(`${scopeLabel(token.scope)} · created ${formatWhen(token.createdAt)} · ${used}`),
  );

  const revoke = removeButton('Revoke', async (el) => {
    if (!confirm(`Revoke “${token.label}”? Apps using it stop updating.`)) return;
    el.disabled = true;
    await fetch(`/api/integrations/tokens/${encodeURIComponent(token.id)}`, { method: 'DELETE' });
    await loadTokens(list);
  });

  row.append(text, revoke);
  return row;
}

/** @param {string} iso */
function formatWhen(iso) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}
