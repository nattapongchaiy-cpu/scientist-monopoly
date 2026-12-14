// ============================================================
// Vercel Serverless Function: /api/room
// จัดการห้องเล่นออนไลน์ 6 หลัก (สร้างห้อง, เข้าร่วม, ซิงก์สถานะเกม)
// รองรับทั้ง In-Memory และ Upstash/Vercel KV REST API อัตโนมัติ
// ============================================================

const memoryRooms = globalThis.__sciRooms || (globalThis.__sciRooms = new Map());
const ROOM_TTL_MS = 3 * 60 * 60 * 1000; // 3 ชั่วโมง

function getKvConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url, token } : null;
}

async function loadRoom(code) {
  const key = `sci_room:${code}`;
  const kv = getKvConfig();
  if (kv) {
    try {
      const r = await fetch(`${kv.url}/get/${encodeURIComponent(key)}`, {
        headers: { Authorization: `Bearer ${kv.token}` },
      });
      const data = await r.json();
      if (data && data.result) return JSON.parse(data.result);
    } catch (_) {}
  }
  const entry = memoryRooms.get(code);
  if (!entry) return null;
  if (Date.now() - entry.updatedAt > ROOM_TTL_MS) {
    memoryRooms.delete(code);
    return null;
  }
  return entry;
}

async function saveRoom(code, room) {
  room.updatedAt = Date.now();
  memoryRooms.set(code, room);
  if (memoryRooms.size > 200) {
    const now = Date.now();
    for (const [k, v] of memoryRooms.entries()) {
      if (now - v.updatedAt > ROOM_TTL_MS) memoryRooms.delete(k);
    }
  }
  const kv = getKvConfig();
  if (kv) {
    try {
      const key = `sci_room:${code}`;
      await fetch(`${kv.url}/set/${encodeURIComponent(key)}?EX=10800`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${kv.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(JSON.stringify(room)),
      });
    } catch (_) {}
  }
}

function genCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'GET') {
    const code = String(req.query.code || '').trim().toUpperCase();
    if (!code) return res.status(400).json({ ok: false, error: 'กรุณาระบุรหัสห้อง' });
    const room = await loadRoom(code);
    if (!room) return res.status(404).json({ ok: false, error: 'ไม่พบห้องนี้ (หรือห้องหมดเวลาแล้ว)' });
    return res.status(200).json({ ok: true, room });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const action = body.action;

  if (action === 'create') {
    let code = genCode();
    while (await loadRoom(code)) code = genCode();

    const hostName = String(body.name || 'คุณครู (หัวหน้าห้อง)').trim().slice(0, 22) || 'หัวหน้าห้อง';
    const charId = String(body.charId || 'scientist');
    const room = {
      code,
      status: 'lobby',
      version: 1,
      roundLimit: Number(body.roundLimit ?? 15),
      quizDiscountEnabled: body.quizDiscountEnabled !== false,
      hostId: 'p1',
      players: [
        { id: 'p1', name: hostName, charId, isHost: true },
      ],
      gameState: null,
      updatedAt: Date.now(),
    };
    await saveRoom(code, room);
    return res.status(200).json({ ok: true, room, playerId: 'p1' });
  }

  const code = String(body.code || '').trim().toUpperCase();
  if (!code) return res.status(400).json({ ok: false, error: 'กรุณากรอกรหัสห้อง 6 หลัก' });

  const room = await loadRoom(code);
  if (!room) return res.status(404).json({ ok: false, error: 'ไม่พบห้องรหัสนี้ กรุณาตรวจสอบอีกครั้ง' });

  if (action === 'join') {
    if (room.status !== 'lobby') {
      return res.status(400).json({ ok: false, error: 'ห้องนี้เริ่มเกมไปแล้วครับ' });
    }
    if (room.players.length >= 4) {
      return res.status(400).json({ ok: false, error: 'ห้องนี้มีผู้เล่นครบ 4 คนแล้วครับ' });
    }
    const name = String(body.name || `นักเรียน ${room.players.length + 1}`).trim().slice(0, 22);
    const charId = String(body.charId || 'astronaut');
    const playerId = `p${room.players.length + 1}`;
    room.players.push({ id: playerId, name, charId, isHost: false });
    room.version++;
    await saveRoom(code, room);
    return res.status(200).json({ ok: true, room, playerId });
  }

  if (action === 'start') {
    if (room.players.length < 2) {
      return res.status(400).json({ ok: false, error: 'ต้องมีผู้เล่นอย่างน้อย 2 คนถึงจะเริ่มเกมได้' });
    }
    room.status = 'playing';
    room.gameState = body.gameState;
    room.version++;
    await saveRoom(code, room);
    return res.status(200).json({ ok: true, room });
  }

  if (action === 'sync') {
    if (!body.gameState) {
      return res.status(400).json({ ok: false, error: 'ไม่มีข้อมูลสถานะเกม' });
    }
    room.gameState = body.gameState;
    if (body.status) room.status = body.status;
    room.version++;
    await saveRoom(code, room);
    return res.status(200).json({ ok: true, room });
  }

  return res.status(400).json({ ok: false, error: 'Unknown action' });
};
