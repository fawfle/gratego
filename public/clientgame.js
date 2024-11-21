import * as utils from "./clientutils.js";
import { getFilter } from "./filter.js";
import Unit from "./unit.js";
import { addToChat } from "./index.js";

const r = document.querySelector(':root');
let PLAYER_COLOR = "rgb(0,0,240)";
let ENEMY_COLOR = "rgb(240, 0, 0)";
updateCSS(PLAYER_COLOR, ENEMY_COLOR);

// look up table for units
let unitList = [12, 11, 11, 11, 11, 11, 11, 10, 9, 8, 8, 7, 7, 7, 6, 6, 6, 6, 5, 5, 5, 5, 4, 4, 4, 4, 3, 3, 3, 3, 3, 2, 2, 2, 2, 2, 2, 2, 2, 1];

export class GameHandler {
  constructor(socket) {
    this.socket = socket;
    this.spaces = {};
    this.availableUnits = {};
    this.unavailableUnitIds = {};
    this.setupPanel = document.getElementById("setupPanel");
    this.turnText = document.getElementById("turnText");
    this.confirmButton = document.getElementById("confirmBoard");
    this.confirmedText = document.getElementById("confirmed");
    
    // gives elements SetUnit
    for (let i = 0; i < 100; i++) { let space = document.getElementById(i); space.setUnit = (unit) => setUnit(space, unit); }
    for (let i = 0; i < 40; i++) { let unitSpace = document.getElementById(`units${i}`); unitSpace.setUnit = (unit) => setUnit(unitSpace, unit); }
    
    this.hardReset();
    
     this.confirmButton.onclick = () => {
      if (this.confirmed) return;
      this.state = "waiting";
      this.confirmButton.classList.add("disabled");
      this.socket.emit("confirmBoard", this.exportLayout());
      this.confirmed = true;
      this.deselectAll();
    };
    // keys
    document.addEventListener("keydown", (k) => {
      if (this.hovering === null || this.hovering.unit != null) return;

      let keyRank;
      if (parseFloat(k.key)) {
        if (!(0 <= parseFloat(k.key) <= 9)) return;
        keyRank = parseFloat(k.key);
      }
      if (k.key === "0") keyRank = 10;
      else if (k.key === "s") keyRank = 1;
      else if (k.key === "b") keyRank = 11;
      else if (k.key === "f") keyRank = 12;

      let unitOfRankKey = Object.keys(this.availableUnits).find((key) => this.availableUnits[key].style.display !== "none" && this.availableUnits[key].unit.rank === keyRank);
      if (!unitOfRankKey) return;
      this.removeAvailableUnit(this.availableUnits[unitOfRankKey]);
      this.hovering.setUnit(new Unit(keyRank, false));
      this.deselect();
      if (Object.keys(this.unavailableUnitIds).length >= 40) this.confirmButton.classList.remove("disabled");
    });
  }
  reset() {
    this.state = "setup";
    this.turnText.innerHTML = "";
    this.setupPanel.style.display = "inline-block";
    this.confirmButton.style.display = "block";
    this.confirmButton.classList.add("disabled");
    if (Object.keys(this.unavailableUnitIds).length >= 40) this.confirmButton.classList.remove("disabled");
    document.querySelectorAll(".disabled-unit").forEach((item) => item.classList.remove("disabled-unit"));
    this.confirmed = false;
    this.selected = null;
    this.hovering = null;
    this.turn = false;
    this.updateConfirmed(0);
    this.deselectAll();
  }
  resetBoard() {
    this.space = {};
    this.availableUnits = {};
    this.unavailableUnitIds = {};
    // set spaces onclicks
    for (let i = 0; i < 100; i++) {
      let space = document.getElementById(i);
      space.unit = null;
      space.index = i;
      this.spaces[i] = space;
      let isLake = i === 42 || i === 43 || i === 46 || i === 47 || i === 52 || i === 53 || i === 56 || i === 57;
      space.lake = isLake;
      if (isLake) space.style.backgroundColor = "blue";
      else {
        space.onclick = () => this.spaceClicked(i);
        space.onmouseover = () => (this.hovering = space);
        space.onmouseout = () => (this.hovering = null);
      }
      // set enemy
      if (i < 40) space.setUnit(new Unit(-1, true));
      else space.setUnit(null);
    }
    // set available units onclicks
    for (let i = 0; i < 40; i++) {
      let key = `units${i}`;
      let unitElement = document.getElementById(key);
      this.availableUnits[key] = unitElement;
      unitElement.setUnit(new Unit(unitList[i], false));
      unitElement.onclick = () => this.unitClicked(key);
      unitElement.style.display = "flex";
      unitElement.classList.remove("disabled");
      //unitElement.innerHTML += `<img src=/assets/skull.png class="dead-player-unit-icon unit-colorize"></img>`;
    }
  }
  hardReset() {
    this.resetBoard();
    this.reset();
  }
  spaceClicked(key) {
    let clickedSpace = this.spaces[key];
    if (this.selected === clickedSpace) {
      this.deselect();
      return;
    }
    // handle setup
    if (this.state === "setup") {
      if (this.selected != null && this.selected.unit != null) {
        // use selectedUnit to store it if we change the actual selected unit
        const selectedUnit = this.selected.unit;
        if (Object.values(this.availableUnits).includes(this.selected)) {
          this.removeAvailableUnit(this.selected);
          if (clickedSpace.unit != null) this.addUnit(clickedSpace.unit.rank);
          if (Object.keys(this.unavailableUnitIds).length >= 40) this.confirmButton.classList.remove("disabled");
        } else {
          // switch
          this.selected.setUnit(clickedSpace.unit);
        }
        clickedSpace.setUnit(selectedUnit);
        this.deselect();
        return;
      }
      this.deselect();
      this.select(clickedSpace);
      return;
      //if (this.selected.rank) this.hilightSetupSpaces();
    }
    // game running and my turn
    if (this.state === "active" && this.turn) {
      if (this.selected !== null) {
        if (clickedSpace.classList.contains("hilighted")) {
          this.socket.emit("move", this.selected.index, clickedSpace.index);
          this.setTurn(false);
          this.deselect();
          return;
        }
      }
      if (clickedSpace.unit == null || clickedSpace.unit.isUnmovable()) return;
      this.deselect();
      this.select(clickedSpace);
      this.hilightMoves(clickedSpace, clickedSpace.unit.rank === 2);
    }
  }
  unitClicked(key) {
    if (this.state !== "setup") return;
    let clickedUnit = this.availableUnits[key];
    if (this.selected === clickedUnit) {
      this.deselect();
      return;
    }
    if (this.state === "setup") {
      this.deselect();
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
    
    if (data.type === "move") { // move
      toSpace.setUnit(fromSpace.unit);
      fromSpace.setUnit(null);
    } else if (data.type === "attack") { // attack
      if (data.winner !== 0) {
        if (isWinner) deadUnit = this.setDeadEnemyUnitActive(data.deadRank);
        //else deadUnit = this.setDeadPlayerUnitActive(data.deadRank);
        // set spaces units
        //if (attacker && isWinner) toSpace.setUnit(fromSpace.unit);
        //else {
          let newUnit = new Unit(data.aliveRank, !isWinner);
          newUnit.discovered = true;
          toSpace.setUnit(newUnit);
        //}
      } else { // tie
        deadUnit = this.setDeadEnemyUnitActive(data.deadRank);
        //this.setDeadPlayerUnitActive(data.deadRank);
        
        toSpace.setUnit(null);
      }
      
      fromSpace.setUnit(null);
      
      if (data.won) {
        if (attacker) {
          alert("You Win!");
          this.socket.emit("gameEnded");
        } else alert("You Lost");
      }
    }
    if (!attacker) this.setTurn(true);
    this.deselectAll();
    fromSpace.classList.add("move-hilight-sub");
    toSpace.classList.add("move-hilight");
    if (deadUnit !== null) deadUnit.classList.add("move-hilight"); // highlight what died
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
      if (this.isInvalidMove(moveSpace)) return;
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
        if (this.isInvalidMove(nextSpace)) return;
        nextSpace.classList.add("hilighted");
        let nextSpaceX = nextIndex % 10;
        let nextSpaceY = Math.floor(nextIndex / 10);
        let horizontal = Math.abs(offset) === 1;
        if (horizontal && (nextSpaceX === 0 || nextSpaceX === 9)) return;
        if (!horizontal && (nextSpaceY === 0 || nextSpaceY === 9)) return;
        if (nextSpace.unit != null && nextSpace.unit.enemy) return;
        i++;
      }
    });
  }
  hilightSetupSpaces() {
    for (let i = 60; i < 100; i++) this.spaces[i].classList.add("hilighted");
  }
  deselect() {
    this.selected = null;
    document.querySelectorAll(".selected").forEach((item) => item.classList.remove("selected"));
    document.querySelectorAll(".hilighted").forEach((item) => item.classList.remove("hilighted"));
  }
  deselectAll() {
    this.deselect();
    document.querySelectorAll(".move-hilight").forEach((item) => item.classList.remove("move-hilight"));
    document.querySelectorAll(".move-hilight-sub").forEach((item) => item.classList.remove("move-hilight-sub"));
  }
  addUnit(rank, enemy = false) {
    if (!rank) return;
    let id = utils.getObjKey(this.unavailableUnitIds, rank);
    let unitElement = document.getElementById(id);
    unitElement.style.display = "flex";
    
    unitElement.setUnit(new Unit(rank, enemy));
    delete this.unavailableUnitIds[id];
    return unitElement;
  }
  setDeadEnemyUnitActive(rank) {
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
  setDeadPlayerUnitActive(rank) {
    for (let i = 0; i < 40; i++) {
      if (unitList[i] === rank) {
        let e = document.getElementById(`units${i}`);
        if (!e.innerHTML.contains("dead-player-unit-icon")) {
          e.innerHTML += `<img src=/assets/skull.png class="dead-player-unit-icon unit-colorize"></img>`;
          return e;
        }
      }
    }
  }
  removeAvailableUnit(item) {
    item.style.display = "none";
    this.unavailableUnitIds[item.id] = item.unit.rank;
  }
  isInvalidMove(space) {
    if (space.lake) return true;
    if (space.unit != null && !space.unit.enemy) return true;
    return false;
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
  
  command(command) {
    if (command === "fillBoard") this.fillBoard();
    else addToChat("Error: command " + command + " not found.");
  }
  
  fillBoard() {
    this.deselectAll();
    let i = 99;
    console.log(Object.values(this.unavailableUnitIds));
    for (const unitElement of Object.values(this.availableUnits)) {
      console.log(unitElement.unit);
      console.log(Object.values(this.unavailableUnitIds).includes(unitElement.unit));
      if (Object.values(this.unavailableUnitIds).includes(unitElement.unit)) continue;
      
      let space;
      do {
        space = this.spaces[i];
        i--;
      } while (space.unit != null);
       this.removeAvailableUnit(unitElement);
      space.setUnit(unitElement.unit);
    }
    this.confirmButton.classList.remove("disabled");
  }
}

// meant to be added as function for spaces (unit) => setUnit(space, unit);
function setUnit(space, unit) {
  space.unit = unit;
  space.classList.remove("unknown");
  if (unit === null) {
    space.innerHTML = "";
    return;
  }  
  space.style.color = unit.enemy ? ENEMY_COLOR : PLAYER_COLOR;
  space.innerHTML = unit.rank === -1 ? "?" : unit.rank === 1 ? "S" : unit.rank <= 10 ? unit.rank : unit.rank === 11 ? "" : "";
  if (unit.rank !== - 1) space.innerHTML += `<img src='/assets/piece${unit.rank}.png' class='fill-image ${unit.enemy ? "enemy" : "unit"}-colorize'></img>`;
  else space.classList.add("unknown");
  if (!unit.enemy && unit.discovered) space.innerHTML += `<img src=/assets/eye.png class="discovered-unit-icon unit-colorize"></img>`
}

function updateCSS(player, enemy) {
  r.style.setProperty("--player-color", player);
  r.style.setProperty("--enemy-color", enemy);
  r.style.setProperty("--player-filter", getFilter(player));
  r.style.setProperty("--enemy-filter", getFilter(enemy));
}