(function () {
  "use strict";

  const WINS = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6],
  ];

  const boardEl = document.getElementById("board");
  const winLineEl = document.getElementById("win-line");
  const winLineShape = winLineEl.querySelector("line");
  const statusText = document.getElementById("status-text");
  const turnX = document.getElementById("turn-x");
  const turnO = document.getElementById("turn-o");
  const modeSelect = document.getElementById("mode");
  const difficultySelect = document.getElementById("difficulty");
  const difficultyGroup = document.getElementById("difficulty-group");
  const firstSelect = document.getElementById("first");
  const playerOLabel = document.getElementById("player-o-label");
  const scoreXEl = document.getElementById("score-x");
  const scoreOEl = document.getElementById("score-o");
  const scoreDrawEl = document.getElementById("score-draw");
  const modal = document.getElementById("modal");
  const modalIcon = document.getElementById("modal-icon");
  const modalTitle = document.getElementById("modal-title");
  const modalMessage = document.getElementById("modal-message");
  const particlesEl = document.getElementById("particles");
  const btnRestart = document.getElementById("btn-restart");
  const btnReset = document.getElementById("btn-reset");
  const btnModal = document.getElementById("btn-modal");

  let board = Array(9).fill(null);
  let currentPlayer = "X";
  let gameOver = false;
  let humanSymbol = "X";
  let aiSymbol = "O";
  let scores = { X: 0, O: 0, draw: 0 };
  let audioCtx = null;

  const MARK_X = `
    <div class="mark mark-x show" aria-hidden="true">
      <svg viewBox="0 0 100 100">
        <line x1="20" y1="20" x2="80" y2="80" />
        <line x1="80" y1="20" x2="20" y2="80" />
      </svg>
    </div>`;

  const MARK_O = `
    <div class="mark mark-o show" aria-hidden="true">
      <svg viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="32" />
      </svg>
    </div>`;

  function initAudio() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === "suspended") audioCtx.resume();
  }

  function playTone(freq, duration, type = "sine", volume = 0.08) {
    try {
      initAudio();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(volume, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch (_) {
      /* audio optional */
    }
  }

  function playPlaceSound(player) {
    playTone(player === "X" ? 440 : 523, 0.12, "triangle", 0.06);
  }

  function playWinSound() {
    [523, 659, 784].forEach((f, i) => {
      setTimeout(() => playTone(f, 0.2, "sine", 0.07), i * 90);
    });
  }

  function playDrawSound() {
    playTone(220, 0.35, "sawtooth", 0.04);
  }

  function isAiMode() {
    return modeSelect.value === "ai";
  }

  function syncAiSymbols() {
    if (isAiMode()) {
      humanSymbol = firstSelect.value;
      aiSymbol = humanSymbol === "X" ? "O" : "X";
    }
  }

  function updateLabels() {
    if (isAiMode()) {
      playerOLabel.textContent = "Computer";
      firstSelect.parentElement.classList.remove("hidden");
    } else {
      playerOLabel.textContent = "Player O";
    }
    difficultyGroup.classList.toggle("hidden", !isAiMode());
    firstSelect.parentElement.classList.toggle("hidden", !isAiMode());
  }

  function createBoard() {
    boardEl.innerHTML = "";
    for (let i = 0; i < 9; i++) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "cell";
      cell.dataset.index = String(i);
      cell.setAttribute("role", "gridcell");
      cell.setAttribute("aria-label", `Cell ${i + 1}, empty`);
      cell.addEventListener("click", onCellClick);
      boardEl.appendChild(cell);
    }
  }

  function ripple(cell, e) {
    const rect = cell.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    const rippleEl = document.createElement("span");
    rippleEl.className = "ripple";
    rippleEl.style.width = rippleEl.style.height = `${size}px`;
    rippleEl.style.left = `${(e?.clientX ?? rect.left + rect.width / 2) - rect.left - size / 2}px`;
    rippleEl.style.top = `${(e?.clientY ?? rect.top + rect.height / 2) - rect.top - size / 2}px`;
    cell.appendChild(rippleEl);
    setTimeout(() => rippleEl.remove(), 500);
  }

  function getEmptyCells(b) {
    return b.map((v, i) => (v === null ? i : null)).filter((i) => i !== null);
  }

  function checkWinner(b) {
    for (const [a, c, d] of WINS) {
      if (b[a] && b[a] === b[c] && b[a] === b[d]) {
        return { winner: b[a], line: [a, c, d] };
      }
    }
    if (b.every((cell) => cell !== null)) return { winner: null, line: null, draw: true };
    return null;
  }

  function minimax(b, player, ai, human) {
    const result = checkWinner(b);
    if (result) {
      if (result.draw) return { score: 0 };
      return { score: result.winner === ai ? 10 : -10 };
    }

    const moves = [];
    const empty = getEmptyCells(b);
    for (const idx of empty) {
      const next = b.slice();
      next[idx] = player;
      const { score } = minimax(next, player === ai ? human : ai, ai, human);
      moves.push({ idx, score });
    }

    if (moves.length === 0) return { score: 0, idx: null };

    if (player === ai) {
      return moves.reduce((best, m) => (m.score > best.score ? m : best));
    }
    return moves.reduce((best, m) => (m.score < best.score ? m : best));
  }

  function pickAiMove() {
    const empty = getEmptyCells(board);
    const diff = difficultySelect.value;

    if (diff === "easy") {
      return empty[Math.floor(Math.random() * empty.length)];
    }

    if (diff === "medium" && Math.random() < 0.45) {
      return empty[Math.floor(Math.random() * empty.length)];
    }

    const { idx } = minimax(board.slice(), aiSymbol, aiSymbol, humanSymbol);
    return idx;
  }

  function drawWinLine(indices) {
    const cells = indices.map((i) => boardEl.children[i]);
    const boardRect = boardEl.getBoundingClientRect();
    const wrapper = boardEl.parentElement;
    const wrapperRect = wrapper.getBoundingClientRect();

    const centers = cells.map((cell) => {
      const r = cell.getBoundingClientRect();
      return {
        x: r.left + r.width / 2 - wrapperRect.left,
        y: r.top + r.height / 2 - wrapperRect.top,
      };
    });

    winLineShape.setAttribute("x1", centers[0].x);
    winLineShape.setAttribute("y1", centers[0].y);
    winLineShape.setAttribute("x2", centers[2].x);
    winLineShape.setAttribute("y2", centers[2].y);
    winLineEl.classList.add("visible");
  }

  function clearWinLine() {
    winLineEl.classList.remove("visible");
    winLineShape.setAttribute("x1", "0");
    winLineShape.setAttribute("y1", "0");
    winLineShape.setAttribute("x2", "0");
    winLineShape.setAttribute("y2", "0");
  }

  function setTurnUI(player) {
    const xActive = player === "X";
    turnX.className = `turn-indicator ${xActive ? "x-active" : "x-inactive"}`;
    turnO.className = `turn-indicator ${xActive ? "o-inactive" : "o-active"}`;
  }

  function updateStatus() {
    if (gameOver) return;
    syncAiSymbols();

    if (isAiMode()) {
      if (currentPlayer === humanSymbol) {
        statusText.textContent = `Your turn — place ${humanSymbol}`;
      } else {
        statusText.textContent = "Computer is thinking…";
      }
    } else {
      statusText.textContent = `Player ${currentPlayer}'s turn`;
    }
    setTurnUI(currentPlayer);
  }

  function spawnParticles(color) {
    const colors = color === "X"
      ? ["#ff4d6d", "#ff758f", "#ffd166"]
      : color === "O"
        ? ["#4ecdc4", "#7ee8e0", "#ffd166"]
        : ["#ffd166", "#ffecd2", "#ffffff"];

    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;

    for (let i = 0; i < 36; i++) {
      const p = document.createElement("div");
      p.className = "particle";
      p.style.background = colors[i % colors.length];
      p.style.left = `${cx + (Math.random() - 0.5) * 200}px`;
      p.style.top = `${cy + (Math.random() - 0.5) * 120}px`;
      p.style.width = p.style.height = `${4 + Math.random() * 10}px`;
      p.style.animationDuration = `${0.8 + Math.random() * 0.8}s`;
      p.style.transform = `translate(${(Math.random() - 0.5) * 300}px, ${(Math.random() - 0.5) * 200}px)`;
      particlesEl.appendChild(p);
      setTimeout(() => p.remove(), 1600);
    }
  }

  function showModal(winner, isDraw) {
    if (isDraw) {
      modalIcon.textContent = "=";
      modalIcon.className = "modal-icon draw";
      modalTitle.textContent = "Draw!";
      modalMessage.textContent = "A perfect stalemate — nobody wins this round.";
    } else if (isAiMode() && winner === aiSymbol) {
      modalIcon.textContent = aiSymbol;
      modalIcon.className = `modal-icon ${winner === "X" ? "x-win" : "o-win"}`;
      modalTitle.textContent = "Computer wins";
      modalMessage.textContent = "The AI outplayed you. Try again!";
    } else if (isAiMode() && winner === humanSymbol) {
      modalIcon.textContent = humanSymbol;
      modalIcon.className = `modal-icon ${winner === "X" ? "x-win" : "o-win"}`;
      modalTitle.textContent = "You win!";
      modalMessage.textContent = "Brilliant play — you beat the computer.";
    } else {
      modalIcon.textContent = winner;
      modalIcon.className = `modal-icon ${winner === "X" ? "x-win" : "o-win"}`;
      modalTitle.textContent = "Victory!";
      modalMessage.textContent = `Player ${winner} wins the round.`;
    }
    modal.classList.remove("hidden");
  }

  function endGame(result) {
    gameOver = true;
    boardEl.classList.add("game-over");

    if (result.draw) {
      scores.draw++;
      scoreDrawEl.textContent = scores.draw;
      playDrawSound();
      setTimeout(() => showModal(null, true), 600);
      statusText.textContent = "Draw — board is full";
      return;
    }

    const { winner, line } = result;
    scores[winner]++;
    document.getElementById(`score-${winner.toLowerCase()}`).textContent = scores[winner];
    document.querySelector(`.player-${winner.toLowerCase()}`).classList.add("winner-flash");
    setTimeout(() => document.querySelector(`.player-${winner.toLowerCase()}`).classList.remove("winner-flash"), 700);

    line.forEach((i) => {
      boardEl.children[i].classList.add("winning");
    });
    drawWinLine(line);
    playWinSound();
    spawnParticles(winner);
    statusText.textContent = `${isAiMode() && winner === aiSymbol ? "Computer" : isAiMode() && winner === humanSymbol ? "You" : `Player ${winner}`} wins!`;
    setTimeout(() => showModal(winner, false), 800);
  }

  function placeMark(index, player, e) {
    const cell = boardEl.children[index];
    if (board[index] !== null || gameOver) return false;

    board[index] = player;
    cell.disabled = true;
    cell.classList.add("filled");
    cell.setAttribute("aria-label", `Cell ${index + 1}, ${player}`);
    cell.innerHTML = player === "X" ? MARK_X : MARK_O;
    if (e) ripple(cell, e);
    playPlaceSound(player);

    const result = checkWinner(board);
    if (result) {
      endGame(result);
      return true;
    }

    currentPlayer = currentPlayer === "X" ? "O" : "X";
    updateStatus();
    return true;
  }

  function aiTurn() {
    if (gameOver || currentPlayer !== aiSymbol) return;

    boardEl.classList.add("ai-thinking");
    const delay = 400 + Math.random() * 500;

    setTimeout(() => {
      boardEl.classList.remove("ai-thinking");
      if (gameOver) return;

      const move = pickAiMove();
      if (move == null) return;
      placeMark(move, aiSymbol, null);

      if (!gameOver && currentPlayer === aiSymbol) {
        aiTurn();
      }
    }, delay);
  }

  function onCellClick(e) {
    initAudio();
    const index = Number(e.currentTarget.dataset.index);

    if (gameOver || board[index] !== null) return;

    if (isAiMode()) {
      if (currentPlayer !== humanSymbol) return;
    }

    const placed = placeMark(index, currentPlayer, e);
    if (!placed || gameOver) return;

    if (isAiMode() && currentPlayer === aiSymbol) {
      aiTurn();
    }
  }

  function newRound() {
    board = Array(9).fill(null);
    gameOver = false;
    currentPlayer = "X";
    clearWinLine();
    boardEl.classList.remove("game-over", "ai-thinking");
    modal.classList.add("hidden");
    createBoard();
    syncAiSymbols();
    updateStatus();

    if (isAiMode() && currentPlayer === aiSymbol) {
      aiTurn();
    }
  }

  function resetScores() {
    scores = { X: 0, O: 0, draw: 0 };
    scoreXEl.textContent = "0";
    scoreOEl.textContent = "0";
    scoreDrawEl.textContent = "0";
    newRound();
  }

  modeSelect.addEventListener("change", () => {
    updateLabels();
    newRound();
  });

  difficultySelect.addEventListener("change", newRound);
  firstSelect.addEventListener("change", newRound);
  btnRestart.addEventListener("click", newRound);
  btnReset.addEventListener("click", resetScores);
  btnModal.addEventListener("click", newRound);

  modal.querySelector(".modal-backdrop").addEventListener("click", newRound);

  updateLabels();
  newRound();
})();
