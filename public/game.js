const socket = io();
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

let myRole = null;
let state = null;
let isJumpscare = false;

// Áreas clicáveis no quarto (para o miúdo caminhar até lá)
const hitboxes = {
  doorLeft:  { x: 40,  y: 90,  w: 130, h: 330, label: 'PORTA ESQ.' },
  closet:    { x: 365, y: 110, w: 170, h: 260, label: 'ARMÁRIO' },
  doorRight: { x: 730, y: 90,  w: 130, h: 330, label: 'PORTA DIR.' },
  bed:       { x: 270, y: 390, w: 360, h: 100, label: 'CAMA' }
};

socket.on('role', (role) => {
  myRole = role;
  document.getElementById('roleTitle').innerText =
    role === 'KID' ? 'MIÚDO (Clica nas portas/cama para andar)' : 'NIGHTMARE (Caça o miúdo)';
  document.getElementById('kidControls').classList.toggle('hidden', role !== 'KID');
  document.getElementById('nightmareControls').classList.toggle('hidden', role !== 'NIGHTMARE');
});

socket.on('stateUpdate', (newState) => {
  state = newState;
  document.getElementById('clock').innerText = state.hour === 0 ? '12 AM' : `${state.hour} AM`;

  // Atualizar barra de estamina
  const bar = document.getElementById('staminaBarFill');
  bar.style.width = `${state.stamina}%`;
  bar.style.backgroundColor = state.stamina > 30 ? '#00e676' : '#ff1744';

  // Atualizar cooldown do Nightmare
  if (myRole === 'NIGHTMARE' && state.nightmares[socket.id]) {
    const cd = state.nightmares[socket.id].cooldown;
    document.getElementById('cooldownText').innerText =
      cd > 0 ? `Aguarda ${cd}s para agir...` : 'Habilidades prontas!';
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

// Funções de envio
function moveKid(loc) { socket.emit('moveKid', loc); }
function holdDoor(holding) { socket.emit('holdDoor', holding); }
function flashlight(on) { socket.emit('toggleFlashlight', on); }
function setCam(cam) { socket.emit('setCam', cam); }
function moveNM(pos) { socket.emit('moveNightmare', pos); }

// Clicar no Canvas para andar até à porta/armário/cama
canvas.addEventListener('click', (e) => {
  if (myRole !== 'KID' || !state || state.activeCam) return;
  const rect = canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;

  for (const [key, box] of Object.entries(hitboxes)) {
    if (mx >= box.x && mx <= box.x + box.w && my >= box.y && my <= box.y + box.h) {
      moveKid(key);
      return;
    }
  }
  moveKid('center');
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

// --- MOTOR GRÁFICO 2D ---
function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (isJumpscare) {
    ctx.fillStyle = '#990000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#000';
    ctx.font = 'bold 65px Courier New';
    ctx.fillText('APANHADO! JUMPSCARE!', 80, 260);
    return;
  }

  if (!state) return;

  // Se o Miúdo estiver a ver as Câmaras
  if (myRole === 'KID' && state.activeCam) {
    drawCameraView(state.activeCam);
    return;
  }

  // 1. Iluminação base do quarto (mais clara e atmosférica)
  const bgGrad = ctx.createRadialGradient(450, 220, 40, 450, 250, 520);
  bgGrad.addColorStop(0, '#2c324a');
  bgGrad.addColorStop(1, '#121520');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Chão de madeira com perspetiva
  ctx.fillStyle = '#241914';
  ctx.beginPath();
  ctx.moveTo(0, 420);
  ctx.lineTo(180, 360);
  ctx.lineTo(720, 360);
  ctx.lineTo(900, 420);
  ctx.lineTo(900, 500);
  ctx.lineTo(0, 500);
  ctx.fill();

  // Molduras das paredes
  ctx.strokeStyle = '#3d4666';
  ctx.lineWidth = 3;
  ctx.strokeRect(180, 50, 540, 310);

  // 2. Desenhar Porta Esquerda, Armário, Porta Direita e Cama
  drawStructure('doorLeft',  state.kidLocation === 'doorLeft' && state.doorHeld);
  drawStructure('closet',    state.kidLocation === 'closet' && state.doorHeld);
  drawStructure('doorRight', state.kidLocation === 'doorRight' && state.doorHeld);
  drawBed();

  // 3. Efeito de Lanterna (cone de luz brilhante)
  if (state.flashlightOn && state.kidLocation !== 'center') {
    const box = hitboxes[state.kidLocation];
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    const light = ctx.createRadialGradient(cx, cy, 10, cx, cy, 160);
    light.addColorStop(0, 'rgba(255, 250, 190, 0.75)');
    light.addColorStop(1, 'rgba(255, 250, 190, 0)');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  // 4. Desenhar Nightmares
  Object.values(state.nightmares).forEach((nm, idx) => {
    const isLit = state.flashlightOn && state.kidLocation === nm.pos && !state.doorHeld;
    if (myRole === 'NIGHTMARE' || isLit) {
      drawMonster(nm.pos, idx);
    }
  });

  // 5. Indicador de Posição do Miúdo (HUD no quarto)
  ctx.fillStyle = '#00e5ff';
  ctx.font = 'bold 16px Courier New';
  const locNames = {
    center: 'CENTRO DO QUARTO',
    doorLeft: 'JUNTO À PORTA ESQUERDA',
    doorRight: 'JUNTO À PORTA DIREITA',
    closet: 'JUNTO AO ARMÁRIO',
    bed: 'JUNTO À CAMA'
  };
  ctx.fillText(`POSIÇÃO: ${locNames[state.kidLocation]}`, 20, 30);

  // Destacar onde o miúdo está perto
  if (state.kidLocation !== 'center') {
    const activeBox = hitboxes[state.kidLocation];
    ctx.strokeStyle = '#00e5ff';
    ctx.lineWidth = 4;
    ctx.strokeRect(activeBox.x - 4, activeBox.y - 4, activeBox.w + 8, activeBox.h + 8);
  }
}

function drawStructure(key, isClosed) {
  const b = hitboxes[key];
  // Batente iluminado
  ctx.fillStyle = '#4a3525';
  ctx.fillRect(b.x - 8, b.y - 8, b.w + 16, b.h + 8);

  if (isClosed) {
    // Porta fechada (madeira sólida iluminada + tranca)
    ctx.fillStyle = '#6e472b';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = '#ffcc00';
    ctx.fillRect(b.x + b.w - 22, b.y + b.h / 2, 12, 12);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px Courier New';
    ctx.fillText('FECHADA', b.x + 25, b.y + 40);
  } else {
    // Porta entreaberta (mostra profundidade do corredor)
    ctx.fillStyle = '#181a24';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    // Folha da porta entreaberta
    ctx.fillStyle = '#52341f';
    ctx.fillRect(b.x, b.y, 28, b.h);
  }

  ctx.fillStyle = '#cfd8dc';
  ctx.font = '13px Courier New';
  ctx.fillText(b.label, b.x + 15, b.y - 14);
}

function drawBed() {
  const b = hitboxes.bed;
  // Colchão e cobertor azul iluminado
  ctx.fillStyle = '#283593';
  ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.fillStyle = '#e8eaf6'; // Almofadas
  ctx.fillRect(b.x + 25, b.y + 10, 90, 35);
  ctx.fillRect(b.x + 245, b.y + 10, 90, 35);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 14px Courier New';
  ctx.fillText('CAMA (Clica para verificar)', b.x + 70, b.y + 70);
}

function drawMonster(pos, idx) {
  let x = 440 + idx * 25;
  let y = 70;
  if (pos === 'doorLeft')  { x = 95;  y = 210; }
  if (pos === 'doorRight') { x = 785; y = 210; }
  if (pos === 'closet')    { x = 440; y = 210; }
  if (pos === 'bed')       { x = 440; y = 420; }

  // Silhueta sombria + olhos e dentes
  ctx.fillStyle = '#1a0000';
  ctx.beginPath();
  ctx.arc(x + 12, y + 10, 26, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ff1744';
  ctx.fillRect(x, y, 8, 8);
  ctx.fillRect(x + 18, y, 8, 8);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x + 2, y + 16, 22, 4);
}

function drawCameraView(cam) {
  ctx.fillStyle = '#071209';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Linhas de interferência TV
  ctx.strokeStyle = 'rgba(0, 255, 100, 0.08)';
  for (let i = 0; i < canvas.height; i += 6) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(canvas.width, i);
    ctx.stroke();
  }

  ctx.fillStyle = '#00e676';
  ctx.font = 'bold 22px Courier New';
  ctx.fillText(`● REC - CÂMARA ATIVA: ${cam.toUpperCase()}`, 30, 45);

  const monstersHere = Object.values(state.nightmares).filter(nm => nm.pos === cam);
  if (monstersHere.length > 0) {
    ctx.fillStyle = '#ff1744';
    ctx.font = 'bold 36px Courier New';
    ctx.fillText('ALERTA: MOVIMENTO DETETADO!', 180, 240);
    drawMonster(cam, 0);
  } else {
    ctx.fillStyle = '#69f0ae';
    ctx.font = '20px Courier New';
    ctx.fillText('Área limpa... por enquanto.', 280, 250);
  }
}
