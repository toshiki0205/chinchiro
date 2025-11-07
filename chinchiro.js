const d1 = document.getElementById('d1'); const d2 = document.getElementById('d2'); const d3 = document.getElementById('d3');
const ctx1 = d1.getContext('2d'); const ctx2 = d2.getContext('2d'); const ctx3 = d3.getContext('2d');
const resultEl = document.getElementById('result');
const coinsEl = document.getElementById('coins'); const betEl = document.getElementById('bet');
const betPlus = document.getElementById('betPlus'); const betMinus = document.getElementById('betMinus'); const rollBtn = document.getElementById('roll');

const addPlayerBtn = document.getElementById('addPlayer');
const playersListEl = document.getElementById('playersList');
const playerNameEl = document.getElementById('playerName');

// players: { id, name, coins, bet }
let players = [];
let currentPlayerId = null;

function createPlayer(name = `Player ${players.length+1}`){
  return { id: Date.now() + Math.random(), name, coins:100, bet:10 };
}

function ensureDefaultPlayer(){
  if(players.length===0){ const p = createPlayer('Player 1'); players.push(p); currentPlayerId = p.id; }
}

ensureDefaultPlayer();

function getCurrentPlayer(){ return players.find(p=>p.id===currentPlayerId) || players[0]; }

function renderPlayers(){
  playersListEl.innerHTML='';
  players.forEach(p=>{
    const btn = document.createElement('button'); btn.className='playerItem' + (p.id===currentPlayerId? ' active':'');
    btn.textContent = p.name + ` (${p.coins})`;
    btn.addEventListener('click', ()=>{ currentPlayerId = p.id; updateHUD(); renderPlayers(); });
    const remove = document.createElement('button'); remove.className='playerRemove'; remove.textContent='✕';
    remove.addEventListener('click', (e)=>{ e.stopPropagation(); removePlayer(p.id); });
    btn.appendChild(remove);
    playersListEl.appendChild(btn);
  });
  playerNameEl.textContent = getCurrentPlayer().name;
}

function addPlayer(){ const p = createPlayer(`Player ${players.length+1}`); players.push(p); currentPlayerId = p.id; renderPlayers(); updateHUD(); }

function removePlayer(id){ if(players.length<=1) return; players = players.filter(p=>p.id!==id); if(currentPlayerId===id) currentPlayerId = players[0].id; renderPlayers(); updateHUD(); }

function updateHUD(){ const cur = getCurrentPlayer(); coinsEl.textContent = cur.coins; betEl.textContent = cur.bet; playerNameEl.textContent = cur.name; }

// initial render
renderPlayers(); updateHUD();

function drawDie(ctx, val){
  const w = ctx.canvas.width, h = ctx.canvas.height; ctx.clearRect(0,0,w,h);
  ctx.fillStyle = '#ffd24d'; ctx.strokeStyle = '#000'; ctx.lineWidth = 4; ctx.beginPath(); roundRect(ctx,8,8,w-16,h-16,12); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#111'; const s = Math.min(w,h)/6; // pips
  const drawP=(x,y)=>{ ctx.beginPath(); ctx.arc(x,y,s,0,Math.PI*2); ctx.fill(); }
  if(!val) return;
  const cx=w/2, cy=h/2;
  if(val===1) drawP(cx,cy);
  if(val===2){ drawP(w*0.28,h*0.28); drawP(w*0.72,h*0.72); }
  if(val===3){ drawP(w*0.28,h*0.28); drawP(cx,cy); drawP(w*0.72,h*0.72); }
  if(val===4){ drawP(w*0.28,h*0.28); drawP(w*0.28,h*0.72); drawP(w*0.72,h*0.28); drawP(w*0.72,h*0.72); }
  if(val===5){ drawP(w*0.28,h*0.28); drawP(w*0.28,h*0.72); drawP(cx,cy); drawP(w*0.72,h*0.28); drawP(w*0.72,h*0.72); }
  if(val===6){ drawP(w*0.28,h*0.25); drawP(w*0.28,h*0.5); drawP(w*0.28,h*0.75); drawP(w*0.72,h*0.25); drawP(w*0.72,h*0.5); drawP(w*0.72,h*0.75); }
}

function roundRect(ctx,x,y,w,h,r){ ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); }

function rollAnimation(toVal, ctx, duration=700){
  return new Promise(resolve=>{
    const start = performance.now();
    function frame(now){
      const t = Math.min(1, (now-start)/duration);
      const interim = 1 + Math.floor(t*20) % 6 + 1; // random-looking
      drawDie(ctx, interim);
      if(t<1) requestAnimationFrame(frame); else { drawDie(ctx,toVal); resolve(); }
    }
    requestAnimationFrame(frame);
  });
}

function evaluate(a,b,c){
  const arr=[a,b,c].sort((x,y)=>x-y);
  // ピンゾロ: 1-1-1 (最高、5倍)
  if(a===1 && b===1 && c===1) return {kind:'pinzoro', label:'ピンゾロ', payout:5, immediate:true};
  // ゾロ目: 三つ揃い（1以外） => 3倍（note: pinzoro already handled）
  if(a===b && b===c) return {kind:'triple', label:'ゾロ目', payout:3, immediate:true};
  // シゴロ: 4-5-6 => 2倍、即勝ち
  if(arr[0]===4 && arr[1]===5 && arr[2]===6) return {kind:'shigoro', label:'シゴロ', payout:2, immediate:true};
  // ヒフミ: 1-2-3 => 即負け、2倍払う
  if(arr[0]===1 && arr[1]===2 && arr[2]===3) return {kind:'hifumi', label:'ヒフミ', payout:2, immediate:true, lose:true};
  // ペア: 残りの目がスコア（通常の目）
  if(a===b || a===c || b===c){
    const map={}; [a,b,c].forEach(v=>map[v]=(map[v]||0)+1);
    let leftover=0; for(const k in map) if(map[k]===1) leftover = Number(k);
    return {kind:'pair', label:'通常の目', payout: Math.max(1,leftover), immediate:false};
  }
  // 役無し: 出した分払う（1倍）、即負け扱い
  return {kind:'none', label:'役無し', payout:1, immediate:true, lose:true};
}

async function doRoll(){
  const cur = getCurrentPlayer();
  if(cur.bet<=0 || cur.bet>cur.coins){ resultEl.textContent='正しい賭け金を設定してください'; return; }
  rollBtn.disabled=true; resultEl.textContent='';
  // roll three dice
  const a = 1+Math.floor(Math.random()*6);
  const b = 1+Math.floor(Math.random()*6);
  const c = 1+Math.floor(Math.random()*6);
  await rollAnimation(a, ctx1, 700);
  await rollAnimation(b, ctx2, 700);
  await rollAnimation(c, ctx3, 700);
  const res = evaluate(a,b,c);
  if(res.win){ const gain = cur.bet * res.payout; cur.coins += gain; resultEl.textContent = `勝ち！ ${res.kind} : +${gain}コイン`; }
  else { cur.coins -= cur.bet; resultEl.textContent = `負け… ${res.kind} : -${cur.bet}コイン`; }
  updateHUD(); rollBtn.disabled=false;
}


betPlus.addEventListener('click', ()=>{ const cur = getCurrentPlayer(); cur.bet += 10; cur.bet = Math.min(cur.bet, cur.coins); updateHUD(); });
betMinus.addEventListener('click', ()=>{ const cur = getCurrentPlayer(); cur.bet = Math.max(10, cur.bet-10); updateHUD(); });
rollBtn.addEventListener('click', ()=>{ doRoll(); });

addPlayerBtn.addEventListener('click', ()=>{ addPlayer(); });

// 初期描画
drawDie(ctx1,0); drawDie(ctx2,0); drawDie(ctx3,0);

// --- game flow state ---
const startRoundBtn = document.getElementById('startRound');
const dealerRollBtn = document.getElementById('dealerRoll');
const nextChildBtn = document.getElementById('nextChild');
const confirmDealerBtn = document.getElementById('confirmDealer');
const dealerNameEl = document.getElementById('dealerName');
const currentChildEl = document.getElementById('currentChild');
const settlementLogEl = document.getElementById('settlementLog');

let dealerIndex = 0; // index in players array
let dealerRole = null; // {kind, valueScore} or null
let dealerRollsLeft = 3;
let childIndex = null; // index of current child in players
let phase = 'idle'; // 'idle' | 'dealerChoosing' | 'childTurn' | 'roundOver'
let childResults = []; // accumulate {childIndex, res}

function setDealer(index){ dealerIndex = index % players.length; dealerNameEl.textContent = players[dealerIndex].name; }
setDealer(0);

function roleStrength(roleKind, roleValue=0){
  // Strength ranking based on attached image (higher = stronger)
  if(roleKind==='pinzoro') return 1000;
  if(roleKind==='triple') return 900; // ゾロ目
  if(roleKind==='shigoro') return 800; // シゴロ
  if(roleKind==='pair') return 100 + (roleValue || 0); // leftover adds strength
  if(roleKind==='none') return 10;
  if(roleKind==='hifumi') return -10; // 即負け
  return 0;
}

function evaluateWithDetail(a,b,c){
  const res = evaluate(a,b,c);
  if(res.kind==='pair'){
    const map={}; [a,b,c].forEach(v=>map[v]=(map[v]||0)+1);
    let leftover=0; for(const k in map) if(map[k]===1) leftover = Number(k);
    res.value = leftover;
  } else {
    res.value = null;
  }
  return res;
}

async function dealerRollAction(){
  if(phase!=='dealerChoosing') return;
  if(dealerRollsLeft<=0) return;
  dealerRollsLeft--;
  // roll three dice for dealer
  const a = 1+Math.floor(Math.random()*6);
  const b = 1+Math.floor(Math.random()*6);
  const c = 1+Math.floor(Math.random()*6);
  await rollAnimation(a, ctx1, 500);
  await rollAnimation(b, ctx2, 500);
  await rollAnimation(c, ctx3, 500);
  const res = evaluateWithDetail(a,b,c);
  dealerRole = res;
  resultEl.textContent = `親の役: ${res.label || res.kind}` + (res.value? ` (${res.value})` : '');
  // if role is immediate (ピンゾロ, ゾロ目, シゴロ, ヒフミ) we stop choosing
  if(res.immediate){
    phase='childTurn';
    dealerRollBtn.disabled=true;
    startChildTurn( (dealerIndex+1) % players.length );
  } else {
    // if rolls left 0, proceed to child turns with current role
    if(dealerRollsLeft<=0){ phase='childTurn'; dealerRollBtn.disabled=true; startChildTurn( (dealerIndex+1) % players.length ); }
  }
}

function startRound(){
  if(players.length<2) { resultEl.textContent='プレイヤーを2人以上にしてください'; return; }
  phase='dealerChoosing'; dealerRollsLeft=3; dealerRole=null; dealerRollBtn.disabled=false; childResults = [];
  resultEl.textContent='親が役を決めます（親は3回まで振れます）、全員の出目が揃ったらまとめて決算します。';
  setDealer(dealerIndex);
}

function startChildTurn(startIndex){
  childIndex = startIndex % players.length;
  if(childIndex===dealerIndex) childIndex = (childIndex+1)%players.length; // skip dealer
  currentChildEl.textContent = players[childIndex].name;
  phase='childTurn';
}

async function childRollAction(){
  if(phase!=='childTurn') return;
  if(childIndex===null) return;
  if(childIndex===dealerIndex) return; // shouldn't roll
  const child = players[childIndex];
  // child rolls once
  const a = 1+Math.floor(Math.random()*6);
  const b = 1+Math.floor(Math.random()*6);
  const c = 1+Math.floor(Math.random()*6);
  await rollAnimation(a, ctx1, 500);
  await rollAnimation(b, ctx2, 500);
  await rollAnimation(c, ctx3, 500);
  const res = evaluateWithDetail(a,b,c);
  resultEl.textContent = `${child.name} の出目: ${res.label || res.kind}` + (res.value? ` (${res.value})` : '');
  // record result for later settlement
  childResults.push({ childIndex, res, bet: child.bet, name: child.name });
  updateHUD();
  // advance to next child or finish round
  let next = (childIndex+1) % players.length;
  if(next===dealerIndex) {
    // round finished: compute settlements for all childResults, then rotate dealer
    // compute net changes per player
    const net = new Array(players.length).fill(0);
    const dealer = dealerIndex;
    const dealerStr = roleStrength(dealerRole.kind, dealerRole.value || 0);
    childResults.forEach(entry=>{
      const idx = entry.childIndex;
      const res2 = entry.res;
      const betAmt = entry.bet;
      if(res2.kind==='hifumi'){
        const amt = betAmt * (res2.payout || 1);
        net[idx] -= amt; net[dealer] += amt;
      } else {
        const childStr2 = roleStrength(res2.kind, res2.value || 0);
        if(childStr2>dealerStr){
          const amt = betAmt * (res2.payout || 1);
          net[dealer] -= amt; net[idx] += amt;
        } else if(childStr2===dealerStr){
          // draw: nothing
        } else {
          const amt = betAmt * (res2.payout || 1);
          net[idx] -= amt; net[dealer] += amt;
        }
      }
    });
    // apply transfers (respect available coins when paying)
    const logs = [];
    net.forEach((delta,i)=>{
      if(delta===0) return;
      if(delta>0){ // gain
        players[i].coins += delta;
        logs.push(`${players[i].name} +${delta}`);
      } else { // loss: ensure cannot go below zero (subtract available)
        const loss = Math.min(-delta, players[i].coins);
        players[i].coins -= loss;
        const receiverIdx = net.findIndex((v,idx)=>v>0 && idx!==i) ;
        // distribute losses proportionally isn't implemented; simple: add to dealer if dealer gained
        // add loss to dealer if dealer net positive
        if(players[dealer]) players[dealer].coins += loss;
        logs.push(`${players[i].name} -${loss}`);
      }
    });
  // append to settlement log UI
  const entry = document.createElement('div'); entry.textContent = (new Date()).toLocaleTimeString() + ' — ' + logs.join(', ');
  if(settlementLogEl) settlementLogEl.prepend(entry);
    phase='roundOver';
    dealerIndex = (dealerIndex+1) % players.length;
    setDealer(dealerIndex);
    resultEl.textContent += ' ラウンド終了。決算: ' + logs.join(', ');
    currentChildEl.textContent = '-';
    dealerRollBtn.disabled=true;
  } else {
    childIndex = next;
    if(childIndex===dealerIndex) childIndex = (childIndex+1)%players.length;
    currentChildEl.textContent = players[childIndex].name;
  }
}

function transferCoins(fromIdx, toIdx, amount){
  const from = players[fromIdx]; const to = players[toIdx];
  const pay = Math.min(amount, from.coins);
  from.coins -= pay; to.coins += pay;
}

// wire buttons
startRoundBtn.addEventListener('click', ()=>{ startRound(); });
dealerRollBtn.addEventListener('click', ()=>{ dealerRollAction(); });
nextChildBtn.addEventListener('click', ()=>{ childRollAction(); });

