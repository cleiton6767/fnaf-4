const socket = io();
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

let myRole = null;
let state = null;
let isJumpscare = false;

// Áreas clicáveis no CENÁRIO 1 (Quarto Principal)
const roomHotspots = {
  doorLeft:  { x: 50,  y: 90,  w: 130, h: 330, label: 'PORTA ESQUERDA' },
  closet:    { x: 365, y: 110, w: 170, h: 260, label: 'ARMÁRIO' },
  doorRight: { x: 720, y: 90,  w: 130, h: 330, label: 'PORTA DIREITA' },
  bed:       { x: 270, y: 395, w: 360, h: 95,  label: 'CAMA (Olhar)' }
};

socket.on('role', (role) => {
  myRole = role;
  document.getElementById('roleTitle').innerText =
    role === 'KID' ? 'MIÚDO (Sobrevive até às 6 AM)' : 'NIGHTMARE (Apanha o miúdo)';
  document.getElementById('kidControls').classList.toggle('hidden', role !== 'KID');
  document.getElementById('nightmareControls').classList.toggle('hidden', role !== 'NIGHTMARE');
});

socket.on('stateUpdate', (newState) => {
  state = newState;
  document.getElementById('clock').innerText = state.hour === 0 ? '12 AM' : `${state.hour} AM`;

  // Barra de Estamina
  const bar = document.getElementById('staminaBarFill');
  bar.style.width = `${state.stamina}%`;
  bar.style.backgroundColor = state.stamina > 30 ? '#00e676' : '#ff1744';

  // Alternar botões conforme o cenário onde o Miúdo está
  if (myRole === 'KID') {
    const inCenter = state.kidLocation === 'center';
    document.getElementById('roomBtns').classList.toggle('hidden', !inCenter);
    document.getElementById('doorBtns').classList.toggle('hidden', inCenter);
  }

  // Cooldown do Nightmare
  if (myRole === 'NIGHTMARE' && state.nightmares[socket.id]) {
    const cd = state.nightmares[socket.id].cooldown;
    document.getElementById('cooldownText').innerText =
      cd > 0 ? `Recarga: ${cd}s...` : 'Pronto a atacar!';
  }

  draw();
});

socket.on('trollMsg', (msg) => {
  document.getElementById('statusMsg').innerText = msg;
  setTimeout(() => { document.getElementById('statusMsg').innerText = ''; }, 3000);
});

socket.on('jumpscare', () => {
  isJumpscare = true;
  draw();
  setTimeout(() => { isJumpscare = false; }, 3800);
});

socket.on('gameEnd', (data) => alert(data.msg));

function moveKid(loc) { socket.emit('moveKid', loc); }
function holdDoor(holding) { socket.emit('holdDoor', holding); }
function flashlight(on) { socket.emit('toggleFlashlight', on); }
function setCam(cam) { socket.emit('setCam', cam); }
function moveNM(pos) { socket.emit('moveNightmare', pos); }

// Cliques no Canvas (Só funciona no Cenário 1 para ir até às portas)
canvas.addEventListener('click', (e) => {
  if (myRole !== 'KID' || !state || state.activeCam) return;
  if (state.kidLocation !== 'center') return; // Já está numa porta, usa o botão voltar

  const rect = canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;

  for (const [key, box] of Object.entries(roomHotspots)) {
    if (mx >= box.x && mx <= box.x + box.w && my >= box.y && my <= box.y + box.h) {
      moveKid(key);
      return;
    }
  }
});

// Atalhos de teclado
window.addEventListener('keydown', (e) => {
  if (myRole !== 'KID') return;
  if (e.key === 's' || e.key === 'S') moveKid('center');
  if (e.key === 'Shift') holdDoor(true);
  if (e.code === 'Space') flashlight(true);
});
window.addEventListener('keyup', (e) => {
  if (myRole !== 'KID') return;
  if (e.key === 'Shift') holdDoor(false);
  if (e.code === 'Space') flashlight(false);
});

// --- RENDERIZAÇÃO DOS CENÁRIOS ---
function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (isJumpscare) {
    ctx.fillStyle = '#aa0000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#000';
    ctx.font = 'bold 60px Courier New';
    ctx.fillText('MORRESTE! JUMPSCARE!', 110, 260);
    return;
  }

  if (!state) return;

  // Se o Nightmare estiver a jogar, vê o mapa tático do quarto inteiro
  if (myRole === 'NIGHTMARE') {
    drawScenario1_Bedroom(true);
    return;
  }

  // Se o Miúdo ligou as câmaras
  if (state.activeCam) {
    drawCameraView(state.activeCam);
    return;
  }

  // CENÁRIO 1: Quarto Principal (Vista Geral Iluminada)
  if (state.kidLocation === 'center') {
    drawScenario1_Bedroom(false);
  } else {
    // CENÁRIO 2: Zoom à frente da Porta / Armário / Cama
    drawScenario2_CloseUp(state.kidLocation);
  }
}

// === CENÁRIO 1: O QUARTO PRINCIPAL ===
function drawScenario1_Bedroom(isNightmareView) {
  // Luz ambiente do quarto (bem visível)
  const bg = ctx.createRadialGradient(450, 220, 50, 450, 250, 550);
  bg.addColorStop(0, '#3a4263');
  bg.addColorStop(1, '#181c2b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Paredes e chão com perspetiva
  ctx.fillStyle = '#2d1e17';
  ctx.beginPath();
  ctx.moveTo(0, 430); ctx.lineTo(180, 360);
  ctx.lineTo(720, 360); ctx.lineTo(900, 430);
  ctx.lineTo(900, 500); ctx.lineTo(0, 500);
  ctx.fill();

  ctx.strokeStyle = '#4e5985';
  ctx.lineWidth = 3;
  ctx.strokeRect(180, 50, 540, 310);

  // Desenhar Porta Esq, Armário, Porta Dir
  ['doorLeft', 'closet', 'doorRight'].forEach(key => {
    const b = roomHotspots[key];
    // Moldura iluminada
    ctx.fillStyle = '#5c402c';
    ctx.fillRect(b.x - 8, b.y - 8, b.w + 16, b.h + 8);
    // Interior escuro
    ctx.fillStyle = '#12141d';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    // Porta de madeira entreaberta com luz do quarto a bater
    ctx.fillStyle = '#7a5236';
    ctx.fillRect(b.x, b.y, 35, b.h);
    // Maçaneta dourada
    ctx.fillStyle = '#ffd54f';
    ctx.fillRect(b.x + 26, b.y + b.h / 2, 6, 10);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px Courier New';
    ctx.fillText(b.label, b.x + 10, b.y - 14);
  });

  // Cama no centro
  const bed = roomHotspots.bed;
  ctx.fillStyle = '#303f9f';
  ctx.fillRect(bed.x, bed.y, bed.w, bed.h);
  ctx.fillStyle = '#e8eaf6';
  ctx.fillRect(bed.x + 25, bed.y + 10, 90, 32);
  ctx.fillRect(bed.x + 245, bed.y + 10, 90, 32);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 14px Courier New';
  ctx.fillText('CAMA (Clica para verificar)', bed.x + 70, bed.y + 68);

  ctx.fillStyle = '#80d8ff';
  ctx.font = 'bold 16px Courier New';
  ctx.fillText('CENÁRIO 1: QUARTO PRINCIPAL (Clica numa porta para ir até lá)', 20, 30);

  // Se for o Nightmare a jogar, vê onde todos os monstros e o miúdo estão
  if (isNightmareView) {
    Object.values(state.nightmares).forEach((nm, i) => {
      let mx = 430 + i * 25, my = 70;
      if (nm.pos === 'doorLeft')  { mx = 100; my = 210; }
      if (nm.pos === 'doorRight') { mx = 770; my = 210; }
      if (nm.pos === 'closet')    { mx = 430; my = 210; }
      if (nm.pos === 'bed')       { mx = 430; my = 420; }
      drawMonsterSprite(mx, my);
    });
  }
}

// === CENÁRIO 2: ZOOM NA PORTA / CORREDOR ===
function drawScenario2_CloseUp(loc) {
  // Parede do quarto bem iluminada à volta da porta
  ctx.fillStyle = '#2c334d';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Moldura gigante da porta no centro do ecrã
  ctx.fillStyle = '#5c402c';
  ctx.fillRect(230, 30, 440, 470);

  if (state.doorHeld) {
    // PORTA FECHADA EM PRIMEIRO PLANO
    ctx.fillStyle = '#7a5236';
    ctx.fillRect(250, 50, 400, 450);
    // Detalhes da madeira da porta
    ctx.strokeStyle = '#4e3320';
    ctx.lineWidth = 4;
    ctx.strokeRect(290, 90, 320, 160);
    ctx.strokeRect(290, 280, 320, 180);
    // Maçaneta
    ctx.fillStyle = '#ffd54f';
    ctx.beginPath();
    ctx.arc(610, 270, 14, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#00e676';
    ctx.font = 'bold 24px Courier New';
    ctx.fillText('PORTA SEGURA! (A gastar estamina)', 225, 35);
  } else {
    // PORTA ABERTA: Corredor escuro lá fora
    ctx.fillStyle = state.flashlightOn ? '#3d3928' : '#090a0f';
    ctx.fillRect(250, 50, 400, 450);

    // Perspetiva do corredor quando a lanterna está ligada
    if (state.flashlightOn) {
      ctx.strokeStyle = '#6e6647';
      ctx.lineWidth = 2;
      ctx.strokeRect(340, 120, 220, 280);
      ctx.beginPath();
      ctx.moveTo(250, 50); ctx.lineTo(340, 120);
      ctx.moveTo(650, 50); ctx.lineTo(560, 120);
      ctx.stroke();

      // Foco de luz da lanterna
      const light = ctx.createRadialGradient(450, 260, 20, 450, 260, 230);
      light.addColorStop(0, 'rgba(255, 250, 200, 0.65)');
      light.addColorStop(1, 'rgba(255, 250, 200, 0)');
      ctx.fillStyle = light;
      ctx.fillRect(250, 50, 400, 450);

      // SE O MONSTRO ESTIVER AQUI, A LANTERNA MOSTRA-O EM GRANDE!
      const monsterHere = Object.values(state.nightmares).some(nm => nm.pos === loc);
      if (monsterHere) {
        drawMonsterSprite(410, 210, 2.2);
      }
    }

    // Folha da porta entreaberta no lado esquerdo
    ctx.fillStyle = '#69442b';
    ctx.fillRect(250, 50, 55, 450);
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px Courier New';
  ctx.fillText(`ESTÁS EM: ${roomHotspots[loc].label}`, 20, 35);
}

function drawMonsterSprite(x, y, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Cabeça e orelhas do Nightmare
  ctx.fillStyle = '#1a0505';
  ctx.beginPath();
  ctx.arc(20, 20, 32, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-5, -18, 14, 22);
  ctx.fillRect(31, -18, 14, 22);

  // Olhos vermelhos brilhantes
  ctx.fillStyle = '#ff1744';
  ctx.fillRect(4, 10, 10, 10);
  ctx.fillRect(26, 10, 10, 10);

  // Dentes afiados
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(4 + i * 7, 30, 4, 8);
  }
  ctx.restore();
}

function drawCameraView(cam) {
  ctx.fillStyle = '#07140a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#00e676';
  ctx.font = 'bold 22px Courier New';
  ctx.fillText(`● CÂMARA ATIVA: ${cam.toUpperCase()}`, 30, 45);

  const monstersHere = Object.values(state.nightmares).filter(nm => nm.pos === cam);
  if (monstersHere.length > 0) {
    ctx.fillStyle = '#ff1744';
    ctx.font = 'bold 32px Courier New';
    ctx.fillText('MONSTRO DETETADO NA CÂMARA!', 190, 150);
    drawMonsterSprite(410, 220, 2.0);
  } else {
    ctx.fillStyle = '#69f0ae';
    ctx.font = '20px Courier New';
    ctx.fillText('Ninguém aqui... por agora.', 290, 250);
  }
}
