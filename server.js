import express from 'express';
import http from 'node:http';
import { Server } from 'socket.io';
import { TikTokLiveConnection, WebcastEvent, ControlEvent } from 'tiktok-live-connector';

const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.use(express.static(process.cwd()));
app.get('/health', (_req, res) => res.json({ ok: true, app: 'PRAS BATTLE LIVE' }));

let liveConnection = null;
let connecting = false;
io.on('connection', socket => {
  socket.emit('live-status', {
    connected: !!liveConnection,
    message: liveConnection ? 'TikTok LIVE tersambung.' : 'Server aktif; belum tersambung ke TikTok LIVE.'
  });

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
        try { await liveConnection.disconnect(); } catch {}
        liveConnection = null;
      }

      const connection = new TikTokLiveConnection(username, {
        // Skip TikTok's optional historical batch; it can be missing in some sign responses.
        processInitialData: false
      });
      liveConnection = connection;

      connection.on(ControlEvent.ERROR, ({ info, exception } = {}) => {
        console.error('TikTok connector:', info, exception);
      });
      connection.on(WebcastEvent.GIFT, event => {
        // Gift streaks emit cumulative updates. Count only the final update.
        if (!event.gift) return;
        if (event.gift.type === 1 && event.repeatEnd !== 1) return;
        io.emit('gift', {
          uniqueId: event.user?.uniqueId || event.user?.displayId || 'viewer',
          giftName: event.gift.name || event.extendedGiftInfo?.name || 'Gift',
          diamondCount: Number(event.gift.diamondCount ?? event.extendedGiftInfo?.diamondCount ?? 0),
          repeatCount: Number(event.repeatCount || 1)
        });
      });
      connection.on(WebcastEvent.LIKE, event => io.emit('like', {
        uniqueId: event.user?.uniqueId || event.user?.displayId || 'viewer',
        likeCount: Number(event.likeCount || 1),
        totalLikeCount: Number(event.totalLikeCount || 0)
      }));
      connection.on(WebcastEvent.CHAT, event => io.emit('chat', {
        uniqueId: event.user?.uniqueId || event.user?.displayId || 'viewer',
        comment: event.content || event.comment || ''
      }));
      connection.on(ControlEvent.DISCONNECTED, () => {
        if (liveConnection === connection) liveConnection = null;
        io.emit('live-status', { connected: false, message: 'Koneksi LIVE terputus.' });
      });

      await connection.connect();
      io.emit('live-status', { connected: true, message: 'Terhubung ke TikTok LIVE @' + username });
    } catch (error) {
      liveConnection = null;
      io.emit('live-status', {
        connected: false,
        message: 'Gagal terhubung: ' + (error?.message || 'periksa username dan pastikan akun sedang LIVE')
      });
    } finally {
      connecting = false;
    }
  });
});

const port = process.env.PORT || 3000;
server.listen(port, () => console.log('PRAS BATTLE LIVE listening on ' + port));
