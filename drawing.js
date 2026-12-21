'use strict';

let drawingMode = 'move';
let drawingSlot = 9;
let playbackFrame = null;
let drawingDraft = null;

const drawingLabels = {
  position: '调整站位',
  move: '移动路线',
  zone: '跑位区域',
  cover: '补位路线',
  pass: '出球路线',
  opponent: '调整对手'
};

function slotPosition(index) {
  return data.board.positions[index] || slots(data.board.formation)[index];
}

function plannedPosition(index) {
  const routes = data.board.routes || [];
  for (let i = routes.length-1; i >= 0; i--) {
    const route = routes[i];
    if (route.slot === index && (route.type === 'move' || route.type === 'cover') && route.points.length) {
      return route.points[route.points.length-1];
    }
  }
  return slotPosition(index);
}

function drawingControls() {
  const choices = slots(data.board.formation).map((slot, index) => {
    const player = data.players.find(p => p.id === data.board.lineup[index]);
    return '<option value="' + index + '" ' + (index === drawingSlot ? 'selected' : '') + '>' +
      esc((player ? player.name : '空位') + ' · ' + roles[slot.role]) + '</option>';
  }).join('');
  return '<div class="drawing-tools"><div class="drawing-tabs" role="group" aria-label="绘制工具">' +
    Object.entries(drawingLabels).filter(([key]) => key !== 'opponent').map(([key, label]) =>
      '<button type="button" data-draw-mode="' + key + '" aria-pressed="' + (drawingMode === key) + '">' + label + '</button>'
    ).join('') + '</div>' +
    (drawingMode === 'opponent' ? '<p class="subtle">拖动红色球员调整对手站位。</p>' :
      drawingMode === 'position' ? '<p class="subtle">拖动球员调整站位，点击球员更换人员。</p>' :
      '<div class="field"><label for="drawing-slot">' + (drawingMode === 'pass' ? '出球队员' : '执行球员') + '</label><select id="drawing-slot">' + choices +
      '</select></div><p class="subtle" id="drawing-help">' + drawingInstruction() + '</p>' +
      '<div class="row"><button type="button" class="primary" data-action="finish-draft" disabled>完成标注</button>' +
      '<button type="button" class="ghost" data-action="cancel-draft" disabled>取消绘制</button>' +
      '<button type="button" class="ghost" data-action="undo-route" ' +
      (!(data.board.routes || []).length ? 'disabled' : '') + '>撤销上一条</button></div>') + '</div>';
}

function drawingInstruction() {
  if (drawingMode === 'zone') return '在球场拖出区域，或依次点击区域的两个角。';
  if (drawingMode === 'cover') return '选择补位球员，在球场拖向补位位置，或点击目标后完成标注。';
  if (drawingMode === 'pass') return '选择出球队员，再点击接球队员或拖向传球落点。';
  return '选择球员，拖向下一点或点击落点。重复拖动可连续转向，最后点完成标注。';
}

function routeMarkup(route) {
  const color = {move: '#d5ff83', zone: '#89d8ff', cover: '#ffcf78', pass: '#ff9ecf'}[route.type];
  if (!color || !Array.isArray(route.points)) return '';
  const points = route.points.filter(p => Number.isFinite(p.x) && Number.isFinite(p.y));
  if (!points.length) return '';
  if (route.type === 'zone') {
    const a = points[0], b = points[points.length - 1];
    return '<rect x="' + Math.min(a.x,b.x) + '" y="' + Math.min(a.y,b.y) +
      '" width="' + Math.abs(a.x-b.x) + '" height="' + Math.abs(a.y-b.y) +
      '" fill="' + color + '" fill-opacity=".28" stroke="' + color +
      '" stroke-width=".8" stroke-dasharray="1.5 1"/>';
  }
  const arrows = [];
  for (let i=1;i<points.length;i++) {
    if (!route.segmented && i !== points.length-1) continue;
    const end = points[i], previous = points[i-1];
    if (Math.hypot(end.x-previous.x,end.y-previous.y) < .2) continue;
    const angle = Math.atan2(end.y-previous.y,end.x-previous.x);
    const wings = [-.55,.55].map(offset => ({
      x: end.x-3*Math.cos(angle+offset), y: end.y-3*Math.sin(angle+offset)
    }));
    arrows.push('<polygon points="' + end.x + ',' + end.y + ' ' +
      wings.map(p=>p.x+','+p.y).join(' ') + '" fill="' + color + '"/>');
  }
  return '<polyline points="' + points.map(p => p.x + ',' + p.y).join(' ') +
    '" fill="none" stroke="' + color + '" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"' +
    (route.type === 'cover' || route.type === 'pass' ? ' stroke-dasharray="2 1.3"' : '') + '/>' +
    arrows.join('');
}

function drawingOverlay() {
  const firstPass = (data.board.routes || []).find(route => route.type === 'pass' && route.points.length);
  const ball = firstPass ? slotPosition(firstPass.slot) : null;
  return '<svg id="routes-layer" class="routes-layer" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' +
    (data.board.routes || []).map(routeMarkup).join('') + '</svg>' +
    '<span id="tactic-ball" class="tactic-ball" ' +
    (ball ? 'style="left:' + ball.x + '%;top:' + ball.y + '%"' : 'hidden') + ' aria-label="足球">⚽</span>';
}

function drawingList() {
  const routes = data.board.routes || [];
  return '<div class="row">' +
    (['move','cover'].includes(drawingMode) ? '<button class="primary" data-action="finish-draft" ' +
      (!drawingDraft || drawingDraft.points.length<2 ? 'disabled' : '') + '>完成标注</button>' : '') +
    '<button class="ghost" data-action="play-routes" ' + (!routes.length ? 'disabled' : '') +
    '>预览跑位</button></div><div class="list route-list">' + routes.map((route,index) => {
      const player = data.players.find(p => p.id === data.board.lineup[route.slot]);
      return '<div class="item row"><span style="flex:1">' + esc(drawingLabels[route.type] || '') +
        ' · ' + esc(player ? player.name : '空位') + '</span><button class="ghost" data-remove-route="' +
        index + '">删除</button></div>';
    }).join('') + '</div>';
}

function refreshDrawing() {
  const layer = $('#routes-layer');
  if (!layer) return;
  layer.innerHTML = (data.board.routes || []).map(routeMarkup).join('') +
    (drawingDraft ? routeMarkup(drawingDraft) : '');
  document.querySelectorAll('#pitch .token').forEach((token,index) =>
    token.classList.toggle('drawing-selected', drawingMode !== 'position' && index === drawingSlot));
  const finish = document.querySelectorAll('[data-action="finish-draft"]');
  const cancel = document.querySelector('[data-action="cancel-draft"]');
  const canFinish = drawingDraft && drawingDraft.points.length >= 2 &&
    drawingDraft.points.slice(1).some((p,i)=>Math.hypot(p.x-drawingDraft.points[i].x,p.y-drawingDraft.points[i].y)>=2);
  finish.forEach(button=>button.disabled=!canFinish);
  if (cancel) cancel.disabled = !drawingDraft;
  if ($('#drawing-help')) $('#drawing-help').textContent = drawingDraft ?
    '正在绘制。继续点击添加点，或点击完成标注。' : drawingInstruction();
}

function finishDrawing() {
  if (!drawingDraft || drawingDraft.points.length < 2) return;
  if (!drawingDraft.points.slice(1).some((p,i)=>Math.hypot(p.x-drawingDraft.points[i].x,p.y-drawingDraft.points[i].y)>=2)) return;
  data.board.routes = [...(data.board.routes || []), drawingDraft];
  drawingDraft = null;
  persist();
  render();
  toast('跑位标注已保存');
}

function cancelDrawing() {
  drawingDraft = null;
  refreshDrawing();
}

function bindDrawing() {
  const pitch = $('#pitch');
  if (drawingMode === 'position' || drawingMode === 'opponent') return;
  pitch.classList.add('drawing-active');
  refreshDrawing();
  let gesture = null;
  const point = event => {
    const rect = pitch.getBoundingClientRect();
    return {x: clamp((event.clientX-rect.left)/rect.width*100, 2, 98),
      y: clamp((event.clientY-rect.top)/rect.height*100, 2, 98)};
  };
  const nearestSlot = (p, planned = false) => {
    let found = -1, distance = 7;
    slots(data.board.formation).forEach((_, index) => {
      const pos = planned ? plannedPosition(index) : slotPosition(index);
      const d = Math.hypot(p.x-pos.x, p.y-pos.y);
      if (d < distance) { found = index; distance = d; }
    });
    return found;
  };
  pitch.addEventListener('pointerdown', event => {
    if (event.button !== 0 || gesture) return;
    event.preventDefault();
    const p = point(event);
    gesture = {id: event.pointerId, start: p, dragged: false, hadDraft: !!drawingDraft};
    try { pitch.setPointerCapture(event.pointerId); } catch (_) {}
    if (drawingMode === 'pass') {
      drawingDraft = {type:'pass', slot:drawingSlot, points:[plannedPosition(drawingSlot),p]};
      refreshDrawing();
      return;
    }
    if (!drawingDraft) {
      const nearby = nearestSlot(p);
      gesture.selecting = nearby >= 0 && drawingMode !== 'zone';
      if (gesture.selecting) {
        drawingSlot = nearby;
        if ($('#drawing-slot')) $('#drawing-slot').value = String(nearby);
      }
      if (drawingMode === 'zone') drawingDraft = {type: 'zone', slot: drawingSlot, points: [p]};
      else drawingDraft = {type: drawingMode, slot: drawingSlot, segmented:true, points: [plannedPosition(drawingSlot)]};
    }
    gesture.baseCount = drawingDraft.points.length;
    refreshDrawing();
  });
  pitch.addEventListener('pointermove', event => {
    if (!gesture || gesture.id !== event.pointerId || !drawingDraft) return;
    const p = point(event);
    if (Math.hypot(p.x-gesture.start.x,p.y-gesture.start.y) > 2) gesture.dragged = true;
    if (!gesture.dragged) return;
    if (drawingDraft.type === 'zone' || drawingDraft.type === 'pass') drawingDraft.points = [drawingDraft.points[0],p];
    else if (drawingDraft.type === 'move' || drawingDraft.type === 'cover') {
      drawingDraft.points = [...drawingDraft.points.slice(0,gesture.baseCount || 1),p];
    }
    refreshDrawing();
  });
  pitch.addEventListener('pointerup', event => {
    if (!gesture || gesture.id !== event.pointerId || !drawingDraft) return;
    const current = gesture;
    gesture = null;
    const p = point(event);
    if (drawingDraft.type === 'pass') {
      const target = nearestSlot(p, true);
      if (target === drawingSlot) { cancelDrawing(); return; }
      drawingDraft.targetSlot = target >= 0 ? target : null;
      drawingDraft.points = [plannedPosition(drawingSlot), target >= 0 ? plannedPosition(target) : p];
      if (Math.hypot(drawingDraft.points[0].x-drawingDraft.points[1].x,
        drawingDraft.points[0].y-drawingDraft.points[1].y) < 2) { cancelDrawing(); return; }
      finishDrawing();
      return;
    }
    if (!current.dragged && current.selecting && !current.hadDraft) {
      cancelDrawing();
      return;
    }
    if (drawingDraft.type === 'zone') {
      if (drawingDraft.points.length === 1 && !current.hadDraft && !current.dragged) return;
      drawingDraft.points = [drawingDraft.points[0],p];
      finishDrawing();
      return;
    }
    const last = drawingDraft.points[drawingDraft.points.length-1];
    if (current.dragged) drawingDraft.points = [...drawingDraft.points.slice(0,current.baseCount || 1),p];
    else if (Math.hypot(p.x-last.x,p.y-last.y) > .4) drawingDraft.points.push(p);
    refreshDrawing();
    refreshDrawing();
  });
  pitch.addEventListener('pointercancel', () => { gesture = null; cancelDrawing(); });
}

function stopPlayback() {
  if (playbackFrame !== null) cancelAnimationFrame(playbackFrame);
  playbackFrame = null;
}

function playRoutes() {
  stopPlayback();
  const routes = (data.board.routes || []).filter(route => ['move','cover','pass'].includes(route.type));
  if (!routes.length) { toast('请先绘制移动、补位或出球路线'); return; }
  const start = performance.now();
  const tokens = Array.from(document.querySelectorAll('#pitch .token'));
  const initial = tokens.map((_, index) => ({...slotPosition(index)}));
  const ball = $('#tactic-ball');
  const stages = [];
  for (const route of routes) {
    const previous = stages[stages.length-1];
    if (route.type !== 'pass' && previous && previous.type === 'run' &&
        !previous.routes.some(item=>item.slot===route.slot)) {
      previous.routes.push(route);
    } else {
      stages.push({type:route.type === 'pass' ? 'pass' : 'run',
        duration:route.type === 'pass' ? 900 : 2200, routes:[route]});
    }
  }
  const total = stages.reduce((sum,stage)=>sum+stage.duration,0);
  const firstPass = routes.find(route => route.type === 'pass');
  const place = (element,p) => {
    if (!element || !p) return;
    element.style.left = p.x + '%';
    element.style.top = p.y + '%';
  };
  const interpolate = (a,b,t) => ({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
  const along = (points,t) => {
    const lengths = points.slice(1).map((p,i) => Math.hypot(p.x-points[i].x,p.y-points[i].y));
    let remaining = lengths.reduce((a,b)=>a+b,0)*t;
    for (let i=0;i<lengths.length;i++) {
      if (remaining <= lengths[i] && lengths[i] > 0) return interpolate(points[i],points[i+1],remaining/lengths[i]);
      remaining -= lengths[i];
    }
    return points[points.length-1];
  };
  const frame = now => {
    let elapsed = Math.min(total, Math.max(0,now-start));
    const positions = initial.map(p=>({...p}));
    let owner = firstPass ? firstPass.slot : null;
    let ballPosition = null;
    for (const stage of stages) {
      const span = stage.duration;
      const progress = Math.min(1,elapsed/span);
      if (stage.type === 'pass') {
        const route = stage.routes[0];
        const from = positions[route.slot] || route.points[0];
        const to = Number.isInteger(route.targetSlot) && positions[route.targetSlot]
          ? positions[route.targetSlot] : route.points[route.points.length-1];
        ballPosition = interpolate(from,to,progress);
        if (progress === 1) {
          owner = Number.isInteger(route.targetSlot) ? route.targetSlot : null;
        }
      } else {
        for (const route of stage.routes) {
          if (positions[route.slot] && route.points.length) positions[route.slot] = along(route.points,progress);
        }
        ballPosition = owner === null ? ballPosition : positions[owner];
      }
      if (elapsed < span) break;
      elapsed -= span;
      ballPosition = owner === null ? ballPosition : positions[owner];
    }
    positions.forEach((p,i)=>place(tokens[i],p));
    if (ball && firstPass) {
      ball.hidden = false;
      place(ball,ballPosition || positions[owner]);
    }
    if (now-start < total && document.querySelector('#pitch')) playbackFrame = requestAnimationFrame(frame);
    else {
      tokens.forEach((token,index) => place(token,initial[index]));
      if (ball && firstPass) place(ball,initial[firstPass.slot]);
      playbackFrame = null;
    }
  };
  playbackFrame = requestAnimationFrame(frame);
}
