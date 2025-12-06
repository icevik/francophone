const express = require('express');
const router = express.Router();
const axios = require('axios');
const { authenticateToken } = require('../middleware/auth');
const { buildAmelieSystemInstruction } = require('../services/geminiLive');

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const OPENAI_REALTIME_MODEL = process.env.OPENAI_REALTIME_MODEL || 'gpt-4o-realtime-preview-2024-12-17';

router.post('/client-secret', authenticateToken, async (req, res) => {
  try {
    if (!OPENAI_API_KEY) {
      return res.status(500).json({ error: 'OPENAI_API_KEY not configured' });
    }

    const { level = 'B1', scenario = null, customTopic = '', expiresSeconds = 600, voice = 'alloy' } = req.body || {};

    const instructions = buildAmelieSystemInstruction(level, scenario, customTopic);

    const payload = {
      model: OPENAI_REALTIME_MODEL,
      voice: voice || 'alloy'
    };

    const response = await axios.post('https://api.openai.com/v1/realtime/sessions', payload, {
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        'Content-Type': 'application/json'
      }
    });

    // Return the ephemeral token and session configuration
    res.json({ 
      client_secret: response.data.client_secret?.value || response.data.client_secret,
      session_id: response.data.id,
      expires_at: response.data.expires_at,
      instructions
    });
  } catch (err) {
    console.error('[realtime] client-secret error:', err?.response?.data || err.message);
    res.status(500).json({ error: 'Realtime client secret could not be created' });
  }
});

module.exports = router;
