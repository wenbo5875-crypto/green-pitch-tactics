'use strict';

let drawingMode = 'position';
let drawingSlot = 0;
let playbackFrame = null;

const drawingLabels = {
  position: '调整站位',
  move: '划线移动',
  zone: '区域跑位',
  cover: '补位'
};

function slotPosition(index) {
  return data.board.positions[index] || slots(data.board.formation)[index];
}

function drawingControls() {
  const choices = slots(data.board.formation).map((slot, index) => {
    const player = data.players.find(p => p.id === data.board.lineup[index]);
    return '<option value="' + index + '" ' + (index === drawingSlot ? 'selected' : '') + '>' +
      esc((player ? player.name : '空位') + ' · ' + roles[slot.role]) + '</option>';
  }).join('');
  return '<div class="field"><label for="drawing-mode">战术绘制</label><select id="drawing-mode">' +
    Object.entries(drawingLabels).map(([key, label]) =>
      '<option value="' + key + '" ' + (drawingMode === key ? 'selected' : '') + '>' + label + '</option>'
    ).join('') + '</select></div>' +
    (drawingMode === 'position' ? '' :
      '<div class="field"><label for="drawing-slot">执行球员</label><select id="drawing-slot">' + choices +
      '</select><p class="subtle">' + (drawingMode === 'zone' ? '在球场拖出矩形区域。' :
        drawingMode === 'cover' ? '从球员附近拖向需要补位的位置。' : '从球员附近拖出移动路线。') + '</p></div>');
}

function routeMarkup(route) {
  const colors = {move: '#d5ff83', zone: '#89d8ff', cover: '#ffcf78'};
  const color = colors[route.type];
  if (!color || !Array.isArray(route.points) || !route.points.length) return '';
  const points = route.points.filter(p => Number.isFinite(p.x) && Number.isFinite(p.y));
  if (!points.length) return '';
  if (route.type === 'zone') {
    const a = points[0], b = points[points.length - 1];
    return '<rect x="' + Math.min(a.x,b.x) + '" y="' + Math.min(a.y,b.y) +
      '" width="' + Math.abs(a.x-b.x) + '" height="' + Math.abs(a.y-b.y) +
      '" fill="' + color + '" fill-opacity=".23" stroke="' + color +
      '" stroke-width=".65" stroke-dasharray="1.5 1"/>';
  }
  const end = points[points.length - 1];
  return '<polyline points="' + points.map(p => p.x + ',' + p.y).join(' ') +
    '" fill="none" stroke="' + color + '" stroke-width=".85" stroke-linecap="round" stroke-linejoin="round"' +
    (route.type === 'cover' ? ' stroke-dasharray="2 1.3"' : '') + '/>' +
    '<circle cx="' + end.x + '" cy="' + end.y + '" r="1.3" fill="' + color + '"/>';
}

function drawingOverlay() {
  return '<svg id="routes-layer" class="routes-layer" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' +
    (data.board.routes || []).map(routeMarkup).join('') + '</svg>';
}

function drawingList() {
  const routes = data.board.routes || [];
  return '<div class="row"><button class="ghost" data-action="play-routes" ' + (!routes.length ? 'disabled' : '') +
    '>预览跑位</button></div><div class="list route-list">' + routes.map((route,index) => {
      const player = data.players.find(p => p.id === data.board.lineup[route.slot]);
      return '<div class="item row"><span style="flex:1">' + esc(drawingLabels[route.type] || '') +
        ' · ' + esc(player ? player.name : '空位') + '</span><button class="ghost" data-remove-route="' +
        index + '">删除</button></div>';
    }).join('') + '</div>';
}

function bindDrawing() {
  const pitch = $('#pitch');
  if (drawingMode === 'position') return;
  pitch.classList.add('drawing-active');
  let draft = null;
  const point = event => {
    const rect = pitch.getBoundingClientRect();
    return {x: clamp((event.clientX - rect.left) / rect.width * 100, 2, 98),
      y: clamp((event.clientY - rect.top) / rect.height * 100, 2, 98)};
  };
  const redraw = () => {
    $('#routes-layer').innerHTML = (data.board.routes || []).map(routeMarkup).join('') +
      (draft ? routeMarkup(draft) : '');
  };
  pitch.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    event.preventDefault();
    pitch.setPointerCapture(event.pointerId);
    const p = point(event);
    const start = drawingMode === 'zone' ? p : slotPosition(drawingSlot);
    draft = {type: drawingMode, slot: drawingSlot, points: [start, p]};
    redraw();
  });
  pitch.addEventListener('pointermove', event => {
    if (!draft) return;
    const p = point(event);
    if (draft.type === 'move') {
      const last = draft.points[draft.points.length - 1];
      if (Math.hypot(p.x-last.x, p.y-last.y) >= 0.8 && draft.points.length < 500) draft.points.push(p);
    } else {
      draft.points[1] = p;
    }
    redraw();
  });
  const finish = event => {
    if (!draft) return;
    const first = draft.points[0], last = draft.points[draft.points.length-1];
    if (event.type === 'pointerup' && Math.hypot(first.x-last.x, first.y-last.y) > 2) {
      data.board.routes = [...(data.board.routes || []), draft];
      persist();
      draft = null;
      render();
    } else {
      draft = null;
      redraw();
    }
  };
  pitch.addEventListener('pointerup', finish);
  pitch.addEventListener('pointercancel', finish);
}

function stopPlayback() {
  if (playbackFrame !== null) cancelAnimationFrame(playbackFrame);
  playbackFrame = null;
}

function playRoutes() {
  stopPlayback();
  const routes = (data.board.routes || []).filter(route => route.type !== 'zone');
  if (!routes.length) { toast('请先绘制移动或补位路线'); return; }
  const start = performance.now();
  const tokens = Array.from(document.querySelectorAll('#pitch .token'));
  const initial = tokens.map((_, index) => slotPosition(index));
  const frame = now => {
    const progress = Math.min(1, (now-start)/4000);
    routes.forEach(route => {
      const token = tokens[route.slot];
      if (!token || !route.points.length) return;
      const position = progress * (route.points.length-1);
      const index = Math.floor(position);
      const a = route.points[index], b = route.points[Math.min(index+1, route.points.length-1)];
      const fraction = position-index;
      token.style.left = (a.x+(b.x-a.x)*fraction) + '%';
      token.style.top = (a.y+(b.y-a.y)*fraction) + '%';
    });
    if (progress < 1 && document.querySelector('#pitch')) playbackFrame = requestAnimationFrame(frame);
    else {
      tokens.forEach((token,index) => {
        token.style.left = initial[index].x + '%';
        token.style.top = initial[index].y + '%';
      });
      playbackFrame = null;
    }
  };
  playbackFrame = requestAnimationFrame(frame);
}
