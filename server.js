const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

let gameState = {
  kidId: null,
  kidLocation: 'center', // 'center', 'doorLeft', 'doorRight', 'closet', 'bed'
  doorHeld: false,       // true se o miúdo estiver a segurar a porta/armário onde está
  stamina: 100,
  flashlightOn: false,
  activeCam: null,       // null, 'CAM1_LEFT', 'CAM2_RIGHT', 'CAM3_CLOSET', 'CAM4_BED'
  nightmares: {},
  hour: 0,
  gameOver: false
};

// Loop principal (Tick rate de 100ms para estamina e cooldowns suaves)
setInterval(() => {
  if (!gameState.kidId || gameState.gameOver) return;

  // Gestão de Estamina
  if (gameState.doorHeld || gameState.activeCam) {
    gameState.stamina -= gameState.doorHeld ? 1.8 : 0.8;
    if (gameState.stamina <= 0) {
      gameState.stamina = 0;
      gameState.doorHeld = false;
      gameState.activeCam = null;
      io.to(gameState.kidId).emit('trollMsg', 'FICASTE SEM ESTAMINA! A porta abriu-se!');
    }
  } else {
    gameState.stamina = Math.min(100, gameState.stamina + 1.2);
  }

  // Reduzir cooldowns dos Nightmares
  Object.values(gameState.nightmares).forEach(nm => {
    if (nm.cooldown > 0) {
      nm.cooldown = Math.max(0, +(nm.cooldown - 0.1).toFixed(1));
    }
  });

  io.emit('stateUpdate', gameState);
}, 100);

// Relógio (cada hora = 20 segundos)
setInterval(() => {
  if (gameState.kidId && !gameState.gameOver) {
    gameState.hour++;
    if (gameState.hour >= 6) {
      io.emit('gameEnd', { msg: '6 AM! Sobreviveste à noite com os nervos em franja!' });
      resetGame();
    }
  }
}, 20000);

function resetGame() {
  gameState.hour = 0;
  gameState.kidLocation = 'center';
  gameState.doorHeld = false;
  gameState.stamina = 100;
  gameState.flashlightOn = false;
  gameState.activeCam = null;
  gameState.gameOver = false;
  Object.keys(gameState.nightmares).forEach(id => {
    gameState.nightmares[id].pos = 'hall';
    gameState.nightmares[id].cooldown = 0;
  });
  io.emit('stateUpdate', gameState);
}

io.on('connection', (socket) => {
  if (!gameState.kidId) {
    gameState.kidId = socket.id;
    socket.emit('role', 'KID');
  } else {
    gameState.nightmares[socket.id] = { id: socket.id, pos: 'hall', cooldown: 0 };
    socket.emit('role', 'NIGHTMARE');
  }
  io.emit('stateUpdate', gameState);

  // --- AÇÕES DO MIÚDO ---
  socket.on('moveKid', (loc) => {
    if (socket.id !== gameState.kidId || gameState.gameOver) return;
    gameState.kidLocation = loc;
    gameState.doorHeld = false;
    gameState.flashlightOn = false;
    gameState.activeCam = null;
    io.emit('stateUpdate', gameState);
  });

  socket.on('holdDoor', (holding) => {
    if (socket.id !== gameState.kidId || gameState.gameOver) return;
    if (gameState.kidLocation === 'center' || gameState.kidLocation === 'bed') return;
    if (holding && gameState.stamina < 5) return;
    gameState.doorHeld = holding;
    if (holding) gameState.flashlightOn = false;
    io.emit('stateUpdate', gameState);
  });

  socket.on('toggleFlashlight', (on) => {
    if (socket.id !== gameState.kidId || gameState.gameOver) return;
    if (gameState.doorHeld) return; // Não dá para segurar a porta e ligar a lanterna ao mesmo tempo
    gameState.flashlightOn = on;
    if (on) gameState.activeCam = null;

    // Se iluminar o monstro no sítio onde o miúdo está, espanta-o!
    if (on && gameState.kidLocation !== 'center') {
      Object.values(gameState.nightmares).forEach(nm => {
        if (nm.pos === gameState.kidLocation) {
          nm.pos = 'hall';
          nm.cooldown = 6.0; // Fica atordoado 6 segundos
          io.to(nm.id).emit('trollMsg', 'LEVASTE COM A LANTERNA NOS OLHOS! Atordoado 6s!');
        }
      });
    }
    io.emit('stateUpdate', gameState);
  });

  socket.on('setCam', (camName) => {
    if (socket.id !== gameState.kidId || gameState.gameOver) return;
    if (gameState.kidLocation !== 'center') {
      socket.emit('trollMsg', 'Volta ao centro do quarto para ver as câmaras!');
      return;
    }
    gameState.activeCam = camName;
    if (camName) gameState.flashlightOn = false;
    io.emit('stateUpdate', gameState);
  });

  // --- AÇÕES DOS NIGHTMARES ---
  socket.on('moveNightmare', (targetPos) => {
    const nm = gameState.nightmares[socket.id];
    if (!nm || gameState.gameOver) return;

    if (nm.cooldown > 0) {
      socket.emit('trollMsg', `Habilidade em recarga! Espera ${nm.cooldown}s.`);
      return;
    }

    if (targetPos === 'attack') {
      if (nm.pos === 'hall') {
        socket.emit('trollMsg', 'Tens de ir para uma porta, armário ou cama antes de atacar!');
        return;
      }

      const isBlockedByDoor = (gameState.kidLocation === nm.pos && gameState.doorHeld);
      const isBlinded = (gameState.kidLocation === nm.pos && gameState.flashlightOn);

      if (!isBlockedByDoor && !isBlinded) {
        gameState.gameOver = true;
        io.emit('jumpscare', { spot: nm.pos });
        setTimeout(resetGame, 4000);
      } else {
        nm.pos = 'hall';
        nm.cooldown = 5.0;
        socket.emit('trollMsg', 'A porta estava fechada na tua cara! Cooldown 5s.');
      }
    } else {
      nm.pos = targetPos;
      nm.cooldown = 3.5; // Tempo de recarga entre movimentos
      io.emit('stateUpdate', gameState);
    }
  });

  socket.on('disconnect', () => {
    if (socket.id === gameState.kidId) {
      gameState.kidId = null;
      const nextKid = Object.keys(gameState.nightmares)[0];
      if (nextKid) {
        gameState.kidId = nextKid;
        delete gameState.nightmares[nextKid];
        io.to(nextKid).emit('role', 'KID');
      }
      resetGame();
    } else {
      delete gameState.nightmares[socket.id];
    }
    io.emit('stateUpdate', gameState);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Servidor FNAF 4 V2 ativo na porta ${PORT}`));
