const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

if (process.env.NODECAL_SKIP_DOM_TESTS === '1') {
  test('board drop slot DOM tests need development dependencies', { skip: true }, () => {});
} else {
  const { JSDOM } = require('jsdom');
  let dom;
  let server;
  let openGap;

  test.before(async () => {
    dom = new JSDOM('', { url: 'http://localhost/' });
    globalThis.document = dom.window.document;
    const { createServer } = await import('vite');
    server = await createServer({
      configFile: false,
      root: path.join(__dirname, '..'),
      server: { middlewareMode: true },
      appType: 'custom',
    });
    ({ openGap } = await server.ssrLoadModule('/client/components/boardDropSlot.js'));
  });

  test.after(async () => {
    await server?.close();
    dom?.window.close();
  });

  /** @param {boolean} withFootAdd */
  function buildCell(withFootAdd) {
    const cell = globalThis.document.createElement('div');
    for (const id of ['a', 'b']) {
      const card = globalThis.document.createElement('div');
      card.className = 'task-card';
      card.dataset.id = id;
      cell.appendChild(card);
    }
    if (withFootAdd) {
      const add = globalThis.document.createElement('button');
      add.className = 'task-board-add';
      cell.appendChild(add);
    }
    return cell;
  }

  /** @param {HTMLElement} cell */
  function order(cell) {
    return [...cell.children].map(
      (el) => /** @type {HTMLElement} */ (el).dataset.id || el.className,
    );
  }

  test('a drop after the last card opens the gap above the column add button', () => {
    const cell = buildCell(true);
    const gap = globalThis.document.createElement('div');
    gap.className = 'gap';
    openGap(cell, 'x', 2, gap);
    assert.deepEqual(order(cell), ['a', 'b', 'gap', 'task-board-add']);
  });

  test('without an add button the gap still goes at the end of the cell', () => {
    const cell = buildCell(false);
    const gap = globalThis.document.createElement('div');
    gap.className = 'gap';
    openGap(cell, 'x', 2, gap);
    assert.deepEqual(order(cell), ['a', 'b', 'gap']);
  });
}
