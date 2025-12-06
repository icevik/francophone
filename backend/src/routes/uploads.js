const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const router = express.Router();

const storageDir = path.join(__dirname, '..', 'storage', 'uploads');
try { fs.mkdirSync(storageDir, { recursive: true }); } catch (_) {}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, storageDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '.bin');
    const base = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    cb(null, base + ext);
  },
});

const upload = multer({ storage, limits: { fileSize: 25 * 1024 * 1024 } });

router.post('/audio', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const url = `/media/uploads/${req.file.filename}`;
  res.json({ filename: req.file.filename, url, size: req.file.size, mimeType: req.file.mimetype });
});

module.exports = router;
