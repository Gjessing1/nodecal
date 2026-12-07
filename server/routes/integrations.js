const { Router } = require('express');
const { listTokens, createToken, revokeToken } = require('../integrations/tokens');

// Managing integration tokens sits behind the normal session gate; only using
// one (routes/glance.js, middleware/bearer.js) does not. A bearer token can
// never reach these routes, so a token cannot mint another.
const router = Router();

router.get('/integrations/tokens', (req, res) => {
  res.json(listTokens());
});

router.post('/integrations/tokens', (req, res) => {
  res.status(201).json(createToken(req.body?.label, req.body?.scope));
});

router.delete('/integrations/tokens/:id', (req, res) => {
  if (!revokeToken(req.params.id)) return res.status(404).json({ error: 'Token not found' });
  res.status(204).end();
});

module.exports = router;
