// 坦克大战游戏
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// 游戏常量
const TILE = 48;
const COLS = 13; // 624/48
const ROWS = 13;
const W = COLS * TILE;
const H = ROWS * TILE;

// 方向
const UP = 0, RIGHT = 1, DOWN = 2, LEFT = 3;
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];

// 地图元素
const EMPTY = 0, BRICK = 1, STEEL = 2, WATER = 3, BASE = 4;

// 游戏状态
let score, lives, level, player, enemies, bullets, particles, map;
let keys = {};
let gameRunning = false;
let enemySpawnTimer = 0;
let enemiesPerLevel = 5;
let enemyCount = 0;
let spawned = 0;

// ===== 地图生成 =====
function generateMap() {
    let m = [];
    for (let r = 0; r < ROWS; r++) {
        m[r] = [];
        for (let c = 0; c < COLS; c++) {
            m[r][c] = EMPTY;
        }
    }
    // 随机放置砖块和钢块
    let count = 30 + level * 8;
    for (let i = 0; i < count; i++) {
        let x = 1 + Math.floor(Math.random() * (COLS - 2));
        let y = 1 + Math.floor(Math.random() * (ROWS - 4));
        let type = Math.random() < 0.7 ? BRICK : (Math.random() < 0.5 ? STEEL : WATER);
        // 放置 1x1 或 2x2
        let sz = Math.random() < 0.4 ? 2 : 1;
        for (let dy = 0; dy < sz; dy++) {
            for (let dx = 0; dx < sz; dx++) {
                if (x + dx < COLS - 1 && y + dy < ROWS - 3) {
                    m[y + dy][x + dx] = type;
                }
            }
        }
    }
    // 基地
    m[ROWS - 1][Math.floor(COLS / 2)] = BASE;
    return m;
}

// ===== 碰撞检测 =====
function tileBlocked(px, py) {
    let tx = Math.floor(px / TILE);
    let ty = Math.floor(py / TILE);
    if (tx < 0 || tx >= COLS || ty < 0 || ty >= ROWS) return true;
    let t = map[ty][tx];
    return t === BRICK || t === STEEL || t === WATER;
}

function canMove(x, y, size) {
    let s = size - 4;
    let half = s / 2;
    return !tileBlocked(x - half, y - half) &&
           !tileBlocked(x + half, y - half) &&
           !tileBlocked(x - half, y + half) &&
           !tileBlocked(x + half, y + half);
}

function boxHit(a, b) {
    return Math.abs(a.x - b.x) < (a.size + b.size) / 2 &&
           Math.abs(a.y - b.y) < (a.size + b.size) / 2;
}

// ===== 创建对象 =====
function makePlayer() {
    return {
        x: Math.floor(COLS / 2) * TILE + TILE / 2,
        y: (ROWS - 2) * TILE + TILE / 2,
        dir: UP, size: TILE - 4, speed: 2.2,
        cooldown: 0, alive: true, respawn: 0
    };
}

function makeEnemy() {
    let cols = [1, Math.floor(COLS / 2), COLS - 2];
    let x = cols[Math.floor(Math.random() * cols.length)] * TILE + TILE / 2;
    return {
        x: x, y: TILE / 2 + TILE,
        dir: DOWN, size: TILE - 4, speed: 1 + level * 0.2,
        cooldown: 0, alive: true,
        aiTimer: 0, aiDir: DOWN
    };
}

// ===== 初始化 =====
function initLevel() {
    map = generateMap();
    player = makePlayer();
    enemies = [];
    bullets = [];
    particles = [];
    enemySpawnTimer = 0;
    enemyCount = enemiesPerLevel + level * 3;
    spawned = 0;
}

function initGame() {
    score = 0; lives = 3; level = 1;
    initLevel();
    updateHUD();
}

function updateHUD() {
    document.getElementById('score').textContent = score;
    document.getElementById('level').textContent = level;
    document.getElementById('lives').textContent = lives;
}

// ===== 粒子特效 =====
function addExplosion(x, y, color, count) {
    for (let i = 0; i < (count || 10); i++) {
        let angle = Math.random() * Math.PI * 2;
        let spd = 1 + Math.random() * 3;
        particles.push({
            x, y, vx: Math.cos(angle) * spd, vy: Math.sin(angle) * spd,
            life: 20 + Math.floor(Math.random() * 15),
            color: color || '#e94560', size: 2 + Math.random() * 3
        });
    }
}

// ===== 射击 =====
function shoot(tank, isPlayer) {
    if (tank.cooldown > 0) return;
    tank.cooldown = isPlayer ? 15 : 30 + Math.floor(Math.random() * 20);
    bullets.push({
        x: tank.x + DX[tank.dir] * TILE / 2,
        y: tank.y + DY[tank.dir] * TILE / 2,
        dir: tank.dir, speed: 4.5,
        isPlayer: isPlayer, size: 6
    });
}

// ===== 更新 =====
function update() {
    // --- 玩家 ---
    if (player.alive) {
        let moved = false;
        if (keys['ArrowUp'] || keys['KeyW']) { player.dir = UP; moved = true; }
        else if (keys['ArrowDown'] || keys['KeyS']) { player.dir = DOWN; moved = true; }
        else if (keys['ArrowLeft'] || keys['KeyA']) { player.dir = LEFT; moved = true; }
        else if (keys['ArrowRight'] || keys['KeyD']) { player.dir = RIGHT; moved = true; }

        if (moved) {
            let nx = player.x + DX[player.dir] * player.speed;
            let ny = player.y + DY[player.dir] * player.speed;
            if (canMove(nx, ny, player.size)) { player.x = nx; player.y = ny; }
        }
        if (keys['Space']) shoot(player, true);
        if (player.cooldown > 0) player.cooldown--;
    } else {
        player.respawn--;
        if (player.respawn <= 0) {
            player = makePlayer();
        }
    }

    // --- 敌人生成 ---
    enemySpawnTimer++;
    if (enemySpawnTimer > 90 && enemies.length < 4 && spawned < enemyCount) {
        enemies.push(makeEnemy());
        spawned++;
        enemySpawnTimer = 0;
    }

    // --- 敌人AI ---
    for (let i = enemies.length - 1; i >= 0; i--) {
        let e = enemies[i];
        if (!e.alive) { enemies.splice(i, 1); continue; }
        e.aiTimer--;
        if (e.aiTimer <= 0) {
            e.aiDir = Math.floor(Math.random() * 4);
            e.aiTimer = 40 + Math.floor(Math.random() * 60);
        }
        e.dir = e.aiDir;
        let nx = e.x + DX[e.dir] * e.speed;
        let ny = e.y + DY[e.dir] * e.speed;
        if (canMove(nx, ny, e.size)) { e.x = nx; e.y = ny; }
        else { e.aiTimer = 0; }

        if (Math.random() < 0.015 + level * 0.003) shoot(e, false);
        if (e.cooldown > 0) e.cooldown--;
    }

    // --- 子弹 ---
    for (let i = bullets.length - 1; i >= 0; i--) {
        let b = bullets[i];
        b.x += DX[b.dir] * b.speed;
        b.y += DY[b.dir] * b.speed;

        // 出界
        if (b.x < 0 || b.x > W || b.y < 0 || b.y > H) {
            addExplosion(b.x, b.y, '#999', 4);
            bullets.splice(i, 1);
            continue;
        }

        // 命中地形
        let tx = Math.floor(b.x / TILE);
        let ty = Math.floor(b.y / TILE);
        if (tx >= 0 && tx < COLS && ty >= 0 && ty < ROWS) {
            let t = map[ty][tx];
            if (t === BRICK) {
                map[ty][tx] = EMPTY;
                addExplosion(b.x, b.y, '#b45309', 8);
                bullets.splice(i, 1);
                continue;
            }
            if (t === STEEL) {
                addExplosion(b.x, b.y, '#aaa', 4);
                bullets.splice(i, 1);
                continue;
            }
            if (t === BASE) {
                map[ty][tx] = EMPTY;
                addExplosion(b.x, b.y, '#fbbf24', 20);
                bullets.splice(i, 1);
                gameOver();
                return;
            }
        }

        // 玩家子弹打敌人
        if (b.isPlayer) {
            for (let e of enemies) {
                if (boxHit(b, e)) {
                    e.alive = false;
                    addExplosion(e.x, e.y, '#ef4444', 18);
                    bullets.splice(i, 1);
                    score += 100;
                    updateHUD();
                    break;
                }
            }
        } else {
            // 敌人子弹打玩家
            if (player.alive && boxHit(b, player)) {
                addExplosion(player.x, player.y, '#22c55e', 18);
                bullets.splice(i, 1);
                lives--;
                updateHUD();
                player.alive = false;
                player.respawn = 60;
                if (lives <= 0) {
                    gameOver();
                    return;
                }
            }
        }
    }

    // --- 粒子 ---
    for (let i = particles.length - 1; i >= 0; i--) {
        let p = particles[i];
        p.x += p.vx; p.y += p.vy;
        p.vx *= 0.94; p.vy *= 0.94;
        p.life--;
        if (p.life <= 0) particles.splice(i, 1);
    }

    // --- 过关检测 ---
    if (spawned >= enemyCount && enemies.length === 0) {
        level++;
        score += 500;
        initLevel();
        updateHUD();
    }
}

// ===== 绘制 =====
function drawTank(tank, bodyColor, turretColor) {
    if (!tank.alive) return;
    ctx.save();
    ctx.translate(tank.x, tank.y);
    ctx.rotate(tank.dir * Math.PI / 2);

    // 履带
    ctx.fillStyle = '#333';
    ctx.fillRect(-tank.size / 2 - 3, -tank.size / 2, 5, tank.size);
    ctx.fillRect(tank.size / 2 - 2, -tank.size / 2, 5, tank.size);

    // 车体
    ctx.fillStyle = bodyColor;
    ctx.fillRect(-tank.size / 2 + 3, -tank.size / 2, tank.size - 6, tank.size);

    // 炮塔
    ctx.fillStyle = turretColor;
    ctx.beginPath();
    ctx.arc(0, 0, tank.size / 4, 0, Math.PI * 2);
    ctx.fill();

    // 炮管
    ctx.fillStyle = '#ddd';
    ctx.fillRect(-2, -tank.size / 2 - 6, 4, tank.size / 2 + 2);

    ctx.restore();
}

function draw() {
    ctx.clearRect(0, 0, W, H);

    // 地图
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            let t = map[r][c];
            let x = c * TILE, y = r * TILE;
            if (t === BRICK) {
                ctx.fillStyle = '#b45309';
                ctx.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
                ctx.strokeStyle = '#78350f';
                ctx.strokeRect(x + 1, y + 1, TILE - 2, TILE - 2);
            } else if (t === STEEL) {
                ctx.fillStyle = '#9ca3af';
                ctx.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
                ctx.fillStyle = '#d1d5db';
                ctx.fillRect(x + 5, y + 5, TILE - 10, TILE - 10);
            } else if (t === WATER) {
                ctx.fillStyle = '#1d4ed8';
                ctx.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
                ctx.fillStyle = '#3b82f6';
                ctx.fillRect(x + 6, y + 8, 10, 4);
                ctx.fillRect(x + 20, y + 20, 12, 4);
                ctx.fillRect(x + 8, y + 32, 8, 4);
            } else if (t === BASE) {
                ctx.fillStyle = '#fbbf24';
                ctx.beginPath();
                ctx.arc(x + TILE / 2, y + TILE / 2, TILE / 3, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#b91c1c';
                ctx.font = 'bold 20px sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText('★', x + TILE / 2, y + TILE / 2 + 7);
                ctx.textAlign = 'start';
            }
        }
    }

    // 坦克
    if (player.alive) {
        drawTank(player, '#22c55e', '#4ade80');
    }
    for (let e of enemies) {
        drawTank(e, '#ef4444', '#f87171');
    }

    // 子弹
    for (let b of bullets) {
        ctx.fillStyle = b.isPlayer ? '#fbbf24' : '#f87171';
        ctx.beginPath();
        ctx.arc(b.x, b.y, 3, 0, Math.PI * 2);
        ctx.fill();
    }

    // 粒子
    for (let p of particles) {
        ctx.globalAlpha = Math.max(0, p.life / 30);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // 信息
    ctx.fillStyle = '#94a3b8';
    ctx.font = '13px monospace';
    ctx.fillText('敌人: ' + enemies.length + '/' + (enemyCount - spawned + enemies.length), 8, H - 8);
}

// ===== 游戏循环 =====
function gameLoop() {
    if (!gameRunning) return;
    update();
    draw();
    requestAnimationFrame(gameLoop);
}

function gameOver() {
    gameRunning = false;
    document.getElementById('finalScore').textContent = score;
    document.getElementById('gameOverScreen').style.display = 'flex';
}

// ===== 输入 =====
document.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
    }
});
document.addEventListener('keyup', e => { keys[e.code] = false; });

// ===== 按钮 =====
document.getElementById('startBtn').addEventListener('click', () => {
    document.getElementById('startScreen').style.display = 'none';
    initGame();
    gameRunning = true;
    gameLoop();
});

document.getElementById('restartBtn').addEventListener('click', () => {
    document.getElementById('gameOverScreen').style.display = 'none';
    initGame();
    gameRunning = true;
    gameLoop();
});
