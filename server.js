const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.static('public'));

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

let waiting = [];
let activeUsers = 0;

function tryMatch(socket) {
  const user = waiting.find(u => u.id === socket.id);
  if (!user) return;

  const match = waiting.find(u => u.id !== socket.id);
  if (match) {
    waiting = waiting.filter(u => u.id !== socket.id && u.id !== match.id);
    socket.partner = match.socket;
    match.socket.partner = socket;

    socket.emit('matched', {
      realCountry: match.realCountry,
      realCountryCode: match.realCountryCode,
      gender: match.gender
    });
    match.socket.emit('matched', {
      realCountry: user.realCountry,
      realCountryCode: user.realCountryCode,
      gender: user.gender
    });
  }
}

io.on('connection', (socket) => {
  activeUsers++;
  io.emit('activeUsers', activeUsers);

  socket.on('join', (data) => {
    waiting = waiting.filter(u => u.id !== socket.id);

    waiting.push({
      id: socket.id,
      gender: data.gender,
      realCountry: data.realCountry || 'Unknown',
      realCountryCode: data.realCountryCode || 'xx',
      socket
    });

    socket.emit('waiting');
    tryMatch(socket);
  });

  socket.on('message', (msg) => {
    if (socket.partner) socket.partner.emit('message', msg);
  });

  socket.on('typing', () => {
    if (socket.partner) socket.partner.emit('typing');
  });

  socket.on('stopTyping', () => {
    if (socket.partner) socket.partner.emit('stopTyping');
  });

  socket.on('skip', () => {
    if (socket.partner) {
      socket.partner.emit('partnerLeft');
      socket.partner.partner = null;
      socket.partner = null;
    }
    // Put self back in waiting and try to match again
    if (!waiting.find(u => u.id === socket.id)) {
      waiting.push({
        id: socket.id,
        gender: socket.gender || 'unknown',
        realCountry: socket.realCountry || 'Unknown',
        realCountryCode: socket.realCountryCode || 'xx',
        socket
      });
    }
    socket.emit('waiting');
    tryMatch(socket);
  });

  socket.on('disconnect', () => {
    activeUsers--;
    io.emit('activeUsers', activeUsers);
    waiting = waiting.filter(u => u.id !== socket.id);
    if (socket.partner) {
      socket.partner.emit('partnerLeft');
      socket.partner.partner = null;
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('2Anon running on port', PORT));
