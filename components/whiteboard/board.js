'use strict';
const get = id => document.getElementById(id);
const canvas = get('board');
const ctx = canvas.getContext('2d');
const key = 'surma.whiteboard.' + (new URLSearchParams(location.search).has('demo') ? 'masrur' : 'personal');
let strokes = [], future = [], active = null, pointer = null, erasing = false;
function mode(erase) {
  erasing = erase;
  get('pen').setAttribute('aria-pressed', String(!erase));
  get('eraser').setAttribute('aria-pressed', String(erase));
}
get('pen').onclick = () => mode(false);
get('eraser').onclick = () => mode(true);
get('ink').oninput = () => mode(false);
function mark(stroke, from, to) {
  ctx.strokeStyle = ctx.fillStyle = stroke.ink;
  ctx.lineWidth = stroke.width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (!from) {
    ctx.arc(to[0], to[1], stroke.width / 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.moveTo(...from);
    ctx.lineTo(...to);
    ctx.stroke();
  }
}
function redraw() {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (const stroke of strokes) stroke.points.forEach((pt,i) => mark(stroke,stroke.points[i-1],pt));
  get('undo').disabled = !strokes.length;
  get('redo').disabled = !future.length;
}
try { strokes = JSON.parse(localStorage.getItem(key) || '[]'); redraw(); }
catch { strokes = []; redraw(); get('status').textContent = 'Could not load the saved board.'; }
function point(e) {
  const rect = canvas.getBoundingClientRect();
  return [Math.round((e.clientX-rect.left)*canvas.width/rect.width), Math.round((e.clientY-rect.top)*canvas.height/rect.height)];
}
canvas.onpointerdown = e => {
  if (active || e.button !== 0) return;
  canvas.setPointerCapture(e.pointerId);
  pointer = e.pointerId;
  active = {ink:erasing ? '#ffffff' : get('ink').value, width:Number(get('width').value)*(erasing?3:1), points:[point(e)]};
  strokes.push(active);
  future = [];
  mark(active,null,active.points[0]);
  get('status').textContent = 'Unsaved changes';
  get('undo').disabled = false;
  get('redo').disabled = true;
};
canvas.onpointermove = e => {
  if (!active || pointer !== e.pointerId) return;
  const next = point(e), last = active.points[active.points.length-1];
  if (next[0] === last[0] && next[1] === last[1]) return;
  mark(active,last,next);
  active.points.push(next);
};
canvas.onpointerup = e => { canvas.onpointermove(e); if(pointer===e.pointerId) active=null; };
canvas.onlostpointercapture = canvas.onpointercancel = e => { if(pointer===e.pointerId) active=null; };
function move(source,target) {
  if (active || !source.length) return;
  target.push(source.pop()); redraw(); get('status').textContent = 'Unsaved changes';
}
get('undo').onclick = () => move(strokes,future);
get('redo').onclick = () => move(future,strokes);
get('save').onclick = () => {
  try { localStorage.setItem(key,JSON.stringify(strokes)); get('status').textContent = 'Board saved on this device.'; }
  catch { get('status').textContent = 'Could not save locally. Download a PNG to keep your drawing.'; }
};
get('download').onclick = () => {
  const link = document.createElement('a');
  link.download = 'SURMA-whiteboard.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
};