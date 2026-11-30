const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

if (process.env.NODECAL_SKIP_DOM_TESTS === '1') {
  test('task card DOM tests need development dependencies', { skip: true }, () => {});
} else {
  const { JSDOM } = require('jsdom');
  let dom;
  let server;
  let buildTaskCard;

  test.before(async () => {
    dom = new JSDOM('', { url: 'http://localhost/' });
    globalThis.window = dom.window;
    globalThis.document = dom.window.document;
    const { createServer } = await import('vite');
    server = await createServer({
      configFile: false,
      root: path.join(__dirname, '..'),
      server: { middlewareMode: true },
      appType: 'custom',
    });
    ({ buildTaskCard } = await server.ssrLoadModule('/client/components/taskCard.js'));
  });

  test.after(async () => {
    await server?.close();
    dom?.window.close();
    delete globalThis.window;
    delete globalThis.document;
  });

  const task = {
    id: 't1',
    title: 'Write report',
    status: 'NEEDS-ACTION',
    priority: 1,
    due: '2030-01-02',
    categories: ['work'],
  };

  test('an unstarred card keeps its star in the overflow menu', () => {
    const opened = [];
    const card = buildTaskCard(task, {
      onComplete: () => {},
      onStar: () => assert.fail('star is not on the card'),
      onClick: null,
      onMore: (t) => opened.push(t.id),
    });
    assert.equal(card.querySelector('[aria-label="Mark important"]'), null);
    assert.equal(card.querySelector('[aria-label="Remove important"]'), null);
    /** @type {HTMLButtonElement} */ (card.querySelector('[aria-label^="More actions"]')).click();
    assert.deepEqual(opened, ['t1']);
    // Priority, due date and category share the one metadata line.
    const meta = card.querySelector('.task-meta');
    assert.ok(meta.querySelector('.task-meta-priority'));
    assert.ok(meta.querySelector('.task-meta-cat'));
    assert.equal(meta.querySelectorAll('.task-meta-cat').length, 1);
  });

  test('a starred card shows its star, which clears it in one tap', () => {
    const starred = [];
    const card = buildTaskCard(
      { ...task, important: true },
      {
        onComplete: null,
        onStar: (t) => starred.push(t.id),
        onClick: null,
        onMore: null,
      },
    );
    /** @type {HTMLButtonElement} */ (
      card.querySelector('[aria-label="Remove important"]')
    ).click();
    assert.deepEqual(starred, ['t1']);
  });
}
