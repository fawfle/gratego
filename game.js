module.exports.Game = class Game {
  constructor() {
    this.confirmed = 0;
    this.state = {
      pieces: {},
      board: newBoard(10, 10)
    };
  }
  addLayout(piece, playerNumber) {
    piece.forEach((p) => this.setRank(this.toCoords(p.index, playerNumber), p.unit != null ? p.unit.rank : null));
  }
  toCoords(index, playerNumber) {
    let x = index % 10;
    let y = Math.floor(index / 10);
    if (playerNumber === 2) [x, y] = this.reflect(x, y);
    return [x, y];
  }
  setRank([x, y], rank) {
    this.state.board[y][x] = rank;
  }
  reflect(x, y) {
    return [9 - x, 9 - y];
  }
  move(pieceIndex, moveIndex, playerNumber) {
    let otherPlayer = playerNumber === 1 ? 2 : 1;
    let [fromX, fromY] = this.toCoords(pieceIndex, playerNumber);
    let [toX, toY] = this.toCoords(moveIndex, playerNumber);
    let movedPieceRank = this.state.board[fromY][fromX];
    let targetPieceRank = this.state.board[toY][toX];
    this.setRank([fromX, fromY], null);
    // if no attack
    if (targetPieceRank === null) {
      this.setRank([toX, toY], movedPieceRank);
      return { type: "move", fromIndex: pieceIndex, toIndex: moveIndex, playerNumber: playerNumber };
    } else {
      let winner;
      if (movedPieceRank < targetPieceRank) winner = otherPlayer;
      if (movedPieceRank > targetPieceRank) winner = playerNumber;
      if (movedPieceRank === targetPieceRank) winner = 0;
      // spy
      if (movedPieceRank === 1 && targetPieceRank === 10) winner = playerNumber;
      // bomb (11 > everything else)
      if (targetPieceRank === 11 && movedPieceRank === 3) winner = playerNumber;
      // flag
      let wonGame = targetPieceRank === 12;
      if (wonGame) winner = playerNumber;

      let deadRank = winner !== playerNumber ? movedPieceRank : targetPieceRank;
      let aliveRank = winner === playerNumber ? movedPieceRank : targetPieceRank;
      // in case of tie ranks are the same
      if (winner === 0) this.setRank([toX, toY], null);
      else if (winner === playerNumber) this.setRank([toX, toY], movedPieceRank);

      return {
        type: "attack",
        winner: winner,
        aliveRank: aliveRank,
        deadRank: deadRank,
        fromIndex: pieceIndex,
        toIndex: moveIndex,
        playerNumber: playerNumber,
        won: wonGame
      };
    }
  }
};

function newBoard(width, height) {
  let board = [];
  for (let i = 0; i < height; i++) {
    let row = [];
    for (let j = 0; j < width; j++) {
      row.push(null);
    }
    board.push(row);
  }
  return board;
}
