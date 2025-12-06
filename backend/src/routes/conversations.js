const express = require('express');
const { prisma } = require('../db/prisma');
const { authRequired } = require('../middleware/auth');
const { conversationCreateSchema } = require('../utils/validators');

const router = express.Router();

// Create conversation
router.post('/', authRequired, async (req, res) => {
  const parse = conversationCreateSchema.safeParse(req.body);
  if (!parse.success) return res.status(400).json({ error: parse.error.flatten() });
  try {
    const conv = await prisma.conversation.create({
      data: {
        userId: req.user.id,
        title: parse.data.title,
        scenario: parse.data.scenario || null,
      },
    });
    res.json({ conversation: conv });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to create conversation' });
  }
});

// List conversations for current user
router.get('/', authRequired, async (req, res) => {
  try {
    const items = await prisma.conversation.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' },
      select: { id: true, title: true, scenario: true, createdAt: true },
    });
    res.json({ items });
  } catch (e) {
    res.status(500).json({ error: 'Failed to list conversations' });
  }
});

// Get one conversation with latest messages
router.get('/:id', authRequired, async (req, res) => {
  try {
    const conv = await prisma.conversation.findFirst({
      where: { id: req.params.id, userId: req.user.id },
      include: { messages: { orderBy: { timestamp: 'asc' }, take: 200 } },
    });
    if (!conv) return res.status(404).json({ error: 'Not found' });
    res.json({ conversation: conv });
  } catch (e) {
    res.status(500).json({ error: 'Failed to get conversation' });
  }
});

// Delete conversation and cascade messages
router.delete('/:id', authRequired, async (req, res) => {
  try {
    const conv = await prisma.conversation.findFirst({ where: { id: req.params.id, userId: req.user.id } });
    if (!conv) return res.status(404).json({ error: 'Not found' });
    await prisma.message.deleteMany({ where: { conversationId: conv.id } });
    await prisma.conversation.delete({ where: { id: conv.id } });
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: 'Failed to delete conversation' });
  }
});

module.exports = router;
