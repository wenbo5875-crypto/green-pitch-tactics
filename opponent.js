'use strict';

function opponentSettings(board = data.board) {
  if (!board.opponent || !Object.hasOwn(formations, board.opponent.formation)) {
    board.opponent = {formation: '4-4-2', visible: true, positions: {}};
  }
  if (!board.opponent.positions) board.opponent.positions = {};
  if (typeof board.opponent.visible !== 'boolean') board.opponent.visible = true;
  return board.opponent;
}

function opponentSlots(board = data.board) {
  const opponent = opponentSettings(board);
  return slots(opponent.formation).map((slot, index) => {
    const custom = opponent.positions[index];
    return {...slot, x: custom ? custom.x : 100-slot.x, y: custom ? custom.y : 100-slot.y};
  });
}

function opponentControls() {
  const opponent = opponentSettings();
  return '<div class="opponent-controls"><div class="field"><label for="opponent-formation">对手阵型</label>' +
    '<select id="opponent-formation">' + Object.keys(formations).map(formation =>
      '<option ' + (formation === opponent.formation ? 'selected' : '') + '>' + formation + '</option>'
    ).join('') + '</select></div><div class="row">' +
    '<label class="opponent-toggle"><input type="checkbox" id="show-opponent" ' +
    (opponent.visible ? 'checked' : '') + '> 显示对手</label>' +
    '<button type="button" class="ghost" data-draw-mode="opponent">调整对手站位</button>' +
    '<button type="button" class="ghost" data-action="reset-opponent">重置对手</button></div>' +
    '<p class="subtle"><span class="legend-home"></span> 我方进攻 ↑　<span class="legend-away"></span> 对手进攻 ↓</p></div>';
}

function opponentTokens() {
  const opponent = opponentSettings();
  if (!opponent.visible) return '';
  return opponentSlots().map((slot,index) =>
    '<span class="opponent-token" data-opponent-slot="' + index + '" style="left:' + slot.x +
    '%;top:' + slot.y + '%" aria-label="对手 ' + esc(roles[slot.role]) + '">' + (index+1) + '</span>'
  ).join('');
}

function bindOpponent() {
  if (drawingMode !== 'opponent') return;
  const pitch = $('#pitch');
  pitch.classList.add('opponent-editing');
  pitch.querySelectorAll('.opponent-token').forEach(token => {
    let pointer = null;
    token.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      event.preventDefault();
      pointer = event.pointerId;
      token.setPointerCapture(pointer);
    });
    token.addEventListener('pointermove', event => {
      if (pointer !== event.pointerId) return;
      const rect = pitch.getBoundingClientRect();
      const x = clamp((event.clientX-rect.left)/rect.width*100, 3, 97);
      const y = clamp((event.clientY-rect.top)/rect.height*100, 3, 97);
      opponentSettings().positions[token.dataset.opponentSlot] = {x,y};
      token.style.left = x + '%';
      token.style.top = y + '%';
    });
    const finish = event => {
      if (pointer !== event.pointerId) return;
      pointer = null;
      persist();
      render();
    };
    token.addEventListener('pointerup', finish);
    token.addEventListener('pointercancel', finish);
  });
}

function opponentAdvice() {
  const opponent = opponentSettings();
  const rows = formations[opponent.formation];
  const defenders = rows[1].length;
  const midfielders = rows.slice(2,-1).reduce((count,row)=>count+row.length,0);
  const advice = [];
  if (defenders === 3) advice.push('对手三后卫，尝试拉开两翼，观察翼卫身后的空间。');
  if (defenders === 5) advice.push('对手五后卫，注意中路密度，可通过转移和边路接应拉开防线。');
  if (defenders === 4) advice.push('对手四后卫，可用边锋内切和中锋牵制制造边后卫与中卫之间的接应点。');
  if (midfielders >= 5) advice.push('对手中场人数较多，注意接应距离，可尝试长传转移或快速反击。');
  const moved = Object.keys(opponent.positions).length;
  if (moved) advice.push('已调整 ' + moved + ' 名对手站位，推荐会参考当前防线位置。');
  const backLine = opponentSlots().filter(slot=>family(slot.role)==='d');
  const leftGap = Math.min(...backLine.map(slot=>Math.hypot(slot.x-20,slot.y-20)));
  const rightGap = Math.min(...backLine.map(slot=>Math.hypot(slot.x-80,slot.y-20)));
  if (Math.abs(leftGap-rightGap)>5) {
    advice.push('按当前站位，我方' + (leftGap>rightGap?'左':'右') + '侧前场接应空间较大，可尝试从该侧推进。');
  }
  return advice;
}

function opponentAdjustment(formation, style) {
  const opposition = opponentSlots();
  const defenders = opposition.filter(slot => family(slot.role) === 'd');
  const attackers = slots(formation).filter(slot => family(slot.role) === 'a');
  const midfield = formations[formation].slice(2,-1).reduce((n,row)=>n+row.length,0);
  const oppRows = formations[opponentSettings().formation];
  const oppMidfield = oppRows.slice(2,-1).reduce((n,row)=>n+row.length,0);
  const space = attackers.length ? attackers.reduce((sum,attacker) => {
    const nearest = Math.min(...defenders.map(defender => Math.hypot(attacker.x-defender.x,attacker.y-defender.y)));
    return sum + Math.min(25,nearest);
  },0)/attackers.length : 0;
  const midfieldBalance = clamp(midfield-oppMidfield,-2,2);
  const defendersCount = oppRows[1].length;
  const averageDepth = defenders.reduce((sum,slot)=>sum+slot.y,0)/defenders.length;
  let styleFit = 0;
  if (defendersCount === 3 && ['possession','counter'].includes(style)) styleFit += 1;
  if (defendersCount === 5 && style === 'possession') styleFit += 1.2;
  if (oppMidfield >= 5 && style === 'counter') styleFit += 1.4;
  if (averageDepth > 43 && style === 'counter') styleFit += 1.5;
  return clamp((space-12)*.15 + midfieldBalance*.8 + styleFit, -4, 4);
}
