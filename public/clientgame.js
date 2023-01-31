import * as utils from "./clientutils.js";
import { getFilter } from "./filter.js";

const r = document.querySelector(':root');
let PLAYER_COLOR = "rgb(0,0,240)";
let ENEMY_COLOR = "rgb(240, 0, 0)";
updateCSS(PLAYER_COLOR, ENEMY_COLOR);

// look up table for what units you have
let unitList = [12, 11, 11, 11, 11, 11, 11, 10, 9, 8, 8, 7, 7, 7, 6, 6, 6, 6, 5, 5, 5, 5, 4, 4, 4, 4, 3, 3, 3, 3, 3, 2, 2, 2, 2, 2, 2, 2, 2, 1];

export class GameHandler {
  constructor(socket) {
    this.socket = socket;
    this.spaces = {};
    this.units = {};
    this.setupPanel = document.getElementById("setupPanel");
    this.turnText = document.getElementById("turnText");
    this.confirmButton = document.getElementById("confirmBoard");
    this.confirmedText = document.getElementById("confirmed");
    this.hardReset();
    this.confirmButton.onclick = () => {
      if (this.confirmed) return;
      this.state = "waiting";
      this.confirmButton.classList.add("disabled");
      this.socket.emit("confirmBoard", this.exportLayout());
      this.confirmed = true;
      this.deselectAll(true);
    };
    // keys
    document.addEventListener("keydown", (k) => {
      if (this.hovering === null || this.hovering.rank != null) return;

      let newRank;
      if (parseFloat(k.key)) {
        if (!(0 <= parseFloat(k.key) <= 9)) return;
        newRank = parseFloat(k.key);
      }
      if (k.key === "0") newRank = 10;
      if (k.key === "s") newRank = 1;
      if (k.key === "b") newRank = 11;
      if (k.key === "f") newRank = 12;

      let unitOfRankKey = Object.keys(this.units).find((key) => this.units[key].style.display !== "none" && this.units[key].rank === newRank);
      if (!unitOfRankKey) return;
      this.removeUnit(this.units[unitOfRankKey]);
      setRank(this.hovering, newRank);
      this.deselectAll();
      if (Object.keys(this.removedUnitIds).length >= 40) this.confirmButton.classList.remove("disabled");
    });
  }
  reset() {
    this.state = "setup";
    this.turnText.innerHTML = "";
    this.setupPanel.style.display = "inline-block";
    this.confirmButton.style.display = "block";
    this.confirmButton.classList.add("disabled");
    if (Object.keys(this.removedUnitIds).length >= 40) this.confirmButton.classList.remove("disabled");
    document.querySelectorAll(".disabled-unit").forEach((item) => item.classList.remove("disabled-unit"));
    this.confirmed = false;
    this.selected = null;
    this.hovering = null;
    this.turn = false;
    this.updateConfirmed(0);
    this.deselectAll(true);
  }
  resetBoard() {
    this.space = {};
    this.units = {};
    this.removedUnitIds = {};
    // set spaces onclicks
    for (let i = 0; i < 100; i++) {
      let space = document.getElementById(i);
      space.discovered = false;
      space.enemy = false;
      space.index = i;
      this.spaces[i] = space;
      let lake = i === 42 || i === 43 || i === 46 || i === 47 || i === 52 || i === 53 || i === 56 || i === 57;
      space.lake = lake;
      if (lake) space.style.backgroundColor = "blue";
      else {
        space.onclick = () => this.spaceClicked(i);
        space.onmouseover = () => (this.hovering = space);
        space.onmouseout = () => (this.hovering = null);
      }
      if (i < 40) {
        space.enemy = true;
        setRank(space, -1);
        space.style.color = ENEMY_COLOR;
      } else {
        if (59 < i < 100) space.style.color = PLAYER_COLOR;
        setRank(space, null);
      }
    }
    // set units onclicks
    for (let i = 0; i < 40; i++) {
      let key = `units${i}`;
      let unitElement = document.getElementById(key);
      this.units[key] = unitElement;
      unitElement.enemy = false;
      unitElement.discovered = false;
      setRank(unitElement, unitList[i]);
      unitElement.onclick = () => this.unitClicked(key);
      unitElement.style.display = "flex";
      unitElement.classList.remove("disabled");
    }
  }
  hardReset() {
    this.resetBoard();
    this.reset();
  }
  spaceClicked(key) {
    let clickedSpace = this.spaces[key];
    if (this.selected === clickedSpace) {
      this.deselectAll();
      return;
    }
    // handle setup
    if (this.state === "setup") {
      if (this.selected != null) {
        let selectedRank = this.selected.rank;
        if (selectedRank) {
          // if selected a unit
          if (Object.values(this.units).includes(this.selected)) {
            this.removeUnit(this.selected);
            this.addUnit(clickedSpace.rank);
            if (Object.keys(this.removedUnitIds).length >= 40) this.confirmButton.classList.remove("disabled");
          } else {
            // switch ranks if selected is not unit
            setRank(this.selected, clickedSpace.rank);
          }
          setRank(clickedSpace, selectedRank);
          this.deselectAll();
          return;
        }
      }
      this.deselectAll();
      this.select(clickedSpace);
      //if (this.selected.rank) this.hilightSetupSpaces();
    }
    // game running and my turn
    else if (this.state === "active" && this.turn) {
      if (this.selected !== null) {
        if (clickedSpace.classList.contains("hilighted")) {
          this.socket.emit("move", this.selected.index, clickedSpace.index);
          this.setTurn(false);
          this.deselectAll();
          return;
        }
      }
      if (!clickedSpace.rank || clickedSpace.enemy || clickedSpace.rank === 11 || clickedSpace.rank === 12) return;
      this.deselectAll();
      this.select(clickedSpace);
      this.hilightMoves(clickedSpace, clickedSpace.rank === 2);
    }
  }
  unitClicked(key) {
    if (this.state !== "setup") return;
    let clickedUnit = this.units[key];
    if (this.selected === clickedUnit) {
      this.deselectAll();
      return;
    }
    if (this.state === "setup") {
      this.deselectAll();
      this.select(clickedUnit);
      //this.hilightSetupSpaces();
    }
  }
  handleMove(data) {
    let deadUnit = null;
    let attacker = data.playerNumber === this.playerNumber;
    let rToIndex = !attacker ? 99 - data.toIndex : data.toIndex;
    let rFromIndex = !attacker ? 99 - data.fromIndex : data.fromIndex;
    let isWinner = data.winner === this.playerNumber;
    
    let fromSpace = this.spaces[rFromIndex];
    let toSpace = this.spaces[rToIndex];
    // move
    if (data.type === "move") {
      toSpace.enemy = fromSpace.enemy;
      toSpace.discovered = fromSpace.discovered;
      fromSpace.enemy = false;
      fromSpace.discovered = false;
      setRank(toSpace, fromSpace.rank);
      setRank(fromSpace, null);
      // attack
    } else if (data.type === "attack") {
      if (data.winner !== 0) {
        toSpace.enemy = !isWinner;
        toSpace.discovered = true;
        if (isWinner) deadUnit = this.setUnitActive(data.deadRank);
        if (attacker && isWinner) setRank(toSpace, fromSpace.rank);
        //else if (!attacker && !isWinner) setRank(toSpace, data.aliveRank);
        else setRank(toSpace, data.aliveRank);
      } else {
        // tie
        deadUnit = this.setUnitActive(data.deadRank);
        setRank(toSpace, null);
      }
      
      fromSpace.enemy = false;
      fromSpace.discovered = false;
      setRank(fromSpace, null);
      
      if (data.won) {
        if (attacker) {
          alert("You Win!");
          this.socket.emit("gameEnded");
        } else alert("You Lost");
      }
    }
    if (!attacker) this.setTurn(true);
    this.deselectAll(true);
    fromSpace.classList.add("hilighted2");
    toSpace.classList.add("hilighted2");
    if (deadUnit !== null) deadUnit.classList.add("hilighted2");
  }
  select(item) {
    this.selected = item;
    this.selected.classList.add("selected");
  }
  hilightMoves(space, isScout = false) {
    let index = parseFloat(space.index);
    let x = index % 10;
    let y = Math.floor(index / 10);
    let possibleMoves = [];
    if (x !== 9) possibleMoves.push(this.spaces[index + 1]);
    if (x !== 0) possibleMoves.push(this.spaces[index - 1]);
    if (y !== 9) possibleMoves.push(this.spaces[index + 10]);
    if (y !== 0) possibleMoves.push(this.spaces[index - 10]);
    possibleMoves.forEach((moveSpace) => {
      if (moveSpace.lake) return;
      if (moveSpace.rank && !moveSpace.enemy) return;
      moveSpace.classList.add("hilighted");
    });
    if (!isScout) return;
    possibleMoves.filter((e) => e.classList.contains("hilighted"));
    possibleMoves.forEach((moveSpace) => {
      let offset = index - moveSpace.index;
      let i = 0;
      while (true) {
        let moveIndex = parseFloat(moveSpace.index);
        let nextSpace = this.spaces[moveIndex - offset * i];
        let nextIndex = parseFloat(nextSpace.index);
        if (nextSpace.lake) return;
        if (nextSpace.rank && !nextSpace.enemy) return;
        nextSpace.classList.add("hilighted");
        let nextSpaceX = nextIndex % 10;
        let nextSpaceY = Math.floor(nextIndex / 10);
        let horizontal = Math.abs(offset) === 1;
        if (horizontal && (nextSpaceX === 0 || nextSpaceX === 9)) return;
        if (!horizontal && (nextSpaceY === 0 || nextSpaceY === 9)) return;
        if (nextSpace.rank && nextSpace.enemy) return;
        i++;
      }
    });
  }
  hilightSetupSpaces() {
    for (let i = 60; i < 100; i++) this.spaces[i].classList.add("hilighted");
  }
  deselectAll(trueDeselect = false) {
    this.selected = null;
    document.querySelectorAll(".selected").forEach((item) => item.classList.remove("selected"));
    document.querySelectorAll(".hilighted").forEach((item) => item.classList.remove("hilighted"));
    if (trueDeselect) document.querySelectorAll(".hilighted2").forEach((item) => item.classList.remove("hilighted2"));
  }
  addUnit(rank, enemy = false) {
    if (!rank) return;
    let id = utils.getObjKey(this.removedUnitIds, rank);
    let unitElement = document.getElementById(id);
    unitElement.style.display = "flex";
    // pretty much setrank stuff
    unitElement.enemy = enemy;
    setRank(unitElement, rank);
    delete this.removedUnitIds[id];
    return unitElement;
  }
  setUnitActive(rank) {
    for (let i = 0; i < 40; i++) {
      if (unitList[i] === rank) {
        let e = document.getElementById(`units${i}`);
        if (e.classList.contains("disabled-unit")) {
          e.classList.remove("disabled-unit");
          return e;
        }
      }
    }
  }
  removeUnit(item) {
    item.style.display = "none";
    this.removedUnitIds[item.id] = item.rank;
  }
  updateConfirmed(confirmed) {
    this.confirmedText.innerHTML = confirmed;
    if (confirmed >= 2) {
      this.state = "active";
      this.setupPanel.style.display = "none";
      this.confirmButton.style.display = "none";
      this.deselectAll();
      this.setTurn(this.playerNumber === 1);
      for (let i = 0; i < 40; i ++) {
        this.addUnit(unitList[i], true).classList.add("disabled-unit");
      }
      return true;
    }
    return false;
  }
  setTurn(turn) {
    this.turn = turn;
    this.turnText.innerHTML = turn ? "Your Turn" : "Opponent's Turn";
  }
  exportLayout() {
    let layout = [];
    for (let i = 60; i < 100; i++) {
      layout.push(this.spaces[i]);
    }
    return layout;
  }
}

function setRank(item, rank) {
  item.rank = rank;
  item.classList.remove("unknown");
  if (!rank) {
    item.innerHTML = "";
    return;
  }
  item.style.color = item.enemy ? ENEMY_COLOR : PLAYER_COLOR;
  item.innerHTML = rank === -1 ? "?" : rank === 1 ? "S" : rank <= 10 ? rank : rank === 11 ? "" : "";
  if (rank !== - 1) item.innerHTML += `<img src='/assets/piece${rank}.png' class='fill-image ${item.enemy ? "enemy" : "unit"}-colorize'></img>`;
  else item.classList.add("unknown");
  if (!item.enemy && item.discovered) item.innerHTML += `<img src=/assets/eye.png class="discovered-unit-icon unit-colorize"></img>`
}

function updateCSS(player, enemy) {
  r.style.setProperty("--player-color", player);
  r.style.setProperty("--enemy-color", enemy);
  r.style.setProperty("--player-filter", getFilter(player));
  r.style.setProperty("--enemy-filter", getFilter(enemy));
}
