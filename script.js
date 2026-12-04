(() => {
  // Türkçe alfabedeki 29 büyük harf (hedef kelimeler için)
  const TURKISH_LETTERS = new Set([
    "A", "B", "C", "Ç", "D", "E", "F", "G", "Ğ", "H",
    "I", "İ", "J", "K", "L", "M", "N", "O", "Ö", "P",
    "R", "S", "Ş", "T", "U", "Ü", "V", "Y", "Z"
  ]);

  // Q klavyeden yazılabilen tüm harfler (Q, W, X dahil)
  const INPUT_LETTERS = new Set([
    ...TURKISH_LETTERS,
    "Q", "W", "X"
  ]);

  // Standart Türkçe Q klavye düzeni (Q, W, X + 29 Türkçe harf + GİR + SİL)
  const KEYBOARD_ROWS = [
    ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P", "Ğ", "Ü"],
    ["A", "S", "D", "F", "G", "H", "J", "K", "L", "Ş", "İ"],
    ["ENTER", "Z", "X", "C", "V", "B", "N", "M", "Ö", "Ç", "BACKSPACE"]
  ];

  const WIN_MESSAGES = [
    "Efsane!",
    "Muhteşem!",
    "Harika!",
    "Çok iyi!",
    "Güzel!",
    "Son anda!"
  ];

  const KEY_PRIORITY = {
    absent: 1,
    present: 2,
    correct: 3
  };

  const STATS_STORAGE_KEY = "intek_wordle_stats_v1";
  const THEME_STORAGE_KEY = "intek_wordle_theme_v1";

  // DOM referansları
  const boardEl = document.getElementById("board");
  const keyboardEl = document.getElementById("keyboard");
  const toastContainerEl = document.getElementById("toast-container");

  const helpBtn = document.getElementById("help-btn");
  const statsBtn = document.getElementById("stats-btn");
  const themeBtn = document.getElementById("theme-btn");
  const newGameBtn = document.getElementById("new-game-btn");
  const themeSunIcon = document.getElementById("theme-icon-sun");
  const themeMoonIcon = document.getElementById("theme-icon-moon");

  const helpModal = document.getElementById("help-modal");
  const statsModal = document.getElementById("stats-modal");
  const endgameBanner = document.getElementById("endgame-banner");
  const endgameStatusEl = document.getElementById("endgame-status");
  const endgameWordEl = document.getElementById("endgame-word");
  const shareBtn = document.getElementById("share-btn");
  const playAgainBtn = document.getElementById("play-again-btn");

  const statPlayedEl = document.getElementById("stat-played");
  const statWinPctEl = document.getElementById("stat-win-pct");
  const statStreakEl = document.getElementById("stat-streak");
  const statMaxStreakEl = document.getElementById("stat-max-streak");
  const guessDistEl = document.getElementById("guess-distribution");

  // Oyun durumu
  let targetWord = "";
  let wordLength = 5;
  let currentRow = 0;
  let currentGuess = [];
  let evaluations = [];
  let keyStates = {};
  let discoveredIndices = new Set();
  let revealedHints = {};
  let isGameOver = false;
  let isAnimating = false;
  let lastWinAttempt = null;

  /**
   * Türkçe kurallarına göre metni normalize eder ve büyük harfe çevirir.
   * Örn: "i" -> "İ", "ı" -> "I"
   */
  function normalizeTurkishUpper(str) {
    return str.trim().normalize("NFC").toLocaleUpperCase("tr-TR");
  }

  /**
   * Metni güvenli şekilde harf dizisine böler (Unicode NFC sonrası).
   */
  function splitLetters(word) {
    return Array.from(normalizeTurkishUpper(word));
  }

  /**
   * WORD_LIST içinden rastgele geçerli bir kelime seçer.
   */
  function pickRandomWord() {
    const validWords = (Array.isArray(WORD_LIST) ? WORD_LIST : [])
      .map((w) => normalizeTurkishUpper(String(w)))
      .filter((w) => w.length > 0 && Array.from(w).every((ch) => TURKISH_LETTERS.has(ch)));

    if (validWords.length === 0) {
      return "İNTEK";
    }

    const pool = validWords.length > 1
      ? validWords.filter((w) => w !== targetWord)
      : validWords;

    const randomIndex = Math.floor(Math.random() * pool.length);
    return pool[randomIndex];
  }

  /**
   * Yeni oyunu başlatır ve tahtayı kelimenin harf sayısına göre kurar.
   */
  function startNewGame() {
    targetWord = pickRandomWord();
    const targetLetters = splitLetters(targetWord);
    wordLength = targetLetters.length;

    currentRow = 0;
    currentGuess = [];
    evaluations = [];
    keyStates = {};
    discoveredIndices = new Set();
    revealedHints = {};
    isGameOver = false;
    isAnimating = false;
    lastWinAttempt = null;

    // CSS değişkenlerini kelimenin uzunluğuna göre dinamik güncelle
    document.documentElement.style.setProperty("--cols", String(wordLength));
    document.documentElement.style.setProperty("--rows", String(MAX_ATTEMPTS));

    endgameBanner.classList.add("hidden");
    shareBtn.classList.add("hidden");
    closeAllModals();

    renderBoard();
    renderKeyboard();
  }

  /**
   * Dinamik satır/sütun sayısına göre oyun tahtasını oluşturur.
   */
  function renderBoard() {
    boardEl.innerHTML = "";

    for (let r = 0; r < MAX_ATTEMPTS; r++) {
      const rowEl = document.createElement("div");
      rowEl.className = "row";
      rowEl.setAttribute("role", "row");
      rowEl.dataset.row = String(r);

      for (let c = 0; c < wordLength; c++) {
        const tileEl = document.createElement("div");
        tileEl.className = "tile";
        tileEl.setAttribute("role", "gridcell");
        tileEl.dataset.row = String(r);
        tileEl.dataset.col = String(c);
        rowEl.appendChild(tileEl);
      }

      boardEl.appendChild(rowEl);
    }
  }

  /**
   * Türkçe Q sanal klavyeyi oluşturur.
   */
  function renderKeyboard() {
    keyboardEl.innerHTML = "";

    KEYBOARD_ROWS.forEach((rowKeys) => {
      const rowEl = document.createElement("div");
      rowEl.className = "keyboard-row";

      rowKeys.forEach((key) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "key";
        btn.dataset.key = key;

        if (key === "ENTER") {
          btn.classList.add("key-wide");
          btn.textContent = "GİR";
          btn.setAttribute("aria-label", "Tahmini Gönder");
        } else if (key === "BACKSPACE") {
          btn.classList.add("key-wide");
          btn.innerHTML = "&#9003;";
          btn.setAttribute("aria-label", "Sil");
        } else {
          btn.textContent = key;
        }

        btn.addEventListener("click", () => {
          btn.blur();
          handleInput(key);
        });
        rowEl.appendChild(btn);
      });

      keyboardEl.appendChild(rowEl);
    });
  }

  function getRowElement(rowIndex) {
    return boardEl.querySelector(`.row[data-row="${rowIndex}"]`);
  }

  function getTileElement(rowIndex, colIndex) {
    return boardEl.querySelector(`.tile[data-row="${rowIndex}"][data-col="${colIndex}"]`);
  }

  /**
   * Harf, silme veya gönderme girişlerini işler.
   */
  function handleInput(key) {
    if (isGameOver || isAnimating) return;

    if (key === "BACKSPACE") {
      removeLetter();
      return;
    }

    if (key === "ENTER") {
      submitGuess();
      return;
    }

    if (INPUT_LETTERS.has(key)) {
      addLetter(key);
    }
  }

  function addLetter(letter) {
    if (currentGuess.length >= wordLength) return;

    const col = currentGuess.length;
    currentGuess.push(letter);

    const tile = getTileElement(currentRow, col);
    if (!tile) return;

    tile.textContent = letter;
    tile.classList.remove("hint", "hint-reveal", "pop");
    tile.classList.add("filled");
    void tile.offsetWidth;
    tile.classList.add("pop");
  }

  function removeLetter() {
    if (currentGuess.length === 0) return;

    const col = currentGuess.length - 1;
    currentGuess.pop();

    const tile = getTileElement(currentRow, col);
    if (!tile) return;

    tile.classList.remove("filled", "pop");
    if (revealedHints[col]) {
      tile.textContent = revealedHints[col];
      tile.classList.add("hint");
    } else {
      tile.textContent = "";
    }
  }

  /**
   * Kelime uzunluğuna göre 3. hakta açılacak ipucu harf sayısını döndürür.
   * 5-6 harf: 1, 7-8 harf: 2, 9-10 harf: 3, 11+ harf: 4
   */
  function getHintCount(len) {
    if (len <= 6) return 1;
    if (len <= 8) return 2;
    if (len <= 10) return 3;
    return 4;
  }

  /**
   * Açılan ipucu harflerini belirtilen satırdaki ilgili kutucuklara rehber olarak yerleştirir.
   */
  function applyHintsToRow(rowIndex, animate = false) {
    Object.entries(revealedHints).forEach(([colStr, letter], idx) => {
      const col = Number(colStr);
      const tile = getTileElement(rowIndex, col);
      if (!tile) return;

      tile.textContent = letter;
      tile.classList.add("hint");

      if (animate) {
        setTimeout(() => {
          tile.classList.remove("hint-reveal");
          void tile.offsetWidth;
          tile.classList.add("hint-reveal");
        }, idx * 110);
      }
    });
  }

  /**
   * İlk 2 denemede kelime bulunamadığında 3. hakta rastgele ipucu harflerini ortaya çıkarır.
   */
  function triggerThirdAttemptHints() {
    const targetLetters = splitLetters(targetWord);
    const count = getHintCount(wordLength);

    // Önce henüz doğru (yeşil) bulunmamış pozisyonları topla
    const undiscovered = [];
    for (let i = 0; i < wordLength; i++) {
      if (!discoveredIndices.has(i)) {
        undiscovered.push(i);
      }
    }

    // Fisher-Yates karıştırma ile rastgele seçim
    for (let i = undiscovered.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [undiscovered[i], undiscovered[j]] = [undiscovered[j], undiscovered[i]];
    }

    const chosen = undiscovered.slice(0, count);
    if (chosen.length === 0) return;

    chosen.forEach((colIdx) => {
      revealedHints[colIdx] = targetLetters[colIdx];
      updateKeyState(targetLetters[colIdx], "correct");
    });

    applyHintsToRow(currentRow, true);
    showToast(`İpucu! ${chosen.length} harf ortaya çıktı.`, 2600);
  }

  /**
   * Standart iki geçişli Wordle değerlendirmesi (tekrar eden harfleri ve kısa tahminleri doğru işler).
   */
  function evaluateGuess(guessLetters, targetLetters) {
    const result = new Array(wordLength).fill("empty");
    const remainingCounts = {};

    // 1. Geçiş: Tam doğru yerdeki harfleri işaretle, kalan hedef harfleri say
    for (let i = 0; i < wordLength; i++) {
      if (i < guessLetters.length && guessLetters[i] === targetLetters[i]) {
        result[i] = "correct";
      } else {
        const ch = targetLetters[i];
        remainingCounts[ch] = (remainingCounts[ch] || 0) + 1;
      }
    }

    // 2. Geçiş: Girilen harfler için kelimede olup yanlış yerde bulunanları işaretle
    for (let i = 0; i < guessLetters.length; i++) {
      if (result[i] === "correct") continue;
      const ch = guessLetters[i];
      if (remainingCounts[ch] > 0) {
        result[i] = "present";
        remainingCounts[ch] -= 1;
      } else {
        result[i] = "absent";
      }
    }

    return result;
  }

  /**
   * Girilen tahminin geçerli bir Türkçe kelime (veya WORD_LIST'teki özel bir kelime) olup olmadığını kontrol eder.
   */
  function isValidTurkishWord(word) {
    const normalized = normalizeTurkishUpper(word);

    // Oyun kelime listesindeki kelimeler (örn. İNTEK) her zaman geçerlidir
    if (normalized === targetWord) return true;
    if (Array.isArray(WORD_LIST) && WORD_LIST.some((w) => normalizeTurkishUpper(String(w)) === normalized)) {
      return true;
    }

    // TDK Türkçe sözlüğünde kontrol et
    if (typeof TURKISH_DICTIONARY !== "undefined" && TURKISH_DICTIONARY instanceof Set) {
      return TURKISH_DICTIONARY.has(normalized);
    }

    return false;
  }

  function submitGuess() {
    if (currentGuess.length === 0) {
      shakeRow(currentRow);
      showToast("Lütfen bir kelime girin.");
      return;
    }

    if (currentGuess.length < 2) {
      shakeRow(currentRow);
      showToast("En az 2 harfli bir Türkçe kelime girin.");
      return;
    }

    const guessWord = currentGuess.join("");
    if (!isValidTurkishWord(guessWord)) {
      shakeRow(currentRow);
      showToast("Geçerli bir Türkçe kelime değil!");
      return;
    }

    const guessLetters = [...currentGuess];
    const targetLetters = splitLetters(targetWord);
    const result = evaluateGuess(guessLetters, targetLetters);
    evaluations.push(result);

    isAnimating = true;
    const rowToReveal = currentRow;
    const guessLen = guessLetters.length;
    const flipStepMs = Math.min(260, Math.max(120, Math.floor(1300 / wordLength)));

    result.forEach((state, colIndex) => {
      const tile = getTileElement(rowToReveal, colIndex);
      if (!tile) return;

      if (state === "empty") {
        tile.textContent = "";
        tile.classList.remove("hint", "hint-reveal");
        tile.classList.add("unused");
        return;
      }

      setTimeout(() => {
        tile.classList.add("flip");
        setTimeout(() => {
          tile.classList.add(state);
        }, 250);
      }, colIndex * flipStepMs);
    });

    const totalRevealMs = Math.max(0, guessLen - 1) * flipStepMs + 560;

    setTimeout(() => {
      // Klavye renklerini ve doğru bulunan indeksleri güncelle
      guessLetters.forEach((letter, idx) => {
        updateKeyState(letter, result[idx]);
        if (result[idx] === "correct") {
          discoveredIndices.add(idx);
        }
      });

      const won = guessLen === wordLength && result.every((s) => s === "correct");

      if (won) {
        isGameOver = true;
        isAnimating = false;
        lastWinAttempt = rowToReveal + 1;
        recordGameResult(true, lastWinAttempt);
        bounceRow(rowToReveal);
        showToast(WIN_MESSAGES[Math.min(rowToReveal, WIN_MESSAGES.length - 1)], 2200);
        setTimeout(() => showEndgameModal(true), 1200);
        return;
      }

      currentRow += 1;
      currentGuess = [];
      isAnimating = false;

      if (currentRow >= MAX_ATTEMPTS) {
        isGameOver = true;
        recordGameResult(false, null);
        showToast(`Kelime: ${targetWord}`, 3000);
        setTimeout(() => showEndgameModal(false), 1200);
      } else if (currentRow === 2) {
        triggerThirdAttemptHints();
      } else if (currentRow > 2 && Object.keys(revealedHints).length > 0) {
        applyHintsToRow(currentRow, false);
      }
    }, totalRevealMs);
  }

  function updateKeyState(letter, newState) {
    const prev = keyStates[letter];
    if (prev && KEY_PRIORITY[prev] >= KEY_PRIORITY[newState]) {
      return;
    }

    keyStates[letter] = newState;
    const keyBtn = keyboardEl.querySelector(`.key[data-key="${letter}"]`);
    if (!keyBtn) return;

    keyBtn.classList.remove("absent", "present", "correct");
    keyBtn.classList.add(newState);
  }

  function shakeRow(rowIndex) {
    const rowEl = getRowElement(rowIndex);
    if (!rowEl) return;
    rowEl.classList.remove("shake");
    void rowEl.offsetWidth;
    rowEl.classList.add("shake");
  }

  function bounceRow(rowIndex) {
    for (let c = 0; c < wordLength; c++) {
      const tile = getTileElement(rowIndex, c);
      if (!tile) continue;
      setTimeout(() => {
        tile.classList.add("win-bounce");
      }, c * 85);
    }
  }

  function showToast(message, durationMs = 1800) {
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = message;
    toastContainerEl.prepend(toast);

    setTimeout(() => {
      toast.classList.add("fade-out");
      toast.addEventListener("animationend", () => toast.remove(), { once: true });
    }, durationMs);
  }

  // İstatistikler
  function loadStats() {
    const fallback = {
      played: 0,
      wins: 0,
      currentStreak: 0,
      maxStreak: 0,
      distribution: Array(MAX_ATTEMPTS).fill(0)
    };

    try {
      const raw = localStorage.getItem(STATS_STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return {
        played: Number(parsed.played) || 0,
        wins: Number(parsed.wins) || 0,
        currentStreak: Number(parsed.currentStreak) || 0,
        maxStreak: Number(parsed.maxStreak) || 0,
        distribution: Array.isArray(parsed.distribution) && parsed.distribution.length === MAX_ATTEMPTS
          ? parsed.distribution.map((n) => Number(n) || 0)
          : fallback.distribution
      };
    } catch {
      return fallback;
    }
  }

  function saveStats(stats) {
    try {
      localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
    } catch {
      // Depolama kullanılamıyorsa sessizce geç
    }
  }

  function recordGameResult(won, attemptsUsed) {
    const stats = loadStats();
    stats.played += 1;

    if (won) {
      stats.wins += 1;
      stats.currentStreak += 1;
      if (stats.currentStreak > stats.maxStreak) {
        stats.maxStreak = stats.currentStreak;
      }
      if (attemptsUsed >= 1 && attemptsUsed <= MAX_ATTEMPTS) {
        stats.distribution[attemptsUsed - 1] += 1;
      }
    } else {
      stats.currentStreak = 0;
    }

    saveStats(stats);
  }

  function renderStats() {
    const stats = loadStats();
    const winPct = stats.played > 0 ? Math.round((stats.wins / stats.played) * 100) : 0;

    statPlayedEl.textContent = String(stats.played);
    statWinPctEl.textContent = String(winPct);
    statStreakEl.textContent = String(stats.currentStreak);
    statMaxStreakEl.textContent = String(stats.maxStreak);

    const maxCount = Math.max(1, ...stats.distribution);
    guessDistEl.innerHTML = "";

    stats.distribution.forEach((count, idx) => {
      const attemptNum = idx + 1;
      const widthPct = Math.max(8, Math.round((count / maxCount) * 100));

      const row = document.createElement("div");
      row.className = "dist-row";

      const num = document.createElement("span");
      num.className = "dist-num";
      num.textContent = String(attemptNum);

      const barWrap = document.createElement("div");
      barWrap.className = "dist-bar-wrap";

      const bar = document.createElement("div");
      bar.className = "dist-bar";
      if (lastWinAttempt === attemptNum) {
        bar.classList.add("highlight");
      }
      bar.style.width = `${widthPct}%`;
      bar.textContent = String(count);

      barWrap.appendChild(bar);
      row.appendChild(num);
      row.appendChild(barWrap);
      guessDistEl.appendChild(row);
    });
  }

  function showEndgameModal(won) {
    endgameBanner.classList.remove("hidden");
    endgameStatusEl.textContent = won
      ? `Tebrikler! ${lastWinAttempt} denemede bildiniz.`
      : "Deneme hakkınız doldu!";
    endgameWordEl.textContent = targetWord;
    shareBtn.classList.remove("hidden");

    renderStats();
    openModal(statsModal);
  }

  function buildShareText() {
    const score = lastWinAttempt ? `${lastWinAttempt}/${MAX_ATTEMPTS}` : `X/${MAX_ATTEMPTS}`;
    const grid = evaluations
      .map((row) =>
        row
          .map((state) => {
            if (state === "correct") return "🟩";
            if (state === "present") return "🟨";
            if (state === "empty") return "⬜";
            return "⬛";
          })
          .join("")
      )
      .join("\n");

    return `Wordle (${wordLength} Harf) ${score}\n\n${grid}`;
  }

  async function copyShareResult() {
    const text = buildShareText();
    try {
      await navigator.clipboard.writeText(text);
      showToast("Sonuç panoya kopyalandı!");
    } catch {
      showToast("Kopyalama başarısız oldu.");
    }
  }

  // Modal yönetimi
  function openModal(modalEl) {
    closeAllModals();
    modalEl.classList.remove("hidden");
  }

  function closeAllModals() {
    helpModal.classList.add("hidden");
    statsModal.classList.add("hidden");
  }

  function isAnyModalOpen() {
    return !helpModal.classList.contains("hidden") || !statsModal.classList.contains("hidden");
  }

  // Tema yönetimi
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    if (theme === "dark") {
      themeSunIcon.classList.remove("hidden");
      themeMoonIcon.classList.add("hidden");
    } else {
      themeSunIcon.classList.add("hidden");
      themeMoonIcon.classList.remove("hidden");
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Yoksay
    }
  }

  function initTheme() {
    let saved = "dark";
    try {
      saved = localStorage.getItem(THEME_STORAGE_KEY) || "dark";
    } catch {
      saved = "dark";
    }
    applyTheme(saved === "light" ? "light" : "dark");
  }

  // Fiziksel klavye desteği
  document.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.key === "Escape") {
      closeAllModals();
      return;
    }

    if (isAnyModalOpen()) return;

    if (event.key === "Enter") {
      event.preventDefault();
      handleInput("ENTER");
      return;
    }

    if (event.key === "Backspace") {
      event.preventDefault();
      handleInput("BACKSPACE");
      return;
    }

    if (event.key.length === 1) {
      const upper = normalizeTurkishUpper(event.key);
      if (INPUT_LETTERS.has(upper)) {
        event.preventDefault();
        handleInput(upper);
      }
    }
  });

  // Buton olayları
  helpBtn.addEventListener("click", () => {
    helpBtn.blur();
    openModal(helpModal);
  });

  statsBtn.addEventListener("click", () => {
    statsBtn.blur();
    renderStats();
    openModal(statsModal);
  });

  themeBtn.addEventListener("click", () => {
    themeBtn.blur();
    const current = document.documentElement.getAttribute("data-theme");
    applyTheme(current === "dark" ? "light" : "dark");
  });

  newGameBtn.addEventListener("click", () => {
    newGameBtn.blur();
    startNewGame();
    showToast("Yeni oyun başlatıldı!");
  });

  playAgainBtn.addEventListener("click", () => {
    playAgainBtn.blur();
    startNewGame();
  });

  shareBtn.addEventListener("click", () => {
    shareBtn.blur();
    copyShareResult();
  });

  document.querySelectorAll(".modal-close").forEach((btn) => {
    btn.addEventListener("click", () => closeAllModals());
  });

  [helpModal, statsModal].forEach((backdrop) => {
    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop) {
        closeAllModals();
      }
    });
  });

  // Başlat
  initTheme();
  startNewGame();
})();
