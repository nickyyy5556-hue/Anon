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

io.on('connection', (socket) => {
  activeUsers++;
  io.emit('activeUsers', activeUsers);

  socket.on('join', (data) => {
    waiting = waiting.filter(u => u.id !== socket.id);

    const user = {
      id: socket.id,
      gender: data.gender,
      preference: data.preference || 'random',
      realCountry: data.realCountry || 'Unknown',
      realCountryCode: data.realCountryCode || 'xx',
      socket
    };

    let match;
    if (user.preference === 'random') {
      match = waiting.find(u => u.gender !== user.gender);
    } else {
      match = waiting.find(u => 
        u.gender !== user.gender && u.realCountryCode === user.realCountryCode
      ) || waiting.find(u => u.gender !== user.gender);
    }

    if (match) {
      waiting = waiting.filter(u => u.id !== match.id);
      socket.partner = match.socket;
      match.socket.partner = socket;

      socket.emit('matched', {
        realCountry: match.realCountry,
        realCountryCode: match.realCountryCode
      });
      match.socket.emit('matched', {
        realCountry: user.realCountry,
        realCountryCode: user.realCountryCode
      });
    } else {
      waiting.push(user);
      socket.emit('waiting');
    }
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
