const express = require('express');
const router = express.Router();
const service = require('../services/memoryPoisonService');

// GET /api/memory/:agentId — list memories
router.get('/:agentId', (req, res, next) => {
  try {
    const memories = service.getMemories(req.params.agentId, req.query);
    res.json({ success: true, data: memories, total: memories.length });
  } catch (err) { next(err); }
});

// POST /api/memory — write memory (scans before persisting)
router.post('/', (req, res, next) => {
  try {
    const { agent_id, memory_type, content, source, session_id } = req.body;
    if (!agent_id || !memory_type || !content) {
      return res.status(400).json({ error: 'agent_id, memory_type, and content are required' });
    }
    const result = service.writeMemory(agent_id, memory_type, content, source, session_id);
    res.status(201).json({ success: true, data: result });
  } catch (err) { next(err); }
});

// POST /api/memory/:id/quarantine — quarantine memory
router.post('/:id/quarantine', (req, res, next) => {
  try {
    const result = service.quarantineMemory(req.params.id, req.body.reason);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// GET /api/memory/:agentId/stats — memory stats
router.get('/:agentId/stats', (req, res, next) => {
  try {
    const stats = service.getMemoryStats(req.params.agentId);
    res.json({ success: true, data: stats });
  } catch (err) { next(err); }
});

// DELETE /api/memory/:id — delete memory
router.delete('/:id', (req, res, next) => {
  try {
    const result = service.deleteMemory(req.params.id);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

module.exports = router;
