const express = require('express');
const { prisma } = require('../db/prisma');
const { authRequired } = require('../middleware/auth');
const { messageCreateSchema } = require('../utils/validators');

const router = express.Router();

// Create message (manual, text-based)
router.post('/', authRequired, async (req, res) => {
  const parse = messageCreateSchema.safeParse(req.body);
  if (!parse.success) return res.status(400).json({ error: parse.error.flatten() });
  try {
    // Verify conversation ownership
    const conv = await prisma.conversation.findFirst({ where: { id: parse.data.conversationId, userId: req.user.id } });
    if (!conv) return res.status(404).json({ error: 'Conversation not found' });

    const msg = await prisma.message.create({ data: parse.data });
    res.json({ message: msg });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to create message' });
  }
});

// List messages for a conversation
router.get('/', authRequired, async (req, res) => {
  const { conversationId } = req.query;
  if (!conversationId) return res.status(400).json({ error: 'conversationId is required' });
  try {
    const conv = await prisma.conversation.findFirst({ where: { id: conversationId, userId: req.user.id } });
    if (!conv) return res.status(404).json({ error: 'Conversation not found' });
    const items = await prisma.message.findMany({ where: { conversationId }, orderBy: { timestamp: 'asc' } });
    res.json({ items });
  } catch (e) {
    res.status(500).json({ error: 'Failed to list messages' });
  }
});

module.exports = router;
