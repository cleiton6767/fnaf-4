const socket = io();
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

let myRole = null;
let state = null;
let isJumpscare = false;

socket.on('role', (role) => {
  myRole = role;
  document.getElementById('roleTitle').innerText = 
    role === 'KID' ? 'ÉS O MIÚDO (Não morras)' : 'ÉS UM NIGHTMARE (Assusta o noob)';
  
  document.getElementById('kidControls').classList.toggle('hidden', role !== 'KID');
  document.getElementById('nightmareControls').classList.toggle('hidden', role !== 'NIGHTMARE');
});

socket.on('stateUpdate', (newState) => {
  state = newState;
  const displayHour = state.hour === 0 ? '12 AM' : `${state.hour} AM`;
  document.getElementById('clock').innerText = displayHour;
  draw();
});

socket.on('trollMsg', (msg) => {
  document.getElementById('statusMsg').innerText = msg;
  setTimeout(() => document.getElementById('statusMsg').innerText = '', 3000);
});

socket.on('jumpscare', () => {
  isJumpscare = true;
  draw();
  setTimeout(() => { isJumpscare = false; }, 3800);
});

socket.on('gameEnd', (data) => {
  alert(data.msg);
});

// Controles
function toggleDoor(side) { socket.emit('toggleDoor', side); }
function flashlight(on) { socket.emit('toggleFlashlight', on); }
function moveNM(pos) { socket.emit('moveNightmare', pos); }

// Atalhos de teclado para o Miúdo não entrar em pânico
window.addEventListener('keydown', (e) => {
  if (myRole !== 'KID') return;
  if (e.key === 'a' || e.key === 'A') toggleDoor('left');
  if (e.key === 'd' || e.key === 'D') toggleDoor('right');
  if (e.code === 'Space') flashlight(true);
});
window.addEventListener('keyup', (e) => {
  if (myRole === 'KID' && e.code === 'Space') flashlight(false);
});

// Renderização 2D digna de Óscar
function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (isJumpscare) {
    ctx.fillStyle = '#aa0000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#000';
    ctx.font = 'bold 60px Courier New';
    ctx.fillText('BOOOOOO! MORRESTE!', 90, 240);
    return;
  }

  if (!state) return;

  // Quarto escuro
  ctx.fillStyle = state.flashlightOn ? '#2a2a20' : '#0a0a0c';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Porta Esquerda
  ctx.fillStyle = state.doors.left ? '#550000' : '#1a1a1a';
  ctx.fillRect(50, 80, 120, 300);
  ctx.strokeStyle = '#666';
  ctx.strokeRect(50, 80, 120, 300);

  // Porta Direita
  ctx.fillStyle = state.doors.right ? '#550000' : '#1a1a1a';
  ctx.fillRect(630, 80, 120, 300);
  ctx.strokeRect(630, 80, 120, 300);

  // Cama no meio (onde o miúdo chora)
  ctx.fillStyle = '#1e2b4d';
  ctx.fillRect(300, 320, 200, 100);
  ctx.fillStyle = '#fff';
  ctx.font = '14px Courier New';
  ctx.fillText('CAMA DO PÂNICO', 345, 375);

  // Desenhar Nightmares (Se fores Nightmare vês todos; se fores Miúdo só vês com lanterna!)
  Object.values(state.nightmares).forEach((nm, index) => {
    const visibleToKid = state.flashlightOn && (
      (nm.pos === 'doorLeft' && !state.doors.left) ||
      (nm.pos === 'doorRight' && !state.doors.right)
    );

    if (myRole === 'NIGHTMARE' || visibleToKid) {
      let x = 380 + (index * 30);
      let y = 120;
      if (nm.pos === 'doorLeft') { x = 90; y = 200; }
      if (nm.pos === 'doorRight') { x = 670; y = 200; }

      // Olhos brilhantes do monstro
      ctx.fillStyle = '#ff0000';
      ctx.fillRect(x, y, 12, 12);
      ctx.fillRect(x + 25, y, 12, 12);
    }
  });
}
