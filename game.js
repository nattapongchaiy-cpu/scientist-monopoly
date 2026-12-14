// ============================================================
// เกาะนักวิทยาศาสตร์ (SCIENTIST ISLAND) — Game Engine
// ============================================================

(() => {
  // ---------- ค่าคงที่ของตำแหน่ง 24 ช่องบนกริด 7x7 (row, col เริ่มจาก 1) ----------
  const TILE_GRID_POS = [];
  for (let i = 0; i < 24; i++) {
    if (i <= 6) {
      // ล่าง: ขวา -> ซ้าย (0 อยู่ 7,7 ... 6 อยู่ 7,1)
      TILE_GRID_POS.push({ row: 7, col: 7 - i });
    } else if (i <= 12) {
      // ซ้าย: ล่าง -> บน (7 อยู่ 6,1 ... 12 อยู่ 1,1)
      TILE_GRID_POS.push({ row: 7 - (i - 6), col: 1 });
    } else if (i <= 18) {
      // บน: ซ้าย -> ขวา (13 อยู่ 1,2 ... 18 อยู่ 1,7)
      TILE_GRID_POS.push({ row: 1, col: 1 + (i - 12) });
    } else {
      // ขวา: บน -> ล่าง (19 อยู่ 2,7 ... 23 อยู่ 6,7)
      TILE_GRID_POS.push({ row: 1 + (i - 18), col: 7 });
    }
  }

  // มุมหมุนลูกเต๋า 3 มิติสำหรับหน้า 1..6
  const DIE_FACE_ROTATIONS = {
    1: { x: 0,   y: 0 },
    2: { x: 0,   y: -90 },
    3: { x: -90, y: 0 },
    4: { x: 90,  y: 0 },
    5: { x: 0,   y: 90 },
    6: { x: 0,   y: 180 },
  };

  // ---------- สถานะเกม ----------
  const state = {
    started: false,
    speed: 1, // 1 หรือ 2
    roundLimit: 15,
    quizDiscountEnabled: true,
    round: 1,
    currentPlayerIndex: 0,
    busy: false,
    players: [],
    ownership: {}, // tileId -> { ownerId, level: 1..3 }
    diceSpinCount: 0,
    camera: { rx: 52, rz: -32, scale: 0.96, isTopDown: false },
    setupPlayers: [
      { name: 'กลุ่ม 1 (ฟิสิกส์)', charId: 'scientist', isBot: false },
      { name: 'กลุ่ม 2 (เคมี)',    charId: 'astronaut', isBot: false },
      { name: 'กลุ่ม 3 (ชีวะ)',    charId: 'owl',       isBot: false },
      { name: 'กลุ่ม 4 (ดาราศาสตร์)', charId: 'robot',  isBot: false },
    ],
    playerCount: 4,
    online: {
      enabled: false,
      code: null,
      playerId: null,
      isHost: false,
      version: 0,
      pollTimer: null,
    },
  };

  // ---------- DOM References ----------
  const $ = (id) => document.getElementById(id);
  const lobbyScreen = $('lobbyScreen');
  const gameScreen = $('gameScreen');
  const playerSetupList = $('playerSetupList');
  const playerCountSeg = $('playerCountSeg');
  const roundLimitSelect = $('roundLimitSelect');
  const quizDiscountToggle = $('quizDiscountToggle');
  const boardGrid = $('boardGrid');
  const board3d = $('board3d');
  const boardViewport = $('boardViewport');
  const tokensLayer = $('tokensLayer');
  const playerCardsContainer = $('playerCardsContainer');
  const activityLog = $('activityLog');
  const roundCounter = $('roundCounter');
  const turnAvatar = $('turnAvatar');
  const turnPlayerName = $('turnPlayerName');
  const btnRollDice = $('btnRollDice');
  const rollBtnText = $('rollBtnText');
  const diceResultPill = $('diceResultPill');
  const die1 = $('die1');
  const die2 = $('die2');
  const dieWrap1 = $('dieWrap1');
  const dieWrap2 = $('dieWrap2');
  const modalOverlay = $('modalOverlay');
  const modalCard = $('modalCard');
  const helpOverlay = $('helpOverlay');
  const toastContainer = $('toastContainer');

  const sleep = (ms) => new Promise((res) => setTimeout(res, ms / state.speed));

  // ---------- Toast & Log ----------
  function showToast(msg) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    toastContainer.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  function addLog(html) {
    const item = document.createElement('div');
    item.className = 'log-entry';
    item.innerHTML = html;
    activityLog.prepend(item);
    while (activityLog.children.length > 35) {
      activityLog.lastElementChild.remove();
    }
  }

  // ---------- ตั้งค่าหน้าล็อบบี้ ----------
  function renderPlayerSetup() {
    playerSetupList.innerHTML = '';
    for (let i = 0; i < state.playerCount; i++) {
      const sp = state.setupPlayers[i];
      const row = document.createElement('div');
      row.className = 'player-setup-row';

      const select = document.createElement('select');
      select.className = 'char-select';
      CHARACTERS.forEach((ch) => {
        const opt = document.createElement('option');
        opt.value = ch.id;
        opt.textContent = `${ch.emoji} ${ch.name}`;
        if (ch.id === sp.charId) opt.selected = true;
        select.appendChild(opt);
      });
      select.addEventListener('change', (e) => {
        sp.charId = e.target.value;
      });

      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'name-input';
      input.value = sp.name;
      input.placeholder = `ชื่อกลุ่มที่ ${i + 1}`;
      input.maxLength = 22;
      input.addEventListener('input', (e) => {
        sp.name = e.target.value;
      });

      const botBtn = document.createElement('button');
      botBtn.type = 'button';
      botBtn.className = `bot-toggle-btn ${sp.isBot ? 'is-bot' : 'is-human'}`;
      botBtn.textContent = sp.isBot ? '🤖 บอท' : '👩‍🎓 นักเรียน';
      botBtn.addEventListener('click', () => {
        sp.isBot = !sp.isBot;
        renderPlayerSetup();
      });

      row.append(select, input, botBtn);
      playerSetupList.appendChild(row);
    }

    playerCountSeg.querySelectorAll('button').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.count) === state.playerCount);
    });
  }

  function applyPreset(preset) {
    document.querySelectorAll('.preset-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.preset === preset);
    });
    if (preset === 'class4') {
      state.playerCount = 4;
      state.setupPlayers = [
        { name: 'กลุ่ม 1 (ฟิสิกส์)', charId: 'scientist', isBot: false },
        { name: 'กลุ่ม 2 (เคมี)',    charId: 'astronaut', isBot: false },
        { name: 'กลุ่ม 3 (ชีวะ)',    charId: 'owl',       isBot: false },
        { name: 'กลุ่ม 4 (ดาราศาสตร์)', charId: 'robot',  isBot: false },
      ];
    } else if (preset === 'class2') {
      state.playerCount = 2;
      state.setupPlayers[0] = { name: 'ทีมนักประดิษฐ์', charId: 'scientist', isBot: false };
      state.setupPlayers[1] = { name: 'ทีมนักสำรวจ',    charId: 'astronaut', isBot: false };
    } else if (preset === 'vsbots') {
      state.playerCount = 4;
      state.setupPlayers = [
        { name: 'นักเรียนเก่งวิทย์', charId: 'scientist', isBot: false },
        { name: 'บอทนิวตัน',        charId: 'robot',     isBot: true },
        { name: 'บอทมารี กูรี',     charId: 'owl',       isBot: true },
        { name: 'บอทไอน์สไตน์',     charId: 'cat',       isBot: true },
      ];
    }
    renderPlayerSetup();
  }

  // ---------- สร้างกระดาน 3 มิติ 24 ช่อง ----------
  function buildBoard() {
    boardGrid.querySelectorAll('.tile').forEach((el) => el.remove());

    BOARD_TILES.forEach((tile) => {
      const pos = TILE_GRID_POS[tile.id];
      const el = document.createElement('div');
      el.className = 'tile';
      el.dataset.tileId = tile.id;
      el.style.gridRow = pos.row;
      el.style.gridColumn = pos.col;

      if (tile.type === 'start') el.classList.add('tile-corner', 'tile-start');
      else if (tile.type === 'lab_rest' || tile.type === 'festival') el.classList.add('tile-corner');
      else if (tile.type === 'accident') el.classList.add('tile-corner', 'tile-accident');
      else if (tile.type === 'quiz') el.classList.add('tile-quiz');
      else if (tile.type === 'experiment') el.classList.add('tile-experiment');

      let html = '';
      if (tile.type === 'scientist') {
        const zone = ZONES[tile.zone];
        html += `<div class="tile-zone-bar" style="background:${zone.color}"></div>`;
      }
      html += `<div class="tile-emoji">${tile.emoji}</div>`;
      html += `<div class="tile-name">${tile.shortName}</div>`;
      if (tile.type === 'scientist') {
        html += `<div class="tile-price">🪙${tile.price}</div>`;
      }

      el.innerHTML = html;
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        openTileInspector(tile);
      });
      boardGrid.appendChild(el);
    });
  }

  function updateBoardOwnershipUI() {
    BOARD_TILES.forEach((tile) => {
      const el = boardGrid.querySelector(`.tile[data-tile-id="${tile.id}"]`);
      if (!el) return;
      el.querySelector('.tile-owner-badge')?.remove();
      el.querySelector('.tile-building')?.remove();

      const own = state.ownership[tile.id];
      if (own) {
        const owner = state.players.find((p) => p.id === own.ownerId);
        if (owner) {
          const badge = document.createElement('div');
          badge.className = 'tile-owner-badge';
          badge.style.background = owner.char.color;
          badge.textContent = owner.char.emoji;
          el.appendChild(badge);

          const lvlInfo = BUILDING_LEVELS[own.level];
          const bld = document.createElement('div');
          bld.className = `tile-building level-${own.level}`;
          bld.style.background = own.level === 3 ? '#eab308' : owner.char.color;
          bld.textContent = own.level === 3 ? '🏛️★' : `${lvlInfo.emoji}L${own.level}`;
          el.appendChild(bld);
        }
      }
    });
  }

  // ---------- ตัวเดิน 3 มิติ ----------
  function renderTokens() {
    tokensLayer.innerHTML = '';
    state.players.forEach((p) => {
      if (p.bankrupt) return;
      const tok = document.createElement('div');
      tok.className = 'player-token';
      tok.id = `token-${p.id}`;
      tok.innerHTML = `<div class="token-body" style="background:${p.char.color}">${p.char.emoji}</div>`;
      tokensLayer.appendChild(tok);
    });
    updateTokenPositions();
  }

  function updateTokenPositions() {
    const groups = {};
    state.players.forEach((p) => {
      if (p.bankrupt) return;
      if (!groups[p.pos]) groups[p.pos] = [];
      groups[p.pos].push(p);
    });

    const offsets = [
      { dx: -12, dy: -10 },
      { dx: 12,  dy: -10 },
      { dx: -12, dy: 12 },
      { dx: 12,  dy: 12 },
    ];

    Object.entries(groups).forEach(([tileId, list]) => {
      const pos = TILE_GRID_POS[Number(tileId)];
      const baseX = ((pos.col - 0.5) / 7) * 100;
      const baseY = ((pos.row - 0.5) / 7) * 100;

      list.forEach((p, idx) => {
        const tok = $(`token-${p.id}`);
        if (!tok) return;
        const off = list.length === 1 ? { dx: 0, dy: 0 } : offsets[idx % offsets.length];
        tok.style.left = `calc(${baseX}% + ${off.dx}px)`;
        tok.style.top = `calc(${baseY}% + ${off.dy}px)`;
        tok.classList.toggle('active-token', state.players[state.currentPlayerIndex]?.id === p.id);
      });
    });
  }

  // ---------- การ์ดผู้เล่นด้านซ้าย ----------
  function getPlayerWealth(player) {
    let asset = 0;
    Object.entries(state.ownership).forEach(([tileId, own]) => {
      if (own.ownerId === player.id) {
        const tile = BOARD_TILES[Number(tileId)];
        asset += tile.price + Math.round(tile.price * 0.5 * (own.level - 1));
      }
    });
    return player.money + asset;
  }

  function getPlayerLabsCount(player) {
    return Object.values(state.ownership).filter((o) => o.ownerId === player.id).length;
  }

  function renderPlayerCards() {
    playerCardsContainer.innerHTML = '';
    state.players.forEach((p, idx) => {
      const card = document.createElement('div');
      card.className = 'player-card';
      if (idx === state.currentPlayerIndex && !p.bankrupt) card.classList.add('active-turn');
      if (p.bankrupt) card.classList.add('bankrupt');

      const labs = getPlayerLabsCount(p);
      card.innerHTML = `
        <div class="pc-top">
          <div class="pc-identity">
            <div class="pc-avatar" style="background:${p.char.bg}; border-color:${p.char.color}">${p.char.emoji}</div>
            <div>
              <div class="pc-name">${p.name}</div>
              <div class="pc-role">${p.isBot ? '🤖 บอทอัจฉริยะ' : '👩‍🎓 นักเรียน'}</div>
            </div>
          </div>
          <div class="pc-money">🪙 ${p.money}</div>
        </div>
        <div class="pc-stats">
          <span>🧪 ห้องแล็บ: ${labs}</span>
          <span>⭐ ตอบถูก: ${p.correctQuiz}</span>
          <span>💎 รวม: ${getPlayerWealth(p)}</span>
        </div>
        ${p.skipTurns > 0 ? `<div class="pc-skip-badge">พักเก็บกวาดห้องแล็บ (${p.skipTurns} ตา)</div>` : ''}
        ${p.bankrupt ? `<div class="pc-skip-badge">หมดทุนวิจัยแล้ว</div>` : ''}
      `;
      playerCardsContainer.appendChild(card);
    });

    roundCounter.textContent = state.roundLimit > 0
      ? `${state.round} / ${state.roundLimit}`
      : `${state.round} / ∞`;

    const cur = state.players[state.currentPlayerIndex];
    if (cur) {
      turnAvatar.textContent = cur.char.emoji;
      turnAvatar.style.background = cur.char.bg;
      turnPlayerName.textContent = cur.name;

      const isMyOnlineTurn = !state.online.enabled || cur.id === state.online.playerId;
      if (cur.isBot) {
        rollBtnText.textContent = 'บอทกำลังคิด...';
      } else if (!isMyOnlineTurn) {
        rollBtnText.textContent = `รอตาของ ${cur.name}...`;
      } else {
        rollBtnText.textContent = 'ทอยลูกเต๋า!';
      }
      btnRollDice.disabled = state.busy || cur.isBot || !isMyOnlineTurn;
    }
  }

  // ---------- เริ่มเกมใหม่ ----------
  function startGame() {
    state.roundLimit = Number(roundLimitSelect.value);
    state.quizDiscountEnabled = quizDiscountToggle.checked;
    state.round = 1;
    state.currentPlayerIndex = 0;
    state.ownership = {};
    state.busy = false;
    state.started = true;

    state.players = [];
    for (let i = 0; i < state.playerCount; i++) {
      const sp = state.setupPlayers[i];
      const char = CHARACTERS.find((c) => c.id === sp.charId) || CHARACTERS[i];
      state.players.push({
        id: `p${i + 1}`,
        name: sp.name.trim() || `กลุ่ม ${i + 1}`,
        char,
        isBot: sp.isBot,
        money: 1000,
        pos: 0,
        skipTurns: 0,
        correctQuiz: 0,
        bankrupt: false,
      });
    }

    lobbyScreen.classList.add('hidden');
    gameScreen.classList.remove('hidden');
    activityLog.innerHTML = '';
    diceResultPill.classList.add('hidden');

    buildBoard();
    renderTokens();
    renderPlayerCards();
    updateBoardOwnershipUI();
    applyCamera();

    addLog(`🚀 <strong>เริ่มการผจญภัยบนเกาะนักวิทยาศาสตร์!</strong> ทุกกลุ่มได้รับทุนเริ่มต้น 🪙1,000 เหรียญ`);
    SoundFX.build();
    checkBotTurn();
  }

  // ---------- ทอยลูกเต๋า 3 มิติ ----------
  async function rollDiceAction() {
    const player = state.players[state.currentPlayerIndex];
    if (!player || state.busy || player.bankrupt) return;

    state.busy = true;
    btnRollDice.disabled = true;

    // กรณีติดพักในห้องแล็บ
    if (player.skipTurns > 0) {
      player.skipTurns--;
      showToast(`${player.char.emoji} ${player.name} พักเก็บกวาดห้องแล็บ 1 ตา`);
      addLog(`🧪 <strong>${player.name}</strong> เก็บกวาดห้องแล็บเรียบร้อย พร้อมลุยตาหน้า!`);
      renderPlayerCards();
      await sleep(900);
      state.busy = false;
      nextTurn();
      return;
    }

    const d1 = Math.floor(Math.random() * 6) + 1;
    const d2 = Math.floor(Math.random() * 6) + 1;
    const total = d1 + d2;
    const isDouble = d1 === d2;

    SoundFX.dice();
    state.diceSpinCount++;
    const spins = state.diceSpinCount * 720;

    const r1 = DIE_FACE_ROTATIONS[d1];
    const r2 = DIE_FACE_ROTATIONS[d2];
    die1.style.transform = `rotateX(${spins + r1.x}deg) rotateY(${spins + r1.y}deg)`;
    die2.style.transform = `rotateX(${spins + 360 + r2.x}deg) rotateY(${spins + r2.y}deg)`;

    dieWrap1.classList.remove('bouncing');
    dieWrap2.classList.remove('bouncing');
    void dieWrap1.offsetWidth;
    dieWrap1.classList.add('bouncing');
    dieWrap2.classList.add('bouncing');

    await sleep(800);

    diceResultPill.textContent = isDouble
      ? `🎉 เบิ้ล ${d1}+${d2} = ${total}! (ได้ทอยอีกตา)`
      : `🎲 ทอยได้ ${d1} + ${d2} = ${total} ช่อง`;
    diceResultPill.classList.remove('hidden');

    addLog(`🎲 <strong>${player.name}</strong> ทอยได้ <strong>${total}</strong> (${d1}+${d2})${isDouble ? ' ✨ เบิ้ล!' : ''}`);

    await movePlayerSteps(player, total);
    await handleTileLanding(player, BOARD_TILES[player.pos]);

    // เช็กเกมจบหรือไม่
    if (checkGameOver()) {
      if (state.online.enabled) await syncOnlineState(`🏆 จบเกมแล้ว!`, true);
      return;
    }

    state.busy = false;
    if (isDouble && !player.bankrupt && player.skipTurns === 0) {
      showToast(`✨ ${player.name} ทอยได้เบิ้ล! ได้ทอยอีกรอบ!`);
      renderPlayerCards();
      if (state.online.enabled) {
        await syncOnlineState(`✨ ${player.name} ทอยได้เบิ้ล! ได้ทอยอีกรอบ`);
      }
      checkBotTurn();
    } else {
      nextTurn();
      if (state.online.enabled) {
        const nextP = state.players[state.currentPlayerIndex];
        await syncOnlineState(`➡️ เปลี่ยนตาเป็นของ ${nextP ? nextP.name : ''}`);
      }
    }
  }

  async function movePlayerSteps(player, steps) {
    const tok = $(`token-${player.id}`);
    for (let s = 0; s < steps; s++) {
      player.pos = (player.pos + 1) % BOARD_TILES.length;
      if (tok) {
        tok.classList.remove('hopping');
        void tok.offsetWidth;
        tok.classList.add('hopping');
      }
      SoundFX.hop();
      updateTokenPositions();

      // ผ่านจุดเริ่มต้น
      if (player.pos === 0) {
        player.money += 200;
        SoundFX.coin();
        showToast(`🏫 ${player.name} ผ่านโรงเรียนวิทย์ รับทุนวิจัย +200!`);
        addLog(`🏫 <strong>${player.name}</strong> ผ่านจุดเริ่มต้น รับทุนวิจัย +🪙200`);
        renderPlayerCards();
      }
      await sleep(260);
    }

    // ไฮไลต์ช่องที่ตก
    boardGrid.querySelectorAll('.tile.highlight-tile').forEach((t) => t.classList.remove('highlight-tile'));
    const landedTileEl = boardGrid.querySelector(`.tile[data-tile-id="${player.pos}"]`);
    if (landedTileEl) landedTileEl.classList.add('highlight-tile');
    await sleep(220);
  }

  // ---------- จัดการเหตุการณ์เมื่อตกแต่ละช่อง ----------
  async function handleTileLanding(player, tile) {
    if (tile.type === 'start') {
      showToast(`🏫 ยินดีต้อนรับสู่โรงเรียนวิทย์!`);
      return;
    }

    if (tile.type === 'lab_rest') {
      showToast(`🧪 ${player.name} แวะเยี่ยมชมห้องแล็บอย่างปลอดภัย`);
      addLog(`🧪 <strong>${player.name}</strong> แวะพักผ่อนที่ห้องแล็บ`);
      await sleep(500);
      return;
    }

    if (tile.type === 'festival') {
      player.money += 150;
      SoundFX.coin();
      addLog(`🏆 <strong>${player.name}</strong> ร่วมงานวันวิทยาศาสตร์ รับโบนัส +🪙150!`);
      renderPlayerCards();
      await showSimpleModal(
        '🏆 งานวันวิทยาศาสตร์!',
        `<strong>${player.name}</strong> ได้รับทุนสนับสนุนโครงงานวิทยาศาสตร์ <strong>+150 เหรียญ</strong>!`,
        '#0ea5e9',
        player.isBot
      );
      return;
    }

    if (tile.type === 'accident') {
      SoundFX.boom();
      player.pos = 6; // ย้ายไปห้องแล็บ
      player.skipTurns = 1;
      updateTokenPositions();
      renderPlayerCards();
      addLog(`💥 <strong>${player.name}</strong> ทำฟองภูเขาไฟล้น! ย้ายไปเก็บกวาดห้องแล็บ 1 ตา`);
      await showSimpleModal(
        '💥 การทดลองฟู่ล้นห้องแล็บ!',
        `โอ๊ะโอ! ฟองภูเขาไฟเบกกิ้งโซดาล้นโต๊ะ! <strong>${player.name}</strong> ต้องย้ายไปเก็บกวาดที่ช่องห้องแล็บ 1 ตา`,
        '#ef4444',
        player.isBot
      );
      return;
    }

    if (tile.type === 'quiz') {
      await handleQuizCard(player);
      return;
    }

    if (tile.type === 'experiment') {
      await handleExperimentCard(player);
      return;
    }

    if (tile.type === 'scientist') {
      await handleScientistTile(player, tile);
    }
  }

  // ---------- ตกช่องนักวิทยาศาสตร์ ----------
  async function handleScientistTile(player, tile) {
    const own = state.ownership[tile.id];

    // 1. ยังไม่มีเจ้าของ -> ซื้อ หรือ ตอบคำถามลด 50%
    if (!own) {
      if (player.isBot) {
        await sleep(550);
        if (player.money >= tile.price) {
          // บอทซื้อเลย (ถ้าเปิดโหมดคำถาม สุ่มว่าตอบถูก 65% ได้ลด 50%)
          let cost = tile.price;
          if (state.quizDiscountEnabled && Math.random() < 0.65) {
            cost = Math.round(tile.price / 2);
            player.correctQuiz++;
            addLog(`🤖 <strong>${player.name}</strong> ตอบคำถามเกี่ยวกับ ${tile.shortName} ถูก! ซื้อในราคาลด 50% (🪙${cost})`);
          } else {
            addLog(`🤖 <strong>${player.name}</strong> สร้างโต๊ะทดลองที่ <strong>${tile.name}</strong> (🪙${cost})`);
          }
          player.money -= cost;
          state.ownership[tile.id] = { ownerId: player.id, level: 1 };
          SoundFX.build();
          updateBoardOwnershipUI();
          renderPlayerCards();
          showToast(`🤖 ${player.name} ซื้อช่อง ${tile.shortName}!`);
        }
        return;
      }

      await openBuyScientistModal(player, tile);
      return;
    }

    // 2. เป็นช่องของตัวเอง -> อัปเกรดได้สูงสุด Lv.3
    if (own.ownerId === player.id) {
      if (own.level >= 3) {
        showToast(`🏛️ ${tile.shortName} เป็นพิพิธภัณฑ์ระดับสูงสุดแล้ว!`);
        return;
      }
      const nextLvl = BUILDING_LEVELS[own.level + 1];
      const upgradeCost = Math.round(tile.price * nextLvl.costMult);

      if (player.isBot) {
        await sleep(450);
        if (player.money >= upgradeCost + 150) {
          player.money -= upgradeCost;
          own.level++;
          SoundFX.build();
          updateBoardOwnershipUI();
          renderPlayerCards();
          addLog(`🤖 <strong>${player.name}</strong> อัปเกรด ${tile.shortName} เป็น ${nextLvl.label} (🪙${upgradeCost})`);
          showToast(`🤖 ${player.name} อัปเกรด ${tile.shortName}!`);
        }
        return;
      }

      await openUpgradeModal(player, tile, own, nextLvl, upgradeCost);
      return;
    }

    // 3. เป็นช่องของเพื่อน -> จ่ายค่าเข้าชมห้องแล็บ
    const owner = state.players.find((p) => p.id === own.ownerId);
    if (!owner || owner.bankrupt) return;

    const rent = tile.rent[own.level] || tile.rent[0];
    const paid = Math.min(player.money, rent);
    player.money -= paid;
    owner.money += paid;
    SoundFX.coin();

    addLog(`💸 <strong>${player.name}</strong> จ่ายค่าเข้าชมห้องแล็บ <strong>${tile.shortName}</strong> ให้ ${owner.name} จำนวน 🪙${paid}`);
    if (player.money <= 0) {
      player.money = 0;
      player.bankrupt = true;
      // คืนช่องที่ถืออยู่ให้ว่าง
      Object.keys(state.ownership).forEach((k) => {
        if (state.ownership[k].ownerId === player.id) delete state.ownership[k];
      });
      updateBoardOwnershipUI();
      addLog(`😢 <strong>${player.name}</strong> หมดทุนวิจัยแล้ว!`);
    }
    renderPlayerCards();

    await showRentModal(player, owner, tile, own.level, paid);
  }

  // ---------- Modal ซื้อช่องนักวิทยาศาสตร์ ----------
  function openBuyScientistModal(player, tile) {
    return new Promise((resolve) => {
      const zone = ZONES[tile.zone];
      const discountPrice = Math.round(tile.price / 2);
      const canBuyFull = player.money >= tile.price;
      const canBuyDiscount = player.money >= discountPrice;

      modalCard.innerHTML = `
        <div class="sci-banner" style="background:linear-gradient(135deg, ${zone.color}, #0f172a)">
          <div class="sci-banner-zone">${zone.name}</div>
          <div class="sci-banner-emoji">${tile.emoji}</div>
          <div class="sci-banner-name">${tile.name}</div>
          <div class="sci-banner-invention">✨ ผลงานเด่น: ${tile.invention}</div>
        </div>
        <div class="fact-box">
          <strong>💡 เกร็ดวิทย์น่ารู้:</strong> ${tile.fact}
        </div>
        <div class="price-grid">
          <div class="price-pill">
            <span>ราคาสร้างโต๊ะทดลอง</span>
            <strong>🪙 ${tile.price} เหรียญ</strong>
          </div>
          <div class="price-pill">
            <span>ค่าเข้าชมเริ่มต้น</span>
            <strong>🪙 ${tile.rent[1]} เหรียญ</strong>
          </div>
        </div>
        <div class="modal-actions">
          <button class="btn-secondary" id="mBtnSkip">ยังไม่ซื้อ</button>
          ${state.quizDiscountEnabled ? `
            <button class="btn-accent" id="mBtnQuizBuy" ${!canBuyDiscount ? 'disabled' : ''}>
              ❓ ตอบคำถามลด 50% (🪙${discountPrice})
            </button>
          ` : ''}
          <button class="btn-primary" id="mBtnBuyFull" ${!canBuyFull ? 'disabled' : ''}>
            🔬 ซื้อเลย (🪙${tile.price})
          </button>
        </div>
      `;

      openModal();

      $('mBtnSkip').onclick = () => { closeModal(); resolve(); };
      $('mBtnBuyFull').onclick = () => {
        player.money -= tile.price;
        state.ownership[tile.id] = { ownerId: player.id, level: 1 };
        SoundFX.build();
        updateBoardOwnershipUI();
        renderPlayerCards();
        addLog(`🔬 <strong>${player.name}</strong> สร้างโต๊ะทดลองของ <strong>${tile.name}</strong> (🪙${tile.price})`);
        closeModal();
        resolve();
      };

      const quizBtn = $('mBtnQuizBuy');
      if (quizBtn) {
        quizBtn.onclick = async () => {
          closeModal();
          await openDiscountQuizModal(player, tile, discountPrice);
          resolve();
        };
      }
    });
  }

  // ---------- Modal ตอบคำถามลด 50% ----------
  function openDiscountQuizModal(player, tile, discountPrice) {
    return new Promise((resolve) => {
      const q = tile.quiz;
      modalCard.innerHTML = `
        <div class="sci-banner" style="background:linear-gradient(135deg, #f59e0b, #ea580c)">
          <div class="sci-banner-zone">คำถามชิงส่วนลด 50%</div>
          <div class="sci-banner-emoji">${tile.emoji}</div>
          <div class="sci-banner-name">${tile.name}</div>
        </div>
        <div class="quiz-question">${q.q}</div>
        <div class="quiz-choices" id="discountChoices"></div>
        <div id="discountFeedback" class="quiz-feedback hidden"></div>
        <div class="modal-actions hidden" id="discountActions">
          <button class="btn-primary" id="btnContinueDiscount">ดำเนินการต่อ ➜</button>
        </div>
      `;
      openModal();

      const choicesEl = $('discountChoices');
      q.choices.forEach((choiceText, idx) => {
        const btn = document.createElement('button');
        btn.className = 'quiz-choice-btn';
        btn.textContent = `${['ก', 'ข', 'ค'][idx]}. ${choiceText}`;
        btn.onclick = () => {
          choicesEl.querySelectorAll('button').forEach((b) => (b.disabled = true));
          const fb = $('discountFeedback');
          fb.classList.remove('hidden');

          if (idx === q.answer) {
            btn.classList.add('correct');
            SoundFX.correct();
            player.correctQuiz++;
            player.money -= discountPrice;
            state.ownership[tile.id] = { ownerId: player.id, level: 1 };
            updateBoardOwnershipUI();
            renderPlayerCards();
            fb.className = 'quiz-feedback ok';
            fb.innerHTML = `🎉 <strong>เก่งมาก! ตอบถูกต้อง!</strong> ได้รับส่วนลด 50% ซื้อช่อง <strong>${tile.name}</strong> ในราคา 🪙${discountPrice} เหรียญ!`;
            addLog(`⭐ <strong>${player.name}</strong> ตอบคำถามถูก ซื้อ ${tile.shortName} เพียง 🪙${discountPrice}!`);
          } else {
            btn.classList.add('wrong');
            choicesEl.children[q.answer].classList.add('correct');
            SoundFX.wrong();
            fb.className = 'quiz-feedback no';
            fb.innerHTML = `💡 <strong>ยังไม่ใช่จ้า!</strong> คำตอบที่ถูกคือ <strong>${q.choices[q.answer]}</strong> — ${tile.fact}`;
            addLog(`💡 <strong>${player.name}</strong> พลาดส่วนลดที่ ${tile.shortName} (ไม่เป็นไร ได้ความรู้เพิ่ม!)`);
          }
          $('discountActions').classList.remove('hidden');
        };
        choicesEl.appendChild(btn);
      });

      $('btnContinueDiscount').onclick = () => { closeModal(); resolve(); };
    });
  }

  // ---------- Modal อัปเกรดห้องแล็บ ----------
  function openUpgradeModal(player, tile, own, nextLvl, cost) {
    return new Promise((resolve) => {
      const zone = ZONES[tile.zone];
      modalCard.innerHTML = `
        <div class="sci-banner" style="background:linear-gradient(135deg, ${zone.color}, #0f766e)">
          <div class="sci-banner-zone">ช่องของ ${player.name}</div>
          <div class="sci-banner-emoji">${nextLvl.emoji}</div>
          <div class="sci-banner-name">อัปเกรด ${tile.name}</div>
          <div class="sci-banner-invention">เลื่อนขั้นเป็น: ${nextLvl.label}</div>
        </div>
        <div class="price-grid">
          <div class="price-pill">
            <span>ค่าอัปเกรด</span>
            <strong>🪙 ${cost} เหรียญ</strong>
          </div>
          <div class="price-pill">
            <span>ค่าเข้าชมใหม่</span>
            <strong>🪙 ${tile.rent[own.level + 1]} เหรียญ</strong>
          </div>
        </div>
        <div class="modal-actions">
          <button class="btn-secondary" id="mBtnNoUpg">ไว้ก่อน</button>
          <button class="btn-primary" id="mBtnDoUpg" ${player.money < cost ? 'disabled' : ''}>
            ⬆️ อัปเกรดเลย (🪙${cost})
          </button>
        </div>
      `;
      openModal();
      $('mBtnNoUpg').onclick = () => { closeModal(); resolve(); };
      $('mBtnDoUpg').onclick = () => {
        player.money -= cost;
        own.level++;
        SoundFX.build();
        updateBoardOwnershipUI();
        renderPlayerCards();
        addLog(`⬆️ <strong>${player.name}</strong> อัปเกรด ${tile.shortName} เป็น <strong>${nextLvl.label}</strong>!`);
        closeModal();
        resolve();
      };
    });
  }

  // ---------- Modal จ่ายค่าเข้าชม ----------
  function showRentModal(player, owner, tile, level, paid) {
    return new Promise((resolve) => {
      const zone = ZONES[tile.zone];
      const lvlName = BUILDING_LEVELS[level].label;
      modalCard.innerHTML = `
        <div class="sci-banner" style="background:linear-gradient(135deg, ${zone.color}, #334155)">
          <div class="sci-banner-zone">เยี่ยมชม ${lvlName} ของ ${owner.name}</div>
          <div class="sci-banner-emoji">${tile.emoji}</div>
          <div class="sci-banner-name">${tile.name}</div>
          <div class="sci-banner-invention">${tile.invention}</div>
        </div>
        <div class="fact-box">
          <strong>💸 ค่าเข้าชมห้องแล็บ:</strong> ${player.name} จ่ายให้ ${owner.name} จำนวน <strong>🪙${paid} เหรียญ</strong><br/>
          <small>💡 ${tile.fact}</small>
        </div>
        <div class="modal-actions">
          <button class="btn-primary" id="mBtnRentOk">ตกลง</button>
        </div>
      `;
      openModal();
      const finish = () => { closeModal(); resolve(); };
      $('mBtnRentOk').onclick = finish;
      if (player.isBot) setTimeout(finish, 1200 / state.speed);
    });
  }

  // ---------- ช่องการ์ดคำถามวิทย์ (❓) ----------
  async function handleQuizCard(player) {
    const card = QUIZ_CARDS[Math.floor(Math.random() * QUIZ_CARDS.length)];
    if (player.isBot) {
      await sleep(500);
      const ok = Math.random() < 0.7;
      if (ok) {
        player.money += 150;
        player.correctQuiz++;
        SoundFX.correct();
        addLog(`🤖 <strong>${player.name}</strong> ตอบการ์ดคำถามวิทย์ถูก! รับโบนัส +🪙150`);
        showToast(`🤖 ${player.name} ตอบคำถามถูก +150!`);
      } else {
        addLog(`🤖 <strong>${player.name}</strong> ตอบการ์ดคำถามวิทย์พลาด`);
      }
      renderPlayerCards();
      return;
    }

    return new Promise((resolve) => {
      modalCard.innerHTML = `
        <div class="sci-banner" style="background:linear-gradient(135deg, #6366f1, #0ea5e9)">
          <div class="sci-banner-zone">การ์ดคำถามวิทยาศาสตร์ · โบนัส +🪙150</div>
          <div class="sci-banner-emoji">❓</div>
          <div class="sci-banner-name">คำถามสำหรับ ${player.name}</div>
        </div>
        <div class="quiz-question">${card.q}</div>
        <div class="quiz-choices" id="qCardChoices"></div>
        <div id="qCardFeedback" class="quiz-feedback hidden"></div>
        <div class="modal-actions hidden" id="qCardActions">
          <button class="btn-primary" id="btnQCardNext">ไปต่อเลย! ➜</button>
        </div>
      `;
      openModal();

      const choicesEl = $('qCardChoices');
      card.choices.forEach((choiceText, idx) => {
        const btn = document.createElement('button');
        btn.className = 'quiz-choice-btn';
        btn.textContent = `${['ก', 'ข', 'ค'][idx]}. ${choiceText}`;
        btn.onclick = () => {
          choicesEl.querySelectorAll('button').forEach((b) => (b.disabled = true));
          const fb = $('qCardFeedback');
          fb.classList.remove('hidden');

          if (idx === card.answer) {
            btn.classList.add('correct');
            SoundFX.correct();
            player.money += 150;
            player.correctQuiz++;
            renderPlayerCards();
            fb.className = 'quiz-feedback ok';
            fb.innerHTML = `🎉 <strong>ถูกต้อง! รับโบนัส +🪙150 เหรียญ!</strong><br/>${card.explain}`;
            addLog(`⭐ <strong>${player.name}</strong> ตอบการ์ดคำถามวิทย์ถูกต้อง! รับ +🪙150`);
          } else {
            btn.classList.add('wrong');
            choicesEl.children[card.answer].classList.add('correct');
            SoundFX.wrong();
            fb.className = 'quiz-feedback no';
            fb.innerHTML = `💡 <strong>เกือบถูกแล้ว!</strong> คำตอบคือ <strong>${card.choices[card.answer]}</strong><br/>${card.explain}`;
            addLog(`💡 <strong>${player.name}</strong> เรียนรู้ความรู้ใหม่จากการ์ดคำถามวิทย์`);
          }
          $('qCardActions').classList.remove('hidden');
        };
        choicesEl.appendChild(btn);
      });

      $('btnQCardNext').onclick = () => { closeModal(); resolve(); };
    });
  }

  // ---------- ช่องการ์ดการทดลอง (🃏) ----------
  async function handleExperimentCard(player) {
    const card = EXPERIMENT_CARDS[Math.floor(Math.random() * EXPERIMENT_CARDS.length)];
    await showSimpleModal(
      `🃏 การ์ดการทดลอง: ${card.title}`,
      card.desc,
      '#f97316',
      player.isBot
    );

    if (card.type === 'money') {
      player.money = Math.max(0, player.money + card.amount);
      if (card.amount >= 0) SoundFX.coin();
      else SoundFX.wrong();
      addLog(`🃏 <strong>${player.name}</strong>: ${card.title} (${card.amount >= 0 ? '+' : ''}🪙${card.amount})`);
      renderPlayerCards();
    } else if (card.type === 'collect_all') {
      let gained = 0;
      state.players.forEach((other) => {
        if (other.id !== player.id && !other.bankrupt) {
          const give = Math.min(other.money, card.amount);
          other.money -= give;
          gained += give;
        }
      });
      player.money += gained;
      SoundFX.coin();
      addLog(`🃏 <strong>${player.name}</strong> ได้รับน้ำใจจากเพื่อน ๆ รวม +🪙${gained}`);
      renderPlayerCards();
    } else if (card.type === 'move') {
      addLog(`🃏 <strong>${player.name}</strong> เดินหน้าเพิ่ม ${card.steps} ช่อง!`);
      await movePlayerSteps(player, card.steps);
      await handleTileLanding(player, BOARD_TILES[player.pos]);
    } else if (card.type === 'goto') {
      player.pos = card.target;
      player.money += card.bonus;
      SoundFX.coin();
      updateTokenPositions();
      renderPlayerCards();
      addLog(`🚀 <strong>${player.name}</strong> บินลัดไปจุดเริ่มต้น รับ +🪙${card.bonus}!`);
    }
  }

  // ---------- คลิกที่ช่องใดก็ได้เพื่อดูข้อมูลนักวิทยาศาสตร์ (สำหรับครูสอน) ----------
  function openTileInspector(tile) {
    if (state.busy) return;
    if (tile.type === 'scientist') {
      const zone = ZONES[tile.zone];
      const own = state.ownership[tile.id];
      const owner = own ? state.players.find((p) => p.id === own.ownerId) : null;
      modalCard.innerHTML = `
        <div class="sci-banner" style="background:linear-gradient(135deg, ${zone.color}, #0f172a)">
          <div class="sci-banner-zone">${zone.name}</div>
          <div class="sci-banner-emoji">${tile.emoji}</div>
          <div class="sci-banner-name">${tile.name}</div>
          <div class="sci-banner-invention">✨ ${tile.invention}</div>
        </div>
        <div class="fact-box">
          <strong>📚 เกร็ดความรู้สำหรับห้องเรียน:</strong> ${tile.fact}
        </div>
        <div class="price-grid">
          <div class="price-pill">
            <span>สถานะปัจจุบัน</span>
            <strong>${owner ? `${owner.char.emoji} ${owner.name} (${BUILDING_LEVELS[own.level].label})` : 'ยังว่าง (🪙' + tile.price + ')'}</strong>
          </div>
          <div class="price-pill">
            <span>ค่าเข้าชม (Lv.1 / Lv.2 / Lv.3)</span>
            <strong>🪙${tile.rent[1]} / ${tile.rent[2]} / ${tile.rent[3]}</strong>
          </div>
        </div>
        <div class="modal-actions">
          <button class="btn-primary" id="btnCloseInspect">ปิดหน้าต่าง</button>
        </div>
      `;
      openModal();
      $('btnCloseInspect').onclick = closeModal;
    } else {
      showSimpleModal(`${tile.emoji} ${tile.name}`, tile.desc, '#0284c7', false);
    }
  }

  function showSimpleModal(title, bodyHtml, accentColor, autoClose) {
    return new Promise((resolve) => {
      modalCard.innerHTML = `
        <div class="sci-banner" style="background:linear-gradient(135deg, ${accentColor}, #0f172a)">
          <div class="sci-banner-name">${title}</div>
        </div>
        <div class="fact-box">${bodyHtml}</div>
        <div class="modal-actions">
          <button class="btn-primary" id="mSimpleOk">ตกลง</button>
        </div>
      `;
      openModal();
      const done = () => { closeModal(); resolve(); };
      $('mSimpleOk').onclick = done;
      if (autoClose) setTimeout(done, 1100 / state.speed);
    });
  }

  function openModal() { modalOverlay.classList.remove('hidden'); }
  function closeModal() { modalOverlay.classList.add('hidden'); }

  // ---------- เปลี่ยนตา & เช็กจบเกม ----------
  function nextTurn() {
    const alive = state.players.filter((p) => !p.bankrupt);
    if (alive.length <= 1) {
      showVictoryModal();
      return;
    }

    let nextIdx = state.currentPlayerIndex;
    do {
      nextIdx = (nextIdx + 1) % state.players.length;
      if (nextIdx === 0) {
        state.round++;
        if (state.roundLimit > 0 && state.round > state.roundLimit) {
          showVictoryModal();
          return;
        }
      }
    } while (state.players[nextIdx].bankrupt);

    state.currentPlayerIndex = nextIdx;
    renderPlayerCards();
    updateTokenPositions();
    checkBotTurn();
  }

  function checkGameOver() {
    const alive = state.players.filter((p) => !p.bankrupt);
    if (alive.length <= 1) {
      showVictoryModal();
      return true;
    }
    return false;
  }

  function checkBotTurn() {
    const cur = state.players[state.currentPlayerIndex];
    if (cur && cur.isBot && !cur.bankrupt && !state.busy) {
      setTimeout(() => {
        if (state.started && !state.busy) rollDiceAction();
      }, 700 / state.speed);
    }
  }

  // ---------- สรุปผลผู้ชนะ ----------
  function showVictoryModal() {
    state.busy = true;
    SoundFX.win();
    const ranked = [...state.players].sort((a, b) => getPlayerWealth(b) - getPlayerWealth(a));
    const winner = ranked[0];

    const medals = ['🥇', '🥈', '🥉', '🎖️'];
    const rowsHtml = ranked.map((p, i) => `
      <div class="ranking-row ${i === 0 ? 'rank-1' : ''}">
        <div>
          <strong>${medals[i] || '⭐'} ${p.char.emoji} ${p.name}</strong>
          <div style="font-size:0.82rem; color:#475569">
            🧪 ห้องแล็บ ${getPlayerLabsCount(p)} แห่ง · ⭐ ตอบถูก ${p.correctQuiz} ข้อ
          </div>
        </div>
        <div style="text-align:right">
          <strong style="font-size:1.15rem; color:#b45309">💎 ${getPlayerWealth(p)}</strong>
          <div style="font-size:0.78rem; color:#64748b">เงินสด 🪙${p.money}</div>
        </div>
      </div>
    `).join('');

    modalCard.innerHTML = `
      <div class="sci-banner" style="background:linear-gradient(135deg, #eab308, #f97316)">
        <div class="sci-banner-zone">สรุปผลสุดยอดเศรษฐีนักวิทยาศาสตร์!</div>
        <div class="sci-banner-emoji">🏆</div>
        <div class="sci-banner-name">${winner.char.emoji} ${winner.name} ชนะเลิศ!</div>
      </div>
      <div class="ranking-list">${rowsHtml}</div>
      <div class="modal-actions">
        <button class="btn-secondary" id="btnBackLobby">กลับหน้าตั้งค่า</button>
        <button class="btn-primary" id="btnPlayAgain">เล่นใหม่อีกรอบ 🔄</button>
      </div>
    `;
    openModal();

    $('btnBackLobby').onclick = () => {
      closeModal();
      state.started = false;
      gameScreen.classList.add('hidden');
      lobbyScreen.classList.remove('hidden');
    };
    $('btnPlayAgain').onclick = () => {
      closeModal();
      startGame();
    };
  }

  // ---------- กล้อง 3 มิติ (ลากหมุนได้ + สลับ 2D/3D) ----------
  function applyCamera() {
    document.documentElement.style.setProperty('--cam-rx', `${state.camera.rx}deg`);
    document.documentElement.style.setProperty('--cam-rz', `${state.camera.rz}deg`);
    document.documentElement.style.setProperty('--cam-scale', state.camera.scale);
    $('cameraLabel').textContent = state.camera.isTopDown ? '2D' : '3D';
  }

  let isDragging = false;
  let lastX = 0;
  let lastY = 0;

  boardViewport.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.turn-dock') || e.target.closest('.tile')) return;
    isDragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    board3d.classList.add('dragging');
  });

  window.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    state.camera.rz = Math.max(-75, Math.min(75, state.camera.rz + dx * 0.35));
    state.camera.rx = Math.max(0, Math.min(68, state.camera.rx - dy * 0.3));
    state.camera.isTopDown = state.camera.rx < 10;
    applyCamera();
  });

  window.addEventListener('pointerup', () => {
    if (isDragging) {
      isDragging = false;
      board3d.classList.remove('dragging');
    }
  });

  // ---------- Event Listeners ปุ่มควบคุมทั้งหมด ----------
  document.querySelectorAll('.preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
  });

  playerCountSeg.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.playerCount = Number(btn.dataset.count);
      renderPlayerSetup();
    });
  });

  $('btnStartGame').addEventListener('click', startGame);
  btnRollDice.addEventListener('click', rollDiceAction);

  $('btnHome').addEventListener('click', () => {
    if (!state.started) return;
    state.started = false;
    state.busy = false;
    closeModal();
    gameScreen.classList.add('hidden');
    lobbyScreen.classList.remove('hidden');
  });

  $('btnMusic').addEventListener('click', (e) => {
    const next = !SoundFX.isMusic();
    SoundFX.setMusic(next);
    e.currentTarget.classList.toggle('active', next);
    e.currentTarget.setAttribute('aria-pressed', String(next));
  });

  $('btnSfx').addEventListener('click', (e) => {
    const next = !SoundFX.isSfx();
    SoundFX.setSfx(next);
    e.currentTarget.classList.toggle('active', next);
    e.currentTarget.setAttribute('aria-pressed', String(next));
  });

  $('btnSpeed').addEventListener('click', () => {
    state.speed = state.speed === 1 ? 2 : 1;
    $('speedLabel').textContent = `×${state.speed}`;
    showToast(`ความเร็วแอนิเมชัน ×${state.speed}`);
  });

  $('btnCameraToggle').addEventListener('click', () => {
    if (state.camera.isTopDown) {
      state.camera = { rx: 52, rz: -32, scale: 0.96, isTopDown: false };
    } else {
      state.camera = { rx: 0, rz: 0, scale: 1.0, isTopDown: true };
    }
    applyCamera();
  });

  $('btnResetCamera').addEventListener('click', () => {
    state.camera = { rx: 52, rz: -32, scale: 0.96, isTopDown: false };
    applyCamera();
  });

  $('btnFullscreen').addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  });

  $('btnHelp').addEventListener('click', () => helpOverlay.classList.remove('hidden'));
  $('btnCloseHelp').addEventListener('click', () => helpOverlay.classList.add('hidden'));
  $('btnGotItHelp').addEventListener('click', () => helpOverlay.classList.add('hidden'));

  $('btnEndEarly').addEventListener('click', () => {
    if (state.started) showVictoryModal();
  });

  // Spacebar ทอยลูกเต๋า (สะดวกมากเวลาครูยืนสอนหน้าห้อง)
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && state.started && modalOverlay.classList.contains('hidden') && helpOverlay.classList.contains('hidden')) {
      const cur = state.players[state.currentPlayerIndex];
      const isMyTurn = !state.online.enabled || (cur && cur.id === state.online.playerId);
      if (cur && !cur.isBot && !state.busy && isMyTurn) {
        e.preventDefault();
        rollDiceAction();
      }
    }
  });

  // ============================================================
  // ระบบห้องออนไลน์ 6 หลัก (ซิงก์ผ่าน /api/room บน Vercel)
  // ============================================================
  const modeTabs = $('modeTabs');
  const localSetupPanel = $('localSetupPanel');
  const onlineSetupPanel = $('onlineSetupPanel');
  const onlineCharSelect = $('onlineCharSelect');
  const onlineNameInput = $('onlineNameInput');
  const joinRoomCodeInput = $('joinRoomCodeInput');
  const onlineErrorMsg = $('onlineErrorMsg');
  const onlineJoinCreateForm = $('onlineJoinCreateForm');
  const onlineWaitingRoom = $('onlineWaitingRoom');

  CHARACTERS.forEach((ch) => {
    const opt = document.createElement('option');
    opt.value = ch.id;
    opt.textContent = `${ch.emoji} ${ch.name}`;
    onlineCharSelect.appendChild(opt);
  });

  function switchLobbyMode(mode) {
    modeTabs.querySelectorAll('.mode-tab').forEach((t) => {
      t.classList.toggle('active', t.dataset.mode === mode);
    });
    localSetupPanel.classList.toggle('hidden', mode !== 'local');
    onlineSetupPanel.classList.toggle('hidden', mode !== 'online');
  }

  modeTabs.querySelectorAll('.mode-tab').forEach((tab) => {
    tab.addEventListener('click', () => switchLobbyMode(tab.dataset.mode));
  });

  function showOnlineError(msg) {
    onlineErrorMsg.textContent = msg;
    onlineErrorMsg.classList.remove('hidden');
  }
  function clearOnlineError() {
    onlineErrorMsg.classList.add('hidden');
  }

  async function apiRoom(method, payload, query = '') {
    const url = `/api/room${query}`;
    const opts = method === 'GET'
      ? { method: 'GET' }
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) };
    const res = await fetch(url, opts);
    const data = await res.json().catch(() => null);
    if (!data || !data.ok) {
      throw new Error(data?.error || 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ห้องออนไลน์ได้ (ใช้ได้เมื่อเปิดผ่าน Vercel)');
    }
    return data;
  }

  function renderWaitingRoom(room) {
    onlineJoinCreateForm.classList.add('hidden');
    onlineWaitingRoom.classList.remove('hidden');
    $('displayRoomCode').textContent = room.code;
    $('onlinePlayerCount').textContent = room.players.length;

    const listEl = $('onlinePlayersList');
    listEl.innerHTML = '';
    room.players.forEach((p) => {
      const ch = CHARACTERS.find((c) => c.id === p.charId) || CHARACTERS[0];
      const item = document.createElement('div');
      item.className = 'online-player-item';
      const isMe = p.id === state.online.playerId;
      item.innerHTML = `
        <span>${ch.emoji} ${p.name} ${isMe ? '(คุณ)' : ''}</span>
        <span style="font-size:0.8rem; color:${p.isHost ? '#0f766e' : '#64748b'}">${p.isHost ? '👑 หัวหน้าห้อง' : 'พร้อมเล่น'}</span>
      `;
      listEl.appendChild(item);
    });

    const btnStartOnline = $('btnStartOnlineGame');
    const guestWaitNote = $('guestWaitNote');
    if (state.online.isHost) {
      btnStartOnline.classList.remove('hidden');
      btnStartOnline.disabled = room.players.length < 2;
      btnStartOnline.textContent = room.players.length < 2
        ? '⏳ รอเพื่อนเข้าอย่างน้อย 2 คน...'
        : `🚀 เริ่มเกมออนไลน์เลย! (${room.players.length} คน)`;
      guestWaitNote.classList.add('hidden');
    } else {
      btnStartOnline.classList.add('hidden');
      guestWaitNote.classList.remove('hidden');
    }
  }

  function startOnlinePolling() {
    stopOnlinePolling();
    state.online.pollTimer = setInterval(async () => {
      if (!state.online.code) return;
      try {
        const { room } = await apiRoom('GET', null, `?code=${state.online.code}`);
        if (room.version <= state.online.version) return;
        state.online.version = room.version;

        if (room.status === 'lobby') {
          renderWaitingRoom(room);
        } else if (room.status === 'playing' && room.gameState) {
          if (!state.started) {
            enterOnlineBoard(room);
          } else if (!state.busy) {
            applyRemoteGameState(room.gameState);
          }
        }
      } catch (_) {}
    }, 1200);
  }

  function stopOnlinePolling() {
    if (state.online.pollTimer) {
      clearInterval(state.online.pollTimer);
      state.online.pollTimer = null;
    }
  }

  function enterOnlineBoard(room) {
    const gs = room.gameState;
    state.started = true;
    state.roundLimit = room.roundLimit;
    state.quizDiscountEnabled = room.quizDiscountEnabled;
    state.round = gs.round;
    state.currentPlayerIndex = gs.currentPlayerIndex;
    state.players = gs.players;
    state.ownership = gs.ownership || {};
    state.busy = false;

    lobbyScreen.classList.add('hidden');
    gameScreen.classList.remove('hidden');
    activityLog.innerHTML = '';
    diceResultPill.classList.add('hidden');

    buildBoard();
    renderTokens();
    renderPlayerCards();
    updateBoardOwnershipUI();
    applyCamera();

    addLog(`🌐 <strong>เข้าสู่ห้องออนไลน์ ${room.code} แล้ว!</strong>`);
    SoundFX.build();
  }

  function applyRemoteGameState(gs) {
    state.round = gs.round;
    state.currentPlayerIndex = gs.currentPlayerIndex;
    state.players = gs.players;
    state.ownership = gs.ownership || {};
    updateTokenPositions();
    updateBoardOwnershipUI();
    renderPlayerCards();
    if (gs.lastEvent) addLog(gs.lastEvent);
    if (gs.gameOver) showVictoryModal();
  }

  async function syncOnlineState(lastEvent, gameOver = false) {
    if (!state.online.enabled || !state.online.code) return;
    try {
      const { room } = await apiRoom('POST', {
        action: 'sync',
        code: state.online.code,
        gameState: {
          round: state.round,
          currentPlayerIndex: state.currentPlayerIndex,
          players: state.players,
          ownership: state.ownership,
          lastEvent,
          gameOver,
        },
      });
      state.online.version = room.version;
    } catch (_) {}
  }

  $('btnCreateOnlineRoom').addEventListener('click', async () => {
    clearOnlineError();
    try {
      const name = onlineNameInput.value.trim() || 'คุณครู (หัวหน้าห้อง)';
      const charId = onlineCharSelect.value;
      const { room, playerId } = await apiRoom('POST', {
        action: 'create',
        name,
        charId,
        roundLimit: Number(roundLimitSelect.value),
        quizDiscountEnabled: quizDiscountToggle.checked,
      });
      state.online = { enabled: true, code: room.code, playerId, isHost: true, version: room.version, pollTimer: null };
      renderWaitingRoom(room);
      startOnlinePolling();
      showToast(`สร้างห้อง ${room.code} สำเร็จ!`);
    } catch (err) {
      showOnlineError(err.message);
    }
  });

  $('btnJoinOnlineRoom').addEventListener('click', async () => {
    clearOnlineError();
    const code = joinRoomCodeInput.value.trim().toUpperCase();
    if (code.length < 4) return showOnlineError('กรุณากรอกรหัสห้อง 6 หลักให้ครบครับ');
    try {
      const name = onlineNameInput.value.trim() || 'นักเรียน';
      const charId = onlineCharSelect.value;
      const { room, playerId } = await apiRoom('POST', { action: 'join', code, name, charId });
      state.online = { enabled: true, code: room.code, playerId, isHost: false, version: room.version, pollTimer: null };
      renderWaitingRoom(room);
      startOnlinePolling();
      showToast(`เข้าร่วมห้อง ${room.code} แล้ว!`);
    } catch (err) {
      showOnlineError(err.message);
    }
  });

  $('btnCopyRoomLink').addEventListener('click', () => {
    if (!state.online.code) return;
    const shareUrl = `${window.location.origin}${window.location.pathname}?room=${state.online.code}`;
    navigator.clipboard?.writeText(shareUrl).then(() => {
      showToast('🔗 คัดลอกลิงก์ชวนนักเรียนแล้ว!');
    }).catch(() => {
      showToast(`รหัสห้อง: ${state.online.code}`);
    });
  });

  $('btnLeaveOnlineRoom').addEventListener('click', () => {
    stopOnlinePolling();
    state.online = { enabled: false, code: null, playerId: null, isHost: false, version: 0, pollTimer: null };
    onlineWaitingRoom.classList.add('hidden');
    onlineJoinCreateForm.classList.remove('hidden');
  });

  $('btnStartOnlineGame').addEventListener('click', async () => {
    try {
      const { room: latest } = await apiRoom('GET', null, `?code=${state.online.code}`);
      const players = latest.players.map((rp) => ({
        id: rp.id,
        name: rp.name,
        char: CHARACTERS.find((c) => c.id === rp.charId) || CHARACTERS[0],
        isBot: false,
        money: 1000,
        pos: 0,
        skipTurns: 0,
        correctQuiz: 0,
        bankrupt: false,
      }));
      const gameState = {
        round: 1,
        currentPlayerIndex: 0,
        players,
        ownership: {},
        lastEvent: '🚀 หัวหน้าห้องเริ่มเกมแล้ว!',
        gameOver: false,
      };
      const { room } = await apiRoom('POST', { action: 'start', code: state.online.code, gameState });
      state.online.version = room.version;
      enterOnlineBoard(room);
    } catch (err) {
      showToast(err.message);
    }
  });

  // ตรวจสอบพารามิเตอร์ ?room=XXXXXX ใน URL เพื่อเข้าหน้าออนไลน์อัตโนมัติ
  const urlRoom = new URLSearchParams(window.location.search).get('room');
  if (urlRoom) {
    switchLobbyMode('online');
    joinRoomCodeInput.value = urlRoom.trim().toUpperCase().slice(0, 6);
  }

  // เริ่มต้นแสดงหน้าล็อบบี้
  renderPlayerSetup();
})();
