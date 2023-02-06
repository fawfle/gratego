const unmovable = [11, 12];

export default class Unit {
  constructor(rank, enemy) {
    this.rank = rank;
    this.enemy = enemy;
    this.discovered = false;
  }
  
  isUnmovable() {
    return this.enemy || unmovable.includes(this.rank);
  }
}