// StateMachine.js — 小さな汎用状態機械（「今どの状態か」と遷移だけを担当）
// 状態の定義: { enter(owner), exit(owner), update(owner, dt) }。数値は持たない。
export class StateMachine {
  constructor(owner, states, initial) {
    this.owner = owner;
    this.states = states;
    this.currentName = null;
    this.timeInState = 0; // 現在の状態に入ってからの経過秒
    if (initial) this.change(initial);
  }

  change(name) {
    if (!this.states[name]) return;
    const prev = this.currentName ? this.states[this.currentName] : null;
    if (prev && prev.exit) prev.exit(this.owner);
    this.currentName = name;
    this.timeInState = 0;
    const next = this.states[name];
    if (next.enter) next.enter(this.owner);
  }

  update(dt) {
    if (!this.currentName) return;
    this.timeInState += dt;
    const s = this.states[this.currentName];
    if (s.update) s.update(this.owner, dt);
  }

  is(name) { return this.currentName === name; }
  isAny(names) { return names.includes(this.currentName); }
}
export default StateMachine;
