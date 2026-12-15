import { WebSocketServer } from 'ws';
import { WebcastPushConnection } from 'tiktok-live-connector';

const PORT = Number(process.env.BRIDGE_PORT || 8080);
const TIKTOK_USERNAME = (process.argv[2] || process.env.TIKTOK_USERNAME || '').replace(/^@/, '').trim();

const wss = new WebSocketServer({ port: PORT });

function broadcast(payload) {
  const raw = JSON.stringify(payload);
  for (const client of wss.clients) {
    if (client.readyState === 1) {
      client.send(raw);
    }
  }
}

wss.on('connection', (ws) => {
  console.log(`[Bridge] Game client terhubung (total: ${wss.clients.size})`);
  ws.send(
    JSON.stringify({
      type: 'join',
      uniqueId: TIKTOK_USERNAME || 'sistem_bridge',
    }),
  );
  ws.on('close', () => {
    console.log(`[Bridge] Game client terputus (sisa: ${wss.clients.size})`);
  });
});

console.log(`[Bridge] WebSocket server aktif di ws://localhost:${PORT}`);

if (!TIKTOK_USERNAME) {
  console.log('[Bridge] TIKTOK_USERNAME belum diisi. Menunggu mode test stdin atau isi argumen username:');
  console.log('         Contoh: TIKTOK_USERNAME=akun_kamu npm start');
} else {
  const tiktok = new WebcastPushConnection(TIKTOK_USERNAME, {
    enableExtendedGiftInfo: true,
  });

  tiktok
    .connect()
    .then((state) => {
      console.log(`[TikTok] Terhubung ke room @${TIKTOK_USERNAME} (roomId: ${state.roomId})`);
    })
    .catch((err) => {
      console.error('[TikTok] Gagal terhubung ke LIVE:', err?.message || err);
    });

  tiktok.on('chat', (data) => {
    broadcast({
      type: 'comment',
      uniqueId: data.uniqueId,
      comment: data.comment,
      profilePictureUrl: data.profilePictureUrl,
    });
  });

  tiktok.on('gift', (data) => {
    // Kirim gift saat streak selesai (atau non-streakable) agar tidak duplikat berlebihan
    if (data.giftType === 1 && !data.repeatEnd) return;
    const repeatCount = Number(data.repeatCount || 1);
    const diamondCount = Number(data.diamondCount || 1);
    broadcast({
      type: 'gift',
      uniqueId: data.uniqueId,
      giftName: data.giftName || `Gift #${data.giftId}`,
      diamondCount,
      repeatCount,
      coins: diamondCount * repeatCount,
      profilePictureUrl: data.profilePictureUrl,
    });
  });

  tiktok.on('like', (data) => {
    broadcast({
      type: 'like',
      uniqueId: data.uniqueId,
      likeCount: Number(data.likeCount || 1),
      totalLikeCount: Number(data.totalLikeCount || 0),
      profilePictureUrl: data.profilePictureUrl,
    });
  });

  tiktok.on('follow', (data) => {
    broadcast({
      type: 'follow',
      uniqueId: data.uniqueId,
      profilePictureUrl: data.profilePictureUrl,
    });
  });

  tiktok.on('share', (data) => {
    broadcast({
      type: 'share',
      uniqueId: data.uniqueId,
      profilePictureUrl: data.profilePictureUrl,
    });
  });

  tiktok.on('member', (data) => {
    broadcast({
      type: 'join',
      uniqueId: data.uniqueId,
      profilePictureUrl: data.profilePictureUrl,
    });
  });

  tiktok.on('disconnected', () => {
    console.warn('[TikTok] Koneksi room TikTok LIVE terputus.');
  });

  tiktok.on('error', (err) => {
    console.error('[TikTok] Error stream:', err?.message || err);
  });
}
