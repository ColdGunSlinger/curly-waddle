'use strict';

// === CONSTANTS ===
const SUITS = ['spades', 'hearts', 'diamonds', 'clubs'];

const SUIT_SYMBOLS = {
  spades:   '♠',
  hearts:   '♥',
  diamonds: '♦',
  clubs:    '♣'
};

const SUIT_COLORS = {
  spades:   'black',
  hearts:   'red',
  diamonds: 'red',
  clubs:    'black'
};

// Fighters on each face card — opponents Pereira has defeated
const KING_NAMES = {
  spades:   'JIŘÍ',        // Prochazka — UFC 303
  hearts:   'HILL',        // Jamahal Hill — UFC 300
  diamonds: 'ROUNTREE',    // Khalil Rountree — UFC 307
  clubs:    'STRICKLAND'   // Sean Strickland — UFC 276
};

const QUEEN_NAMES = {
  spades:   'PROCHÁZKA',   // Prochazka — UFC 295
  hearts:   'ADESANYA',    // Israel Adesanya — UFC 281
  diamonds: 'BLACHOWICZ',  // Jan Blachowicz — UFC 291
  clubs:    'ANKALAEV'     // Magomed Ankalaev
};

const JACK_NAMES = {
  spades:   'SANTOS',      // Thiago Santos
  hearts:   'MICHAILIDIS', // Andreas Michailidis
  diamonds: 'SILVA',       // Bruno Silva
  clubs:    'MARQUES'      // Danilo Marques
};

function rankLabel(rank) {
  if (rank === 1)  return 'A';
  if (rank === 11) return 'J';
  if (rank === 12) return 'Q';
  if (rank === 13) return 'K';
  return String(rank);
}

// === STATE ===
let state = {
  stock:       null,
  waste:       null,
  foundations: [],
  tableau:     [],
  dragging:    null,
  drawCount:   1,
  moves:       0,
  won:         false
};

// === DECK ===
function createDeck() {
  const cards = [];
  for (const suit of SUITS) {
    for (let rank = 1; rank <= 13; rank++) {
      cards.push({ suit, rank, faceUp: false, id: `${suit}-${rank}` });
    }
  }
  return cards;
}

function shuffleDeck(cards) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

// === DEAL ===
function newGame() {
  clearSelection();
  const toggle = document.getElementById('draw-toggle');
  const drawCount = toggle && toggle.checked ? 3 : 1;
  const deck = shuffleDeck(createDeck());

  // Deal tableau: col i gets i+1 cards, top one face-up
  const tableau = [];
  let idx = 0;
  for (let col = 0; col < 7; col++) {
    const cards = [];
    for (let row = 0; row <= col; row++) {
      const card = deck[idx++];
      card.faceUp = (row === col);
      cards.push(card);
    }
    tableau.push({ type: 'tableau', id: `tableau-${col}`, cards });
  }

  // Remaining 24 cards go to stock, face-down
  const stockCards = deck.slice(idx);
  stockCards.forEach(c => { c.faceUp = false; });

  state = {
    stock:       { type: 'stock', id: 'stock', cards: stockCards },
    waste:       { type: 'waste', id: 'waste', cards: [] },
    foundations: SUITS.map((suit, i) => ({
      type: 'foundation', id: `foundation-${i}`, suit, cards: []
    })),
    tableau,
    dragging:    null,
    drawCount,
    moves:       0,
    won:         false
  };

  hideWinScreen();
  render();
}

// === PILE HELPERS ===
function getPileById(id) {
  if (!id) return null;
  if (id === 'stock')  return state.stock;
  if (id === 'waste')  return state.waste;
  if (id.startsWith('foundation-')) return state.foundations[+id.split('-')[1]];
  if (id.startsWith('tableau-'))    return state.tableau[+id.split('-')[1]];
  return null;
}

function getPileFromElement(el) {
  const pileEl = el ? el.closest('[data-pile-id]') : null;
  return pileEl ? getPileById(pileEl.dataset.pileId) : null;
}

// Returns the card at cardId and all cards above it in pile
function getCardsFromCard(pile, cardId) {
  const idx = pile.cards.findIndex(c => c.id === cardId);
  if (idx === -1) return null;
  return pile.cards.slice(idx);
}

function topCard(pile) {
  return pile.cards.length > 0 ? pile.cards[pile.cards.length - 1] : null;
}

// === VALIDATION ===
function cardColor(card) {
  return SUIT_COLORS[card.suit];
}

function canPlaceOnFoundation(card, foundation) {
  const top = topCard(foundation);
  if (!top) return card.rank === 1 && card.suit === foundation.suit;
  return card.suit === foundation.suit && card.rank === top.rank + 1;
}

function canPlaceOnTableau(card, pile) {
  const top = topCard(pile);
  if (!top) return card.rank === 13;
  return top.faceUp && cardColor(card) !== cardColor(top) && card.rank === top.rank - 1;
}

function isValidMove(cards, targetPile) {
  if (!cards || cards.length === 0 || !targetPile) return false;
  if (targetPile.type === 'foundation') {
    return cards.length === 1 && canPlaceOnFoundation(cards[0], targetPile);
  }
  if (targetPile.type === 'tableau') {
    return canPlaceOnTableau(cards[0], targetPile);
  }
  return false;
}

// === MOVE EXECUTION ===
function moveCards(cards, sourcePile, targetPile) {
  const startIdx = sourcePile.cards.findIndex(c => c.id === cards[0].id);
  if (startIdx === -1) return;

  sourcePile.cards.splice(startIdx);       // remove card(s) from source
  targetPile.cards.push(...cards);          // add to target

  // Flip new top of source pile if it's face-down
  const newTop = topCard(sourcePile);
  if (newTop && !newTop.faceUp) newTop.faceUp = true;

  state.moves++;
  checkWin();
}

function drawFromStock() {
  if (state.stock.cards.length === 0) {
    // Recycle waste back to stock (reversed, face-down)
    state.stock.cards = [...state.waste.cards].reverse();
    state.stock.cards.forEach(c => { c.faceUp = false; });
    state.waste.cards = [];
    return;
  }
  const count = Math.min(state.drawCount, state.stock.cards.length);
  // Draw from top of stock (end of array)
  const drawn = state.stock.cards.splice(-count);
  drawn.forEach(c => { c.faceUp = true; });
  // Push to waste; last element drawn ends up on top (end of waste array)
  state.waste.cards.push(...drawn);
}

function autoMoveToFoundation(card, sourcePile) {
  for (const f of state.foundations) {
    if (canPlaceOnFoundation(card, f)) {
      moveCards([card], sourcePile, f);
      return true;
    }
  }
  return false;
}

function checkWin() {
  if (state.foundations.every(f => f.cards.length === 13)) {
    state.won = true;
    render();
    setTimeout(showWinScreen, 500);
  }
}

// === RENDER ===
function createCardEl(card) {
  const div = document.createElement('div');
  const color = SUIT_COLORS[card.suit];
  div.className = card.faceUp ? `card face-up ${color}` : 'card face-down';
  div.dataset.cardId = card.id;

  if (!card.faceUp) {
    div.innerHTML = '<div class="card-back-inner"></div>';
    return div;
  }

  const sym = SUIT_SYMBOLS[card.suit];
  const rl  = rankLabel(card.rank);
  let center = '';

  if (card.rank === 13) {
    // King — fighter Pereira defeated for a title
    const name = KING_NAMES[card.suit];
    center = `<div class="face-card">
      <span class="fighter-name king-name">${name}</span>
    </div>`;
  } else if (card.rank === 12) {
    // Queen — fighter Pereira defeated in a main event
    const name = QUEEN_NAMES[card.suit];
    center = `<div class="face-card">
      <span class="fighter-name">${name}</span>
    </div>`;
  } else if (card.rank === 11) {
    // Jack — opponent Pereira finished
    const name = JACK_NAMES[card.suit];
    center = `<div class="face-card">
      <span class="fighter-name">${name}</span>
    </div>`;
  } else if (card.rank === 1) {
    // Ace — Poatan ace
    center = `<div class="ace-center">
      <span class="ace-suit">${sym}</span>
      <span class="ace-label">POATAN</span>
    </div>`;
  } else {
    center = `<div class="pip-center">${sym}</div>`;
  }

  div.innerHTML = `
    <div class="card-corner tl">${rl}<br>${sym}</div>
    ${center}
    <div class="card-corner br">${rl}<br>${sym}</div>
  `;

  return div;
}

function renderStock() {
  const el = document.getElementById('stock');
  el.innerHTML = '';
  if (state.stock.cards.length > 0) {
    const card = document.createElement('div');
    card.className = 'card face-down';
    card.innerHTML = '<div class="card-back-inner"></div>';
    el.appendChild(card);
  } else {
    el.innerHTML = '<div class="pile-hint">↺</div>';
  }
}

function renderWaste() {
  const el = document.getElementById('waste');
  el.innerHTML = '';
  el.style.position = 'relative';

  if (state.waste.cards.length === 0) return;

  const cards = state.waste.cards;
  const showCount = state.drawCount === 3 ? Math.min(3, cards.length) : 1;
  const startIdx = cards.length - showCount;

  for (let i = startIdx; i < cards.length; i++) {
    const cardEl = createCardEl(cards[i]);
    const isTop = (i === cards.length - 1);

    if (!isTop) {
      cardEl.style.position = 'absolute';
      cardEl.style.top = '0';
      cardEl.style.left = `${(i - startIdx) * 18}px`;
      cardEl.draggable = false;
      cardEl.style.pointerEvents = 'none';
      cardEl.classList.remove('face-up');
    }

    el.appendChild(cardEl);
  }
}

function renderFoundations() {
  state.foundations.forEach((f, i) => {
    const el = document.getElementById(`foundation-${i}`);
    el.innerHTML = '';
    const top = topCard(f);
    if (top) {
      el.appendChild(createCardEl(top));
    } else {
      el.innerHTML = `<div class="pile-hint">${SUIT_SYMBOLS[f.suit]}</div>`;
    }
  });
}

function renderTableau() {
  state.tableau.forEach((pile, i) => {
    const el = document.getElementById(`tableau-${i}`);
    el.innerHTML = '';
    el.style.position = 'relative';

    if (pile.cards.length === 0) {
      el.style.height = '104px';
      el.innerHTML = '<div class="pile-hint">K</div>';
      return;
    }

    let offset = 0;
    pile.cards.forEach((card, j) => {
      const cardEl = createCardEl(card);
      cardEl.style.position = 'absolute';
      cardEl.style.top  = `${offset}px`;
      cardEl.style.left = '0';
      cardEl.style.right = '0';
      cardEl.style.zIndex = j;
      el.appendChild(cardEl);

      // Advance offset for the next card (except after the last)
      if (j < pile.cards.length - 1) {
        offset += card.faceUp ? 28 : 18;
      }
    });

    // Container height = offset to last card + full card height
    el.style.height = `${offset + 104}px`;
  });
}

function render() {
  renderStock();
  renderWaste();
  renderFoundations();
  renderTableau();
  const mc = document.getElementById('move-count');
  if (mc) mc.textContent = state.moves;
  applySelectionHighlights();
}

function spawnConfetti() {
  const COLORS = ['#FFD700', '#ffffff', '#009C3B', '#e63030', '#FFDF00', '#002776'];
  const count = 32;
  for (let i = 0; i < count; i++) {
    const p = document.createElement('div');
    p.className = 'confetti-piece';
    p.style.background = COLORS[i % COLORS.length];
    // Random outward direction with varied distance
    const angle = (i / count) * 360 + (Math.random() * 20 - 10);
    const dist  = 140 + Math.random() * 220;
    const rad   = angle * Math.PI / 180;
    p.style.setProperty('--tx', `calc(-50% + ${Math.cos(rad) * dist}px)`);
    p.style.setProperty('--ty', `calc(-50% + ${Math.sin(rad) * dist}px)`);
    p.style.setProperty('--rot', `${Math.random() * 540 - 270}deg`);
    p.style.animationDelay = `${Math.random() * 0.25}s`;
    document.body.appendChild(p);
    p.addEventListener('animationend', () => p.remove(), { once: true });
  }
}

function clearConfetti() {
  document.querySelectorAll('.confetti-piece').forEach(p => p.remove());
}

function showWinScreen() {
  const overlay = document.getElementById('win-overlay');
  overlay.classList.remove('hidden');
  document.getElementById('final-moves').textContent = state.moves;
  spawnConfetti();
}

function hideWinScreen() {
  document.getElementById('win-overlay').classList.add('hidden');
  clearConfetti();
}

// === SELECTION (click-to-select fallback) ===
let selected = null; // { cards, sourcePile }

function clearSelection() {
  document.querySelectorAll('.card.selected').forEach(el => el.classList.remove('selected'));
  selected = null;
}

function applySelectionHighlights() {
  if (!selected) return;
  selected.cards.forEach(c => {
    const el = document.querySelector(`.card[data-card-id="${c.id}"]`);
    if (el) el.classList.add('selected');
  });
}

// === MOUSE / TOUCH DRAG ===
let drag = null;
// { cards, sourcePile, ghostEl, offsetX, offsetY, startX, startY, started, cardWidth }
let suppressNextClick = false;

function startDragIfMoved(e) {
  if (!drag || drag.started) return;
  const clientX = e.touches ? e.touches[0].clientX : e.clientX;
  const clientY = e.touches ? e.touches[0].clientY : e.clientY;
  if (Math.abs(clientX - drag.startX) < 6 && Math.abs(clientY - drag.startY) < 6) return;

  drag.started = true;
  clearSelection();

  const ghost = document.createElement('div');
  ghost.className = 'drag-ghost';
  ghost.style.cssText =
    `position:fixed;z-index:1000;pointer-events:none;` +
    `width:${drag.cardWidth}px;height:${104 + (drag.cards.length - 1) * 28}px;opacity:.88;`;
  drag.cards.forEach((c, i) => {
    const el = createCardEl(c);
    Object.assign(el.style, { position: 'absolute', top: `${i * 28}px`, left: '0', width: `${drag.cardWidth}px` });
    ghost.appendChild(el);
  });
  document.body.appendChild(ghost);
  drag.ghostEl = ghost;

  drag.cards.forEach(c => {
    const el = document.querySelector(`.card[data-card-id="${c.id}"]`);
    if (el) el.style.opacity = '0.2';
  });
}

function moveGhost(clientX, clientY) {
  if (!drag || !drag.ghostEl) return;
  drag.ghostEl.style.left = `${clientX - drag.offsetX}px`;
  drag.ghostEl.style.top  = `${clientY - drag.offsetY}px`;

  document.querySelectorAll('.drop-target').forEach(el => el.classList.remove('drop-target'));
  drag.ghostEl.style.visibility = 'hidden';
  const hit = document.elementFromPoint(clientX, clientY);
  drag.ghostEl.style.visibility = '';
  if (hit) {
    const pEl = hit.closest('[data-pile-id]');
    if (pEl) {
      const tp = getPileById(pEl.dataset.pileId);
      if (tp && isValidMove(drag.cards, tp)) pEl.classList.add('drop-target');
    }
  }
}

function dropDrag(clientX, clientY) {
  if (!drag || !drag.started) { drag = null; return; }

  suppressNextClick = true;
  drag.ghostEl.style.visibility = 'hidden';
  const hit = document.elementFromPoint(clientX, clientY);
  drag.ghostEl.style.visibility = '';

  if (hit) {
    const pEl = hit.closest('[data-pile-id]');
    if (pEl) {
      const tp = getPileById(pEl.dataset.pileId);
      if (tp && isValidMove(drag.cards, tp)) moveCards(drag.cards, drag.sourcePile, tp);
    }
  }

  drag.ghostEl.remove();
  document.querySelectorAll('.drop-target').forEach(el => el.classList.remove('drop-target'));
  drag = null;
  render();
}

function handleMouseDown(e) {
  if (e.button !== 0 || state.won) return;
  const cardEl = e.target.closest('.card[data-card-id]');
  if (!cardEl) return;
  const pile = getPileFromElement(cardEl);
  if (!pile || pile.type === 'stock') return;
  const card = pile.cards.find(c => c.id === cardEl.dataset.cardId);
  if (!card || !card.faceUp) return;
  if ((pile.type === 'waste' || pile.type === 'foundation') && card !== topCard(pile)) return;
  const cards = getCardsFromCard(pile, card.id);
  if (!cards || cards.some(c => !c.faceUp)) return;
  const rect = cardEl.getBoundingClientRect();
  drag = { cards, sourcePile: pile, ghostEl: null,
    offsetX: e.clientX - rect.left, offsetY: e.clientY - rect.top,
    startX: e.clientX, startY: e.clientY, started: false, cardWidth: rect.width };
}

function handleMouseMove(e) {
  if (!drag) return;
  startDragIfMoved(e);
  if (drag && drag.started) moveGhost(e.clientX, e.clientY);
}

function handleMouseUp(e) {
  if (!drag) return;
  dropDrag(e.clientX, e.clientY);
}

function handleTouchStart(e) {
  if (state.won) return;
  const t = e.touches[0];
  const cardEl = document.elementFromPoint(t.clientX, t.clientY)?.closest('.card[data-card-id]');
  if (!cardEl) return;
  const pile = getPileFromElement(cardEl);
  if (!pile || pile.type === 'stock') return;
  const card = pile.cards.find(c => c.id === cardEl.dataset.cardId);
  if (!card || !card.faceUp) return;
  if ((pile.type === 'waste' || pile.type === 'foundation') && card !== topCard(pile)) return;
  const cards = getCardsFromCard(pile, card.id);
  if (!cards || cards.some(c => !c.faceUp)) return;
  const rect = cardEl.getBoundingClientRect();
  drag = { cards, sourcePile: pile, ghostEl: null,
    offsetX: t.clientX - rect.left, offsetY: t.clientY - rect.top,
    startX: t.clientX, startY: t.clientY, started: false, cardWidth: rect.width };
  e.preventDefault();
}

function handleTouchMove(e) {
  if (!drag) return;
  e.preventDefault();
  startDragIfMoved(e);
  if (drag && drag.started) moveGhost(e.touches[0].clientX, e.touches[0].clientY);
}

function handleTouchEnd(e) {
  if (!drag) return;
  const t = e.changedTouches[0];
  if (!drag.started) {
    // treat as tap — run click logic manually
    drag = null;
    const el = document.elementFromPoint(t.clientX, t.clientY);
    if (el) el.click();
    return;
  }
  dropDrag(t.clientX, t.clientY);
}

// === CLICK (auto-move top card + click-to-select/move) ===
function handleClick(e) {
  if (suppressNextClick) { suppressNextClick = false; return; }
  if (state.won) return;

  const pileEl = e.target.closest('[data-pile-id]');
  if (!pileEl) { clearSelection(); return; }
  const pile = getPileById(pileEl.dataset.pileId);
  if (!pile) { clearSelection(); return; }

  if (pile.type === 'stock') {
    clearSelection();
    drawFromStock();
    render();
    return;
  }

  // Drop a selection onto this pile
  if (selected) {
    if (isValidMove(selected.cards, pile)) {
      moveCards(selected.cards, selected.sourcePile, pile);
      clearSelection();
      render();
      return;
    }
    clearSelection();
  }

  const cardEl = e.target.closest('.card[data-card-id]');
  if (!cardEl) return;
  const card = pile.cards.find(c => c.id === cardEl.dataset.cardId);
  if (!card || !card.faceUp) return;
  if ((pile.type === 'waste' || pile.type === 'foundation') && card !== topCard(pile)) return;

  // Auto-move top card to foundation
  if (card === topCard(pile) && autoMoveToFoundation(card, pile)) { render(); return; }

  // Select card + everything above it
  const cards = getCardsFromCard(pile, card.id);
  if (!cards || cards.some(c => !c.faceUp)) return;
  selected = { cards, sourcePile: pile };
  applySelectionHighlights();
}

function attachEvents() {
  const game = document.getElementById('game');
  game.addEventListener('click',      handleClick);
  game.addEventListener('mousedown',  handleMouseDown);
  document.addEventListener('mousemove',  handleMouseMove);
  document.addEventListener('mouseup',    handleMouseUp);
  game.addEventListener('touchstart', handleTouchStart, { passive: false });
  document.addEventListener('touchmove',  handleTouchMove,  { passive: false });
  document.addEventListener('touchend',   handleTouchEnd);
  document.getElementById('new-game-btn').addEventListener('click',  newGame);
  document.getElementById('play-again-btn').addEventListener('click', newGame);
}

// === INIT ===
document.addEventListener('DOMContentLoaded', () => {
  newGame();
  attachEvents();
});
