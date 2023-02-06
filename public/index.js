//import * as utils from "./clientutils.js";
import * as clientgame from "./clientgame.js";
// ignore
const socket = io();

const gameScreen = document.getElementById("gameScreen");
const menuScreen = document.getElementById("menuScreen");
const newGameBtn = document.getElementById("newGameButton");
const joinGameBtn = document.getElementById("joinGameButton");
const instructionScreen = document.getElementById("instructionScreen");
const gameCodeInput = document.getElementById("gameCodeInput");
const gameCodeDisplay = document.getElementById("gameCodeDisplay");
const publicInput = document.getElementById("publicInput");
const cancelBtn = document.getElementById("cancelButton");
const publicRoomTable = document.getElementById("publicRooms");
const board = document.getElementById("board");
const unitsBoard = document.getElementById("units");
// create divs w/ ids in my board (only once)
for (let i = 0; i < 100; i++) board.innerHTML += `<div id="${i}"></div>`;
for (let i = 0; i < 40; i++) unitsBoard.innerHTML += `<div id="units${i}"></div>`;
let game = new clientgame.GameHandler(socket);
// add esc to deselect all
document.addEventListener("keydown", (k) => {
  if (k.keyCode === 27) game.deselectAll();
});

function reset() {
  gameCodeInput.value = "";
  gameCodeDisplay.innerText = "";
  setActive(menuScreen, true);
  setActive(gameScreen, false);
  console.log(game.state);
  if (!(game.state === "setup" || game.state === "waiting")) game.hardReset();
}

function joinGame(room) {
  socket.emit("joinGame", room);
}
socket.on("init", (room, playerNumber) => {
  setActive(menuScreen, false);
  setActive(gameScreen, true);
  setActive(cancelBtn, true);
  gameCodeDisplay.innerText = room;
  game.playerNumber = playerNumber;
  game.reset();
  clearChat();
});
socket.on("move", (data) => {
  game.handleMove(data);
});
socket.on("updateConfirmed", (confirmedPlayers) => {
  let starting = game.updateConfirmed(confirmedPlayers);
  if (starting) addToChat("Starting Game")
  else if (confirmedPlayers !== 0) addToChat("Opponent's Layout Confirmed");
})

socket.on("bothConnected", () => {
  addToChat("Connected");
  setActive(cancelBtn, false);
});
socket.on("disconnected", () => {
  alert("oppponent disconnected");
  reset();
});
socket.on("gameEnded", () => {
  reset();
});
socket.on("joinError", (count) => alert(count > 1 ? "players already in game" : "game not found"));
socket.on("updatePublicRooms", (rooms) => {
  publicRoomTable.innerHTML = "";
  rooms = Object.values(rooms);
  for (let room of rooms) {
    publicRoomTable.innerHTML += `<tr class="border"><td class="border">${room}</td><td><button id="${room}">Join</button></td></tr>`;
    document.getElementById(room).onclick = () => joinGame(room);
  }
});
socket.on("alert", (message) => alert(message));
joinGameBtn.onclick = () => {
  const room = gameCodeInput.value;
  if (room !== "") joinGame(room);
  gameCodeInput.value = "";
};
newGameBtn.onclick = () => socket.emit("newGame", publicInput.checked);
cancelBtn.onclick = () => {
  reset();
  socket.emit("cancelGame");
};
// handle url rooms
const queryString = window.location.search;
const urlParams = new URLSearchParams(queryString);
if (urlParams.has("room")) joinGame(urlParams.get("room"));

function setActive(object, active) {
  object.style.display = active ? "block" : "none";
}

function fadeActive(element, active) {
  if (active) setActive(element, true);
  else element.classList.add("animate__fadeOut");
}

document.getElementById("backButton").onclick = () => fadeActive(instructionScreen, false);
document.getElementById("instructionButton").onclick = () => fadeActive(instructionScreen, true);

document.getElementById("title").style.setProperty('--animate-duration', '2s');
instructionScreen.style.setProperty("--animate-duration", "0.5s");


// animation listeners ------
// add listener to fade out
addFadeListener(instructionScreen);

function addFadeListener(element) {
  element.addEventListener("animationend", () => {
  if (element.classList.contains("animate__fadeOut")) {
    element.classList.remove("animate__fadeOut");
    element.style.display = "none";
  }
});
}

let username = "Opponent";

// ---------- Chat ----------
const chatWrapper = document.getElementById("chatBoxWrapper");
const chatBox = document.getElementById("chatBox");
const chatForm = document.getElementById("chatInputForm");
const chatInput = document.getElementById("chatInput");

const changeNameScreen = document.getElementById("changeNameScreen");
const changeNameButton = document.getElementById("changeNameButton");
const cancelNameChange = document.getElementById("cancelName");
const changeNameForm = document.getElementById("nameForm");
const changeNameInput = document.getElementById("nameInput");

changeNameButton.onclick = () => fadeActive(changeNameScreen, true);
cancelNameChange.onclick = () => fadeActive(changeNameScreen, false);

addFadeListener(changeNameScreen);

changeNameInput.placeholder = username;

changeNameForm.onsubmit = (e) => {
  e.preventDefault();
  if (changeNameInput.value !== "") username = changeNameInput.value;
  changeNameInput.value = "";
  changeNameInput.placeholder = username;
  changeNameInput.blur();
  fadeActive(changeNameScreen, false);
}

chatForm.onsubmit = (e) => {
  e.preventDefault();
  const message = chatInput.value;
  chatInput.value = "";
  chatInput.blur();
  if (message === "") return;
  if (message.substring(0, 9) === "/command ") {
    game.command(message.substring(9));
    return; 
  }
  addMessageToChat("You", message);
  broadcastMessageToChat(username, message);
};

function clearChat() {
  chatBox.innerHTML = "";
}

function broadcastMessageToChat(sender, message) {
  socket.emit("messageChat", sender, message)
}

function addMessageToChat(sender, message) {
  addToChat(`${sender}:\u{00A0}${message}`);
}

export function addToChat(message) {
  const e = document.createElement("div");
  e.classList.add("chat-content");
  chatBox.appendChild(e);
  e.innerText = message;
  chatWrapper.scrollTop = chatWrapper.scrollHeight;
}

socket.on("messageChat", (sender, message) => addMessageToChat(sender, message))
socket.on("addToChat", (message) => addToChat(message));