// Root .env dosyasından ortam değişkenlerini yükle
require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const express = require('express');
const http = require('http');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const { Server } = require('socket.io');
const fs = require('fs');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
});

// Middlewares
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(morgan('dev'));

// Health
app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'backend', time: new Date().toISOString() });
});

// API routes placeholder
app.get('/api/v1', (_req, res) => {
  res.json({ message: 'Francophone AI API v1' });
});

// Ensure storage directories exist
const storageBase = path.join(__dirname, '..', 'storage');
const storageAudio = path.join(storageBase, 'audio');
const storageUploads = path.join(storageBase, 'uploads');
for (const dir of [storageBase, storageAudio, storageUploads]) {
  try { fs.mkdirSync(dir, { recursive: true }); } catch (_) {}
}

// Static serving for media with permissive CORP for cross-origin playback (frontend on different port)
app.use('/media', (req, res, next) => {
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,HEAD,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Range, Content-Type');
  next();
}, express.static(storageBase));

// Routes
const authRoutes = require('./routes/auth');
const usersRoutes = require('./routes/users');
const conversationsRoutes = require('./routes/conversations');
const messagesRoutes = require('./routes/messages');
const flashcardsRoutes = require('./routes/flashcards');
const progressRoutes = require('./routes/progress');
const uploadsRoutes = require('./routes/uploads');
const exercisesRoutes = require('./routes/exercises');
const writingRoutes = require('./routes/writing');
const achievementsRoutes = require('./routes/achievements');
const srsRoutes = require('./routes/srs');
const scenariosRoutes = require('./routes/scenarios');
const liveConversationRoutes = require('./routes/liveConversation');
const analyticsRoutes = require('./routes/analytics');
const realtimeRoutes = require('./routes/realtime');

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', usersRoutes);
app.use('/api/v1/conversations', conversationsRoutes);
app.use('/api/v1/messages', messagesRoutes);
app.use('/api/v1/flashcards', flashcardsRoutes);
app.use('/api/v1/progress', progressRoutes);
app.use('/api/v1/uploads', uploadsRoutes);
app.use('/api/v1/exercises', exercisesRoutes);
app.use('/api/v1/writing', writingRoutes);
app.use('/api/v1/achievements', achievementsRoutes);
app.use('/api/v1/srs', srsRoutes);
app.use('/api/v1/scenarios', scenariosRoutes);
app.use('/api/v1/live-conversation', liveConversationRoutes);
app.use('/api/v1/analytics', analyticsRoutes);
app.use('/api/v1/realtime', realtimeRoutes);

// Global error handler
app.use((err, _req, res, _next) => {
  console.error('[error]', err);
  const status = err.status || 500;
  res.status(status).json({ error: err.message || 'Internal Server Error' });
});

// Socket handling
require('./socket')(io);
/*
 * -----------------------------------------------------------------------------
 * 14 ŞUBAT TRAVMAM
 * * Üniversitede hoşlandığım kıza sürpriz yapıp, onun adına web sitesi açmıştım.
 * "SeniSeviyorum.com" gibi bir şeydi (domaini hatırlamak istemiyorum).
 * Siteyi tam ona link atacağım an, hosting firmasının veri merkezi
 * su baskını yüzünden yandı. Evet, bildiğin yandı. O meşhur yangın.
 * * Kız linke tıkladı, 502 Bad Gateway gördü.
 * "İlişkimiz başlamadan çöktü, bu bir işaret" benzeri bir şey dedi ve beni engelledi.
 * * O günden beri server.listen() fonksiyonunu her yazdığımda
 * arka planda Müslüm Gürses çalıyor.
 * * Neyse, bu sunucu sağlam. Başlat bakalım.
 * -----------------------------------------------------------------------------
 */
const PORT = process.env.PORT || 7777; /* aman başımıza bir iş gelmesin */
server.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT}`);
});
