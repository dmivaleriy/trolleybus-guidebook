// ---------- Quiz: встраиваемый тест ----------
// Подключение:
//   <div id="quiz"></div>
//   <script src="quiz.js"></script>
//   <script> Quiz.init("quiz"); </script>

const Quiz = (() => {

  // ----- НАСТРОЙКИ ПО УМОЛЧАНИЮ (можно переопределить при init) -----
  const defaults = {
    passScore: 3,            // минимум верных ответов для «Пройден»
    storageKey: "quizResults",
    maxHistory: 50,
    questions: [],           // массив вопросов; если пусто — ждем загрузку CSV
    onFinish: null           // колбэк: onFinish(result, history)
  };

  let cfg = null;
  let questions = [], current = 0, score = 0;
  let els = {};             // ссылки на элементы интерфейса

  const $id = id => document.getElementById(id);

  // ---------- Создание разметки внутри контейнера ----------
  function build(container) {
    container.innerHTML = `
      <div class="quiz-counter"></div>
      <h2 class="quiz-question"></h2>
      <div class="quiz-options"></div>
      <div class="quiz-comment"></div>
      <button class="quiz-next quiz-next--hidden">Следующий вопрос</button>
      <div class="quiz-result"></div>
      <canvas class="quiz-confetti"></canvas>
      <input type="file" class="quiz-csv" accept=".csv,.txt">
      <div class="quiz-history"></div>
      <button class="quiz-save quiz-next--hidden">Скачать результаты</button>
      <button class="quiz-debug">Конфетти (тест)</button>`;

    els = {
      container,
      counter: container.querySelector(".quiz-counter"),
      question: container.querySelector(".quiz-question"),
      options: container.querySelector(".quiz-options"),
      comment: container.querySelector(".quiz-comment"),
      next: container.querySelector(".quiz-next"),
      result: container.querySelector(".quiz-result"),
      canvas: container.querySelector(".quiz-confetti"),
      csv: container.querySelector(".quiz-csv"),
      history: container.querySelector(".quiz-history"),
      save: container.querySelector(".quiz-save"),
      debug: container.querySelector(".quiz-debug")
    };

    els.next.addEventListener("click", nextHandler);
    els.save.addEventListener("click", saveResultsCSV);
    els.debug.addEventListener("click", confetti);
    els.csv.addEventListener("change", onCSV);

    // минимальная разметка для кнопки (видимость без ваших стилей)
    els.next.classList.add("quiz-hidden");
    els.save.classList.add("quiz-hidden");
  }

  // ---------- CSV ----------
  function parseCSV(text) {
    return text.trim().split(/\r?\n/).slice(1).map(line =>
      line.split(";").map(cell => cell.trim().replace(/^"|"$/g, ""))
    ).filter(row => row[0]);
  }

  function onCSV(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => start(parseCSV(reader.result));
    reader.readAsText(file, "utf-8");
  }

  // ---------- Логика теста ----------
  function start(data) {
    if (!data || !data.length) return;
    questions = data;
    current = 0; score = 0;
    els.result.textContent = "";
    els.result.className = "quiz-result";
    show();
  }

  function show() {
    const q = questions[current];
    els.counter.textContent = `Вопрос ${current + 1} из ${questions.length}`;
    els.question.textContent = q[0];
    els.comment.className = "quiz-comment";
    els.comment.textContent = "";
    els.next.classList.add("quiz-hidden");

    const box = els.options;
    box.innerHTML = "";
    q.slice(1, 5).forEach((text, i) => {
      if (!text) return;
      const btn = document.createElement("button");
      btn.className = "quiz-option";
      btn.textContent = text;
      btn.onclick = () => answer(i + 1, btn);
      box.appendChild(btn);
    });
  }

  function answer(num, btn) {
    const correct = Number(questions[current][4]);
    els.container.querySelectorAll(".quiz-option").forEach(b => b.disabled = true);

    if (num === correct) {
      score++;
      btn.classList.add("quiz-correct");
    } else {
      btn.classList.add("quiz-wrong");
      const all = els.container.querySelectorAll(".quiz-option");
      if (all[correct - 1]) all[correct - 1].classList.add("quiz-correct");
      els.comment.textContent = "Неверно. " + (questions[current][5] || "");
      els.comment.classList.add("quiz-wrong");
    }

    els.next.classList.remove("quiz-hidden");
  }

  function nextHandler() {
    current++;
    current < questions.length ? show() : finish();
  }

  function finish() {
    els.counter.textContent = "Тест завершён";
    els.question.textContent = `Результат: ${score} из ${questions.length}`;
    els.options.innerHTML = "";

    const passed = score >= cfg.passScore;
    const r = els.result;
    r.textContent = passed
      ? `✔ Пройден: ${score} из ${questions.length} (минимум ${cfg.passScore})`
      : `✘ Не пройден: ${score} из ${questions.length}, нужно минимум ${cfg.passScore}`;
    r.classList.add(passed ? "quiz-pass" : "quiz-fail");

    saveResult(passed);
    if (passed) confetti();

    if (typeof cfg.onFinish === "function") cfg.onFinish({ score, total: questions.length, passed });

    els.next.textContent = "Пройти заново";
    els.next.classList.remove("quiz-hidden");
    els.next.onclick = () => {
      els.next.textContent = "Следующий вопрос";
      els.next.onclick = nextHandler;
      start(questions);
    };
  }

  // ---------- История в localStorage ----------
  function getHistory() {
    try { return JSON.parse(localStorage.getItem(cfg.storageKey) || "[]"); }
    catch { return []; }
  }

  function saveResult(passed) {
    const h = getHistory();
    h.push({
      date: new Date().toLocaleString("ru-RU"),
      score: score,
      total: questions.length,
      passed: passed ? "Пройден" : "Не пройден"
    });
    localStorage.setItem(cfg.storageKey, JSON.stringify(h.slice(-cfg.maxHistory)));
    renderHistory();
  }

  function renderHistory() {
    const h = getHistory();
    els.history.innerHTML = h.length
      ? "<b>История попыток:</b><br>" +
      h.map(r => `${r.date} — ${r.score}/${r.total} (${r.passed})`).join("<br>")
      : "";
  }

  function saveResultsCSV() {
    const rows = [["Дата", "Счёт", "Всего", "Итог"],
    ...getHistory().map(r => [r.date, r.score, r.total, r.passed])];
    const csv = "\uFEFF" + rows.map(r => r.join(";")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "test_results.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  // ---------- Конфетти ----------
  function confetti() {
    const canvas = els.canvas;
    const ctx = canvas.getContext("2d");
    canvas.width = innerWidth;
    canvas.height = innerHeight;

    const colors = ["#f94144", "#f3722c", "#f9c74f", "#90be6d", "#43aa8b", "#577590", "#c77dff"];
    const pieces = Array.from({ length: 150 }, () => ({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * canvas.height * 0.5,
      w: 6 + Math.random() * 8,
      h: 8 + Math.random() * 10,
      vy: 2 + Math.random() * 3,
      vx: -1.5 + Math.random() * 3,
      rot: Math.random() * Math.PI * 2,
      vr: -0.1 + Math.random() * 0.2,
      color: colors[Math.floor(Math.random() * colors.length)]
    }));

    (function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = false;
      for (const p of pieces) {
        p.y += p.vy;
        p.x += p.vx + Math.sin(p.rot) * 0.5;
        p.rot += p.vr;
        if (p.y < canvas.height + 20) alive = true;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (alive) requestAnimationFrame(draw);
      else ctx.clearRect(0, 0, canvas.width, canvas.height);
    })();
  }

  // ---------- Публичный интерфейс ----------
  function init(containerId, options = {}) {
    const container = $id(containerId);
    if (!container) {
      console.error("Quiz: контейнер с id=\"" + containerId + "\" не найден");
      return;
    }
    cfg = Object.assign({}, defaults, options);
    build(container);
    renderHistory();
    if (cfg.questions.length) start(cfg.questions);
  }

  // можно добавить вопросы позже или подменить их программно
  function load(data) { start(data); }

  return { init, load };
})();
