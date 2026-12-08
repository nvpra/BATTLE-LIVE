const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { TikTokLiveConnection, WebcastEvent } = require('tiktok-live-connector');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });
app.use(express.static(__dirname));
app.get('/health', (_req, res) => res.json({ ok: true, app: 'PRAS BATTLE LIVE' }));

let liveConnection = null;
let currentUser = null;
let connecting = false;

io.on('connection', socket => {
  socket.emit('live-status', { connected: !!liveConnection, message: liveConnection ? 'TikTok LIVE tersambung.' : 'Server aktif; belum tersambung ke TikTok LIVE.' });
  socket.on('connect-live', async ({ username } = {}) => {
    if (!username || typeof username !== 'string' || !/^[a-zA-Z0-9._]{2,24}$/.test(username)) {
      socket.emit('live-status', { connected: false, message: 'Username TikTok tidak valid.' });
      return;
    }
    if (connecting) {
      socket.emit('live-status', { connected: false, message: 'Sedang mencoba koneksi. Tunggu sebentar.' });
      return;
    }
    connecting = true;
    try {
      if (liveConnection) {
        try { await liveConnection.disconnect(); } catch (_) {}
        liveConnection = null;
      }
      currentUser = username;
      const connection = new TikTokLiveConnection(username);
      liveConnection = connection;
      connection.on(WebcastEvent.GIFT, data => {
        // Ignore intermediate streak updates; score only the final gift event.
        if (data.giftType === 1 && !data.repeatEnd) return;
        io.emit('gift', {
          uniqueId: data.uniqueId,
          giftName: data.giftName,
          diamondCount: Number(data.diamondCount || 0),
          repeatCount: Number(data.repeatCount || 1)
        });
      });
      connection.on(WebcastEvent.LIKE, data => io.emit('like', {
        uniqueId: data.uniqueId,
        likeCount: Number(data.likeCount || 1),
        totalLikeCount: Number(data.totalLikeCount || 0)
      }));
      connection.on(WebcastEvent.CHAT, data => io.emit('chat', {
        uniqueId: data.uniqueId, comment: data.comment
      }));
      connection.on('disconnected', () => {
        io.emit('live-status', { connected: false, message: 'Koneksi LIVE terputus.' });
        liveConnection = null;
      });
      await connection.connect();
      io.emit('live-status', { connected: true, message: 'Terhubung ke TikTok LIVE @' + username });
    } catch (error) {
      liveConnection = null;
      io.emit('live-status', { connected: false, message: 'Gagal terhubung: ' + (error.message || 'periksa username dan status LIVE') });
    } finally {
      connecting = false;
    }
  });
});

const port = process.env.PORT || 3000;
server.listen(port, () => console.log('PRAS BATTLE LIVE listening on ' + port));
