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
  nightmares: {},
  doors: { left: false, right: false }, // false = aberta, true = fechada
  flashlightOn: false,
  hour: 0, // 0 = 12 AM até 6 = 6 AM
  gameOver: false
};

// Relógio maldito (cada hora dura 15 segundos para não adormeceres)
setInterval(() => {
  if (gameState.kidId && !gameState.gameOver) {
    gameState.hour++;
    if (gameState.hour >= 6) {
      io.emit('gameEnd', { winner: 'KID', msg: '6 AM! O miúdo sobreviveu (provavelmente por sorte).' });
      resetGame();
    } else {
      io.emit('stateUpdate', gameState);
    }
  }
}, 15000);

function resetGame() {
  gameState.hour = 0;
  gameState.doors = { left: false, right: false };
  gameState.flashlightOn = false;
  gameState.gameOver = false;
  Object.keys(gameState.nightmares).forEach(id => {
    gameState.nightmares[id].pos = 'hall'; // hall, doorLeft, doorRight
  });
  io.emit('stateUpdate', gameState);
}

io.on('connection', (socket) => {
  console.log(`Mais uma vítima entrou: ${socket.id}`);

  // Primeiro a entrar é o Miúdo, os outros são Nightmares
  if (!gameState.kidId) {
    gameState.kidId = socket.id;
    socket.emit('role', 'KID');
  } else {
    gameState.nightmares[socket.id] = { id: socket.id, pos: 'hall' };
    socket.emit('role', 'NIGHTMARE');
  }

  io.emit('stateUpdate', gameState);

  // Ações do Miúdo
  socket.on('toggleDoor', (side) => {
    if (socket.id !== gameState.kidId) return;
    gameState.doors[side] = !gameState.doors[side];
    io.emit('stateUpdate', gameState);
  });

  socket.on('toggleFlashlight', (state) => {
    if (socket.id !== gameState.kidId) return;
    gameState.flashlightOn = state;
    
    // Se apontar a lanterna e um Nightmare estiver na porta aberta, manda-o de volta!
    if (state) {
      Object.values(gameState.nightmares).forEach(nm => {
        if ((nm.pos === 'doorLeft' && !gameState.doors.left) || 
            (nm.pos === 'doorRight' && !gameState.doors.right)) {
          nm.pos = 'hall';
          io.to(nm.id).emit('trollMsg', 'CEGASTE-ME COM A LANTERNA! Volta para o corredor!');
        }
      });
    }
    io.emit('stateUpdate', gameState);
  });

  // Ações dos Nightmares
  socket.on('moveNightmare', (targetPos) => {
    const nm = gameState.nightmares[socket.id];
    if (!nm || gameState.gameOver) return;

    if (targetPos === 'attack') {
      if ((nm.pos === 'doorLeft' && !gameState.doors.left && !gameState.flashlightOn) ||
          (nm.pos === 'doorRight' && !gameState.doors.right && !gameState.flashlightOn)) {
        gameState.gameOver = true;
        io.emit('jumpscare', { killer: socket.id });
        setTimeout(resetGame, 4000);
      } else {
        socket.emit('trollMsg', 'Bateu com o focinho na porta ou na lanterna! Tenta outra vez.');
      }
    } else {
      nm.pos = targetPos;
      io.emit('stateUpdate', gameState);
    }
  });

  socket.on('disconnect', () => {
    if (socket.id === gameState.kidId) {
      gameState.kidId = null;
      // Promove o próximo infeliz a Miúdo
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
server.listen(PORT, () => console.log(`Servidor de pesadelos a rodar na porta ${PORT}`));
