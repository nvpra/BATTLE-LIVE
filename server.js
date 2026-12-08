import express from 'express';
import http from 'node:http';
import { Server } from 'socket.io';
import { TikTokLiveConnection, WebcastEvent, ControlEvent } from 'tiktok-live-connector';

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: true }, transports: ['websocket', 'polling'] });
io.engine.on('connection_error', error => {
  log('Socket.IO connection error:', error.code || '', error.message || '', error.context || '');
});
app.use(express.static(process.cwd()));
app.get('/health', (_req, res) => res.json({ ok: true, app: 'PRAS BATTLE LIVE' }));

let liveConnection = null;
let connecting = false;
let battleState = { blue: 0, red: 0, seconds: 180, blueName: 'TIM BIRU · INDONESIA', redName: 'TIM MERAH · MALAYSIA' };

function log(...args) {
  console.log(new Date().toISOString(), ...args);
}

io.on('connection', socket => {
  log('Dashboard terhubung:', socket.id);
  socket.emit('battle-state', battleState);
  socket.on('battle-state', state => {
    if (!state || typeof state !== 'object') return;
    battleState = {
      blue: Math.max(0, Number(state.blue) || 0),
      red: Math.max(0, Number(state.red) || 0),
      seconds: Math.max(0, Number(state.seconds) || 0),
      blueName: String(state.blueName || 'TIM BIRU · INDONESIA').slice(0, 40),
      redName: String(state.redName || 'TIM MERAH · MALAYSIA').slice(0, 40)
    };
    socket.broadcast.emit('battle-state', battleState);
  });
  socket.emit('live-status', {
    connected: !!liveConnection,
    message: liveConnection ? 'TikTok LIVE tersambung.' : 'Server aktif; belum tersambung ke TikTok LIVE.'
  });

  socket.on('connect-live', async ({ username } = {}) => {
    log('Permintaan koneksi LIVE diterima. Username:', username || '(kosong)');
    if (!username || typeof username !== 'string' || !/^[a-zA-Z0-9._]{2,24}$/.test(username)) {
      log('Koneksi dibatalkan: format username tidak valid.');
      socket.emit('live-status', { connected: false, message: 'Username TikTok tidak valid.' });
      return;
    }
    if (connecting) {
      log('Koneksi ditolak: proses koneksi sebelumnya masih berjalan.');
      socket.emit('live-status', { connected: false, message: 'Sedang mencoba koneksi. Tunggu sebentar.' });
      return;
    }
    connecting = true;
    try {
      if (liveConnection) {
        log('Memutus koneksi TikTok sebelumnya.');
        try { await liveConnection.disconnect(); } catch (error) {
          log('Peringatan saat memutus koneksi lama:', error?.message || error);
        }
        liveConnection = null;
      }

      log('Membuat koneksi TikTok untuk @' + username);
      const connection = new TikTokLiveConnection(username, {
        processInitialData: false
      });
      liveConnection = connection;

      connection.on(ControlEvent.ERROR, (payload = {}) => {
        log('TikTok ControlEvent.ERROR:', payload.info || '', payload.exception?.stack || payload.exception || '');
        io.emit('live-status', {
          connected: false,
          message: 'TikTok melaporkan error: ' + (payload.info || payload.exception?.message || 'lihat log Termux')
        });
      });
      connection.on(WebcastEvent.GIFT, event => {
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
        log('TikTok mengirim status DISCONNECTED.');
        if (liveConnection === connection) liveConnection = null;
        io.emit('live-status', { connected: false, message: 'Koneksi LIVE terputus.' });
      });

      log('Memulai connection.connect() untuk @' + username);
      await connection.connect();
      log('Berhasil terhubung ke TikTok LIVE @' + username);
      io.emit('live-status', { connected: true, message: 'Terhubung ke TikTok LIVE @' + username });
    } catch (error) {
      liveConnection = null;
      log('GAGAL koneksi TikTok:', error?.stack || error?.message || error);
      io.emit('live-status', {
        connected: false,
        message: 'Gagal terhubung: ' + (error?.message || 'periksa username dan pastikan akun sedang LIVE')
      });
    } finally {
      connecting = false;
      log('Proses percobaan koneksi selesai.');
    }
  });

  socket.on('disconnect', reason => log('Dashboard terputus:', socket.id, reason));
});

const port = process.env.PORT || 3000;
server.listen(port, () => log('PRAS BATTLE LIVE listening on ' + port));
