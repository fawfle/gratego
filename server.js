const { Game } = require("./game");

let games = {};
let publicGames = {};

// server stuff
const express = require('express');
var assets = require('./lib/assets'); // library i yoinked
const app = express();
const http = require("http").Server(app);
const port = Number(process.env.PORT || 3000);
const io = require("socket.io")(http);

app.use(express.static('public'));
app.use("/assets", assets);

http.listen(port, () => console.log(`App listening on port ${port}`));

io.sockets.on('connection', newConnection);
function newConnection(socket) {
  console.log(`A User Connected (${socket.id})`);
  emitPublicRooms();
  
  function connectGame(room) {
    socket.room = room;
    socket.join(room);
    socket.emit("init", room, socket.player);
  }
  function newGame(room) {
    console.log(`New Game ${room} (${socket.id})`)
    games[room] = new Game();
    connectGame(room);
  }
  function joinGame(room) {
    connectGame(room);
  }
  socket.on("newGame", (isPublic) => {
    let room = makeid(6);
    if (isPublic) publicGames[socket.id] = room;
    emitPublicRooms();
    socket.player = 1;
    newGame(room);
  });
  socket.on("joinGame", (room) => {
    let numClients = 0;
    const roomClients = io.sockets.adapter.rooms.get(room);
    if (roomClients) numClients = roomClients.size;
    if (numClients !== 1) {
      socket.emit("joinError", numClients);
      return;
    }
    // delete public rooms (use getobjkey as we have the room name, not the socket id)
    delete publicGames[getObjKey(publicGames, room)];
    emitPublicRooms();
    socket.player = 2;
    joinGame(room);
    emitToRoom(room, "bothConnected");
    //console.log(game[socket.room]);
    io.sockets.in(socket.room).emit("updateConfirmed", games[socket.room].confirmed);
  });
  socket.on("confirmBoard", (layout) => {
    if (games[socket.room] === undefined) {
      console.log("confirmboard: no game");
      socket.emit("alert", "Error, Refresh");
      return;
    }

    games[socket.room].confirmed++;
    games[socket.room].addLayout(layout, socket.player);
    io.sockets.in(socket.room).emit("updateConfirmed", games[socket.room].confirmed);
  });
  socket.on("move", (selectedIndex, moveIndex) => {
    if (games[socket.room] === undefined) {
      console.log("move: no game");
      socket.emit("alert", "Error, Refresh");
      return;
    }
    io.sockets.in(socket.room).emit("move", games[socket.room].move(selectedIndex, moveIndex, socket.player));
  });
  socket.on("cancelGame", () => {
    deleteGame(socket);
  });
  socket.on("gameEnded", () => {
    console.log("game ended");
    emitToRoom(socket.room, "gameEnded");
    deleteGame(socket);
  });
  socket.on("disconnect", () => {
    emitToRoom(socket.room, "disconnected");
    deleteGame(socket);
    console.log(`A user Disconnected (${socket.id})`);
  });
  
  socket.on("messageChat", (sender, message) => {
    console.log(sender, message)
    socket.to(socket.room).emit("messageChat", sender, message);
  })
}

////////////
// Utility Functions
function searchRoomId(roomId_, array_) {
  for (let i = 0; i < array_.length; i++) {
    if (array_[i].roomId == roomId_) {
      return {
        item: array_[i],
        index: i
      };
    }
  }
}




function deleteGame(socket) {
  console.log(`game deleted (${socket.room})`);
  if (socket.room !== undefined) {
    io.sockets.in(socket.room).socketsLeave(socket.room);
    delete games[socket.room];
  }
  delete publicGames[socket.id];
  emitPublicRooms();
}

function emitPublicRooms() {
  io.emit("updatePublicRooms", publicGames);
}
function emitToRoom(room, message) {
  io.sockets.in(room).emit(message);
}
// utils
function makeid(length) {
  var result = "";
  var characters = "123456789";
  for (let i = 0; i < length; i++) {
    result += characters.charAt(Math.floor(Math.random() * characters.length));
  }
  return result;
}

function getObjKey(obj, value) {
  return Object.keys(obj).find((key) => obj[key] === value);
}

