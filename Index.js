const express = require('express');
const app = express();
const http = require('http');
const server = http.createServer(app);
const { Server } = require("socket.io");

// 1. Setup IO with large file support
const io = new Server(server, {
  maxHttpBufferSize: 1e8
});

// 2. Serve the HTML file
app.get('/', (req, res) => {
  res.sendFile(__dirname + '/index.html');
});

// 3. Variables
let roomState = {};
const ADMIN_PASSWORD = "123"; // CHANGE THIS if you want security

// 4. Socket Logic
io.on('connection', (socket) => {
  // Send room list to new user
  socket.emit('update room list', roomState);
  socket.data.isAdmin = false;

  // JOIN
  socket.on('join room', (data) => {
    socket.join(data.room);
    socket.data.username = data.username || "Anonymous";
    socket.data.room = data.room;

    if (!roomState[data.room]) { roomState[data.room] = []; }
    if (!roomState[data.room].includes(socket.data.username)) {
        roomState[data.room].push(socket.data.username);
    }

    io.emit('update room list', roomState);
    io.to(data.room).emit('chat message', { type: 'system', text: `🔵 ${socket.data.username} joined.` });
  });

  // MESSAGES
  socket.on('chat message', (data) => {
    const msg = data.msg.trim();
    const room = data.room;
    
    // Admin Commands
    if (msg.startsWith('/')) {
      const parts = msg.split(' ');
      const command = parts[0];
      const target = parts[1];

      if (command === '/admin') {
        if (target === ADMIN_PASSWORD) {
          socket.data.isAdmin = true;
          socket.emit('chat message', { type: 'system', text: "🔑 You are now an Admin!" });
        } else {
          socket.emit('chat message', { type: 'system', text: "❌ Wrong password." });
        }
        return;
      }

      if (command === '/clear') {
        if (socket.data.isAdmin) {
           io.to(room).emit('clear chat');
           io.to(room).emit('chat message', { type: 'system', text: "🧹 Chat cleared by Admin." });
        } else {
           socket.emit('chat message', { type: 'system', text: "❌ You are not admin." });
        }
        return;
      }

      if (command === '/kick') {
        if (socket.data.isAdmin && target) {
           let found = false;
           for (const [id, s] of io.sockets.sockets) {
             if (s.data.username === target && s.data.room === room) {
               s.disconnect();
               found = true;
               io.to(room).emit('chat message', { type: 'system', text: `👢 ${target} was kicked.` });
               break;
             }
           }
           if (!found) socket.emit('chat message', { type: 'system', text: "User not found." });
        } else {
           socket.emit('chat message', { type: 'system', text: "❌ Usage: /kick Username" });
        }
        return;
      }
    }

    // Normal Text
    io.to(data.room).emit('chat message', { type: 'text', text: msg, user: data.username });
  });

  // IMAGES
  socket.on('image upload', (data) => {
     io.to(data.room).emit('chat message', { type: 'image', src: data.image, user: data.username });
  });

  // DISCONNECT
  socket.on('disconnect', () => {
    const user = socket.data.username;
    const room = socket.data.room;
    if (user && room && roomState[room]) {
      roomState[room] = roomState[room].filter(name => name !== user);
      if (roomState[room].length === 0) delete roomState[room];
      io.emit('update room list', roomState);
      io.to(room).emit('chat message', { type: 'system', text: `🔴 ${user} left.` });
    }
  });
});

// 5. Start Server (Works on Codespaces/Glitch/Local)
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});