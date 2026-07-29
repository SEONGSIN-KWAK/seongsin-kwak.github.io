document.addEventListener('DOMContentLoaded', () => {
  const year = document.querySelector('#year');
  const stage = document.querySelector('#game-stage');
  const status = document.querySelector('#game-status');
  const waveDisplay = document.querySelector('#wave-display');
  const scoreDisplay = document.querySelector('#game-score');
  const highScoreDisplay = document.querySelector('#game-high-score');
  const gameControls = document.querySelector('#game-controls');

  if (year) year.textContent = String(new Date().getFullYear());
  if (!stage || !status || !gameControls) return;

  const keys = new Set();
  const playerMissiles = [];
  const enemyMissiles = [];
  const enemies = [];
  const player = { x: 0.12, y: 0.5, speed: 0.85, alive: true };
  let score = 0;
  let highScore = 0;
  let running = false;
  let paused = false;
  let animationFrame = 0;
  let lastTime = 0;
  let enemyFireTimer = 0;
  let countdownTimer = 0;
  let countdownSeconds = 0;
  let currentWave = 1;
  const MAX_WAVES = 10;
  let waveTransitioning = false;

  const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const setStatus = (value) => { status.textContent = value; };
  const setScore = () => {
    if (scoreDisplay) scoreDisplay.textContent = String(score).padStart(6, '0');
    if (score > highScore) {
      highScore = score;
      try { window.localStorage.setItem('flight-high-score', String(highScore)); } catch (error) { /* storage unavailable */ }
    }
    setHighScore();
  };
  const setHighScore = () => {
    if (highScoreDisplay) highScoreDisplay.textContent = String(highScore).padStart(6, '0');
  };
  const setWave = () => {
    if (waveDisplay) waveDisplay.textContent = `${String(currentWave).padStart(2, '0')} / ${MAX_WAVES}`;
  };
  const clearEntities = () => {
    stage.querySelectorAll('.game-entity').forEach((entity) => entity.remove());
    player.element = null;
  };
  const createEntity = (className, text) => {
    const entity = document.createElement('span');
    entity.className = `game-entity ${className}`;
    entity.textContent = text;
    stage.appendChild(entity);
    return entity;
  };
  const spawnEnemies = () => {
    enemies.length = 0;
    const waveSpeed = 1 + (currentWave - 1) * 0.08;
    for (let index = 0; index < 5; index += 1) {
      enemies.push({
        x: 0.58 + (index % 3) * 0.12,
        y: 0.2 + Math.floor(index / 3) * 0.25,
        approachSpeed: (0.026 + Math.random() * 0.014) * waveSpeed,
        strafe: 0.28 + Math.random() * 0.32,
        phase: index * 1.7 + Math.random() * 0.8,
        turnRate: 0.55 + Math.random() * 0.45,
        missileSpeed: 0.28 * waveSpeed,
        hp: 2,
        element: null,
      });
    }
  };
  const firePlayerMissile = () => {
    if (!running || paused || !player.alive) return;
    playerMissiles.push({ x: player.x + 0.03, y: player.y, speed: 1.2, element: null });
  };
  const fireEnemyMissiles = () => {
    if (!running || paused) return;
    enemies.forEach((enemy) => {
      enemyMissiles.push({ x: enemy.x - 0.02, y: enemy.y, speed: enemy.missileSpeed, element: null });
    });
  };
  const hitTest = (a, b, radius = 0.035) => distance(a, b) < radius;
  const gameOver = () => {
    running = false;
    paused = false;
    player.alive = false;
    window.clearInterval(enemyFireTimer);
    window.clearInterval(countdownTimer);
    window.cancelAnimationFrame(animationFrame);
    setStatus('GAME OVER');
  };
  const resetGame = () => {
    window.cancelAnimationFrame(animationFrame);
    window.clearInterval(enemyFireTimer);
    window.clearInterval(countdownTimer);
    playerMissiles.length = 0;
    enemyMissiles.length = 0;
    score = 0;
    try { highScore = Number(window.localStorage.getItem('flight-high-score') || 0); } catch (error) { highScore = 0; }
    currentWave = 1;
    countdownSeconds = 0;
    waveTransitioning = false;
    player.x = 0.12;
    player.y = 0.5;
    player.alive = true;
    spawnEnemies();
    clearEntities();
    setScore();
    setWave();
    setHighScore();
  };
  const startWaveCountdown = () => {
    if (waveTransitioning || currentWave >= MAX_WAVES) return;
    waveTransitioning = true;
    countdownSeconds = 10;
    setStatus(`NEXT WAVE IN ${countdownSeconds}`);
    countdownTimer = window.setInterval(() => {
      if (paused) return;
      countdownSeconds -= 1;
      if (countdownSeconds <= 0) {
        window.clearInterval(countdownTimer);
        currentWave += 1;
        waveTransitioning = false;
        spawnEnemies();
        setWave();
        setStatus('RUNNING');
      } else {
        setStatus(`NEXT WAVE IN ${countdownSeconds}`);
      }
    }, 1000);
  };
  const startGame = () => {
    resetGame();
    running = true;
    paused = false;
    setStatus('RUNNING');
    enemyFireTimer = window.setInterval(fireEnemyMissiles, 1000);
    lastTime = performance.now();
    animationFrame = window.requestAnimationFrame(update);
  };
  const togglePause = () => {
    if (!running) return;
    paused = !paused;
    setStatus(paused ? 'PAUSED' : 'RUNNING');
    if (!paused) {
      lastTime = performance.now();
      animationFrame = window.requestAnimationFrame(update);
    }
  };
  const movePlayer = (direction) => {
    if (!running || paused || !player.alive) return;
    const amount = 0.08;
    player.x = clamp(player.x + (direction.x || 0) * amount, 0.04, 0.96);
    player.y = clamp(player.y + (direction.y || 0) * amount, 0.06, 0.94);
  };
  const updateEntity = (item, className, text) => {
    if (!item.element) item.element = createEntity(className, text);
    item.element.style.left = `${item.x * 100}%`;
    item.element.style.top = `${item.y * 100}%`;
  };
  const update = (now) => {
    if (!running || paused) return;
    const delta = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    const direction = { x: 0, y: 0 };
    if (keys.has('ArrowLeft') || keys.has('a')) direction.x -= 1;
    if (keys.has('ArrowRight') || keys.has('d')) direction.x += 1;
    if (keys.has('ArrowUp') || keys.has('w')) direction.y -= 1;
    if (keys.has('ArrowDown') || keys.has('s')) direction.y += 1;
    player.x = clamp(player.x + direction.x * player.speed * delta, 0.04, 0.96);
    player.y = clamp(player.y + direction.y * player.speed * delta, 0.06, 0.94);
    if (keys.has(' ') || keys.has('f')) firePlayerMissile();

    const elapsed = now / 1000;
    enemies.forEach((enemy) => {
      const approachAngle = Math.atan2(player.y - enemy.y, player.x - enemy.x);
      const strafeAngle = Math.sin(elapsed * enemy.turnRate + enemy.phase) * enemy.strafe;
      const heading = approachAngle + strafeAngle;
      enemy.x = clamp(enemy.x + Math.cos(heading) * enemy.approachSpeed * delta, 0.2, 0.94);
      enemy.y = clamp(enemy.y + Math.sin(heading) * enemy.approachSpeed * delta, 0.08, 0.92);
      updateEntity(enemy, 'game-enemy', '✦');
    });
    playerMissiles.forEach((missile) => { missile.x += missile.speed * delta; });
    enemyMissiles.forEach((missile) => { missile.x -= missile.speed * delta; });
    for (let missileIndex = playerMissiles.length - 1; missileIndex >= 0; missileIndex -= 1) {
      const missile = playerMissiles[missileIndex];
      for (let enemyIndex = enemies.length - 1; enemyIndex >= 0; enemyIndex -= 1) {
        const enemy = enemies[enemyIndex];
        if (hitTest(missile, enemy)) {
          enemy.hp -= 1;
          playerMissiles.splice(missileIndex, 1);
          if (enemy.hp <= 0) {
            enemy.element?.remove();
            enemies.splice(enemyIndex, 1);
            score += 100;
            setScore();
          }
          break;
        }
      }
    }
    if (running && !waveTransitioning && enemies.length === 0) {
      if (currentWave >= MAX_WAVES) {
        running = false;
        window.clearInterval(enemyFireTimer);
        setStatus('MISSION COMPLETE');
        return;
      }
      startWaveCountdown();
    }
    for (let missileIndex = enemyMissiles.length - 1; missileIndex >= 0; missileIndex -= 1) {
      if (hitTest(enemyMissiles[missileIndex], player)) {
        enemyMissiles[missileIndex].element?.remove();
        enemyMissiles.splice(missileIndex, 1);
        gameOver();
        return;
      }
    }
    [playerMissiles, enemyMissiles].forEach((missiles) => {
      for (let index = missiles.length - 1; index >= 0; index -= 1) {
        if (missiles[index].x < 0 || missiles[index].x > 1) {
          missiles[index].element?.remove();
          missiles.splice(index, 1);
        }
      }
    });
    updateEntity(player, 'game-player', '');
    playerMissiles.forEach((missile) => updateEntity(missile, 'game-projectile game-player-projectile', ''));
    enemyMissiles.forEach((missile) => updateEntity(missile, 'game-projectile game-enemy-projectile', ''));
    animationFrame = window.requestAnimationFrame(update);
  };

  document.addEventListener('keydown', (event) => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(key)) event.preventDefault();
    keys.add(key);
    if (key === 'Enter') startGame();
  });
  document.addEventListener('keyup', (event) => keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key));
  stage.addEventListener('pointerdown', (event) => { if (event.target === stage) firePlayerMissile(); });
  document.querySelectorAll('[data-touch-direction]').forEach((button) => {
    button.addEventListener('pointerdown', () => {
      const direction = button.dataset.touchDirection;
      if (direction === 'fire') firePlayerMissile();
      else movePlayer({ up: { y: -1 }, down: { y: 1 }, left: { x: -1 }, right: { x: 1 } }[direction]);
    });
  });
  gameControls.addEventListener('click', (event) => {
    const action = event.target.closest('[data-game-action]')?.dataset.gameAction;
    if (action === 'start' || action === 'restart') startGame();
    if (action === 'pause') togglePause();
  });
  resetGame();
});
