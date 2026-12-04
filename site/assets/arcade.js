/* ==========================================================================
   .arcade : 5 jeux écrits à la main, avec une touche informatique
   Packet Snake · Ping · Démineur · Firewall · Quiz Binaire
   ========================================================================== */
(() => {
    'use strict';

    const $ = (s, r = document) => r.querySelector(s);
    const stage = $('#stage');
const gameslot = $('#gameslot');
    const menu = $('#menu');
    const hudTitle = $('#hud-title');
    const hudInfo = $('#hud-info');
    const backBtn = $('#back-games');
    const rnd = n => Math.floor(Math.random() * n);
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const COLORS = ['#feda75', '#fa7e1e', '#d62976', '#962fbf', '#4f5bd5'];

    const best = k => { try { return Number(localStorage.getItem('arcade-' + k)) || 0; } catch (e) { return 0; } };
    const setBest = (k, v) => { try { localStorage.setItem('arcade-' + k, String(v)); } catch (e) { /* ignoré */ } };

    /* ---------- Outils communs ---------- */
    function makeCanvas(root, w, h) {
        const c = document.createElement('canvas');
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        c.width = w * dpr; c.height = h * dpr;
        c.className = 'game-canvas';
        c.style.maxWidth = w + 'px';
        c.style.aspectRatio = w + ' / ' + h;
        root.appendChild(c);
        const ctx = c.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        return c;
    }
    function overlay(root, title, sub, label, fn) {
        root.querySelectorAll('.ov').forEach(o => o.remove());
        const o = document.createElement('div');
        o.className = 'ov';
        const h = document.createElement('h3'); h.textContent = title;
        const p = document.createElement('p'); p.textContent = sub;
        o.append(h, p);
        if (label) {
            const b = document.createElement('button');
            b.className = 'btn btn-primary'; b.type = 'button'; b.textContent = label;
            b.addEventListener('click', () => { o.remove(); fn && fn(); });
            o.appendChild(b);
            setTimeout(() => b.focus(), 50);
        }
        root.appendChild(o);
        return o;
    }
    function rafLoop(fn) {
        let raf = 0, last = 0, alive = false;
        const frame = t => {
            if (!alive) return;
            const f = Math.min(3, (t - last) / 16.67);
            last = t;
            fn(f);
            raf = requestAnimationFrame(frame);
        };
        return {
            start() { alive = true; last = performance.now(); raf = requestAnimationFrame(frame); },
            stop() { alive = false; cancelAnimationFrame(raf); }
        };
    }
    const roundRect = (g, x, y, w, h, r) => {
        g.beginPath();
        g.moveTo(x + r, y);
        g.arcTo(x + w, y, x + w, y + h, r);
        g.arcTo(x + w, y + h, x, y + h, r);
        g.arcTo(x, y + h, x, y, r);
        g.arcTo(x, y, x + w, y, r);
        g.closePath();
    };

    /* ==========================================================
       1. PACKET SNAKE : mange les paquets, évite les murs et ta queue
       ========================================================== */
    const GAMES = {};
    GAMES.snake = {
        name: 'Packet Snake',
        desc: 'Avale les paquets, évite les murs et ta propre queue.',
        icon: 'fa-network-wired',
        start(root, api) {
            const N = 20, CELL = 22, S = N * CELL;
            const cv = makeCanvas(root, S, S);
            const g = cv.getContext('2d');
            let snake, dir, queued, food, score, delay, state = 'ready', timer = 0;
            const KEYS = { ArrowUp: [0, -1], w: [0, -1], z: [0, -1], ArrowDown: [0, 1], s: [0, 1], ArrowLeft: [-1, 0], a: [-1, 0], q: [-1, 0], ArrowRight: [1, 0], d: [1, 0] };

            const place = () => {
                let p;
                do { p = { x: rnd(N), y: rnd(N) }; } while (snake.some(s => s.x === p.x && s.y === p.y));
                food = p;
            };
            const hud = () => api.hud('Score ' + score + ' · Record ' + api.best('snake'));
            function reset() {
                snake = [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }];
                dir = queued = { x: 1, y: 0 };
                score = 0; delay = 125; state = 'ready';
                place(); hud(); draw();
            }
            function turn(k) {
                const m = KEYS[k];
                if (!m) return false;
                const nd = { x: m[0], y: m[1] };
                if (nd.x === -dir.x && nd.y === -dir.y) return true; // pas de demi-tour
                queued = nd;
                return true;
            }
            function step() {
                dir = queued;
                const h = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
                if (h.x < 0 || h.y < 0 || h.x >= N || h.y >= N || snake.some(s => s.x === h.x && s.y === h.y)) return die();
                snake.unshift(h);
                if (h.x === food.x && h.y === food.y) { score++; delay = Math.max(55, delay - 5); place(); hud(); }
                else snake.pop();
                draw();
            }
            function loop() {
                step();
                if (state === 'run') timer = setTimeout(loop, delay);
            }
            function start() {
                root.querySelectorAll('.ov').forEach(o => o.remove());
                if (state === 'run') return;
                state = 'run';
                loop();
            }
            function die() {
                state = 'over';
                clearTimeout(timer);
                setBest('snake', Math.max(api.best('snake'), score));
                hud(); draw();
                overlay(root, 'Game over', 'Tu as avalé ' + score + ' paquet(s).', 'Rejouer', () => { reset(); start(); });
            }
            function draw() {
                g.fillStyle = '#0b0c12';
                g.fillRect(0, 0, S, S);
                g.strokeStyle = 'rgba(255,255,255,0.04)';
                g.lineWidth = 1;
                g.beginPath();
                for (let i = 0; i <= N; i++) { g.moveTo(i * CELL, 0); g.lineTo(i * CELL, S); g.moveTo(0, i * CELL); g.lineTo(S, i * CELL); }
                g.stroke();
                // Paquet
                const pulse = Math.sin(performance.now() / 150) * 1.6;
                g.shadowColor = '#d62976'; g.shadowBlur = 16;
                g.fillStyle = '#fa7e1e';
                g.beginPath();
                g.arc(food.x * CELL + CELL / 2, food.y * CELL + CELL / 2, CELL * 0.3 + pulse * 0.5, 0, Math.PI * 2);
                g.fill();
                g.shadowBlur = 0;
                // Serpent : dégradé Instagram de la queue à la tête
                snake.forEach((s, i) => {
                    if (i === 0) { g.fillStyle = '#ffffff'; g.shadowColor = '#4f5bd5'; g.shadowBlur = 12; }
                    else { g.fillStyle = COLORS[Math.min(COLORS.length - 1, Math.floor(i / snake.length * COLORS.length))]; g.shadowBlur = 0; }
                    roundRect(g, s.x * CELL + 2, s.y * CELL + 2, CELL - 4, CELL - 4, 6);
                    g.fill();
                });
                g.shadowBlur = 0;
            }

            const onKey = e => {
                const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
                if (!root.isConnected) return;
                if (KEYS[k]) { e.preventDefault(); turn(k); if (state === 'ready') start(); }
                else if (k === ' ' && state === 'ready') { e.preventDefault(); start(); }
            };
            document.addEventListener('keydown', onKey);

            // Glisser sur mobile
            let sx = 0, sy = 0;
            cv.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; });
            cv.addEventListener('pointerup', e => {
                const dx = e.clientX - sx, dy = e.clientY - sy;
                if (Math.hypot(dx, dy) < 16) { if (state === 'ready') start(); return; }
                const k = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'ArrowRight' : 'ArrowLeft') : (dy > 0 ? 'ArrowDown' : 'ArrowUp');
                turn(k);
                if (state === 'ready') start();
            });

            reset();
            overlay(root, 'Packet Snake', 'Flèches ou ZQSD pour diriger · glisse sur mobile', 'Démarrer', start);
            return { destroy() { document.removeEventListener('keydown', onKey); clearTimeout(timer); state = 'over'; } };
        }
    };

    /* ==========================================================
       2. PING : renvoie la balle, premier à 7 points
       ========================================================== */
    GAMES.pong = {
        name: 'Ping',
        desc: 'Renvoie la balle contre l’IA. Premier à 7 points.',
        icon: 'fa-table-tennis-paddle-ball',
        start(root, api) {
            const W = 600, H = 400, PH = 84, PW = 10;
            const cv = makeCanvas(root, W, H);
            const g = cv.getContext('2d');
            let py, ay, bx, by, vx, vy, sp, pl, ai, state = 'ready', mouseY = null;
            const keys = {};

            function serve(dir) {
                bx = W / 2; by = H / 2; sp = 5.2;
                const a = Math.random() * 0.6 - 0.3;
                vx = dir * sp * Math.cos(a); vy = sp * Math.sin(a);
            }
            const hud = () => api.hud('Toi ' + pl + ' · IA ' + ai + ' · premier à 7');
            function reset() {
                py = ay = H / 2 - PH / 2; pl = 0; ai = 0; state = 'ready';
                serve(Math.random() < 0.5 ? 1 : -1); hud(); draw();
            }
            function bounce(top) {
                const rel = (by - top) / PH - 0.5;
                vy = rel * 9;
                sp = Math.min(13, sp + 0.25);
                const m = Math.hypot(vx, vy);
                vx = vx / m * sp; vy = vy / m * sp;
            }
            function point(dir) {
                hud();
                if (pl >= 7 || ai >= 7) {
                    state = 'over';
                    overlay(root, pl > ai ? 'Gagné !' : 'Perdu…', 'Score final : ' + pl + ' – ' + ai, 'Rejouer', () => { reset(); start(); });
                    return;
                }
                serve(dir);
            }
            function step(f) {
                if (keys.ArrowUp) py -= 7 * f;
                if (keys.ArrowDown) py += 7 * f;
                if (mouseY !== null) py = mouseY - PH / 2;
                py = clamp(py, 0, H - PH);
                // L'IA suit la balle, avec une vitesse limitée (elle peut rater)
                const target = by - PH / 2 + Math.sin(performance.now() / 260) * 10;
                ay += clamp(target - ay, -4.4 * f, 4.4 * f);
                ay = clamp(ay, 0, H - PH);

                bx += vx * f; by += vy * f;
                if (by < 6) { by = 6; vy = Math.abs(vy); }
                if (by > H - 6) { by = H - 6; vy = -Math.abs(vy); }
                // Raquette du joueur
                if (vx < 0 && bx - 6 <= 20 + PW && bx - 6 >= 20 && by >= py && by <= py + PH) { bx = 20 + PW + 6; vx = Math.abs(vx); bounce(py); }
                // Raquette de l'IA
                if (vx > 0 && bx + 6 >= W - 20 - PW && bx + 6 <= W - 20 && by >= ay && by <= ay + PH) { bx = W - 20 - PW - 6; vx = -Math.abs(vx); bounce(ay); }
                if (bx < -10) { ai++; point(-1); }
                if (bx > W + 10) { pl++; point(1); }
            }
            function draw() {
                g.fillStyle = '#0b0c12'; g.fillRect(0, 0, W, H);
                g.setLineDash([10, 12]); g.strokeStyle = 'rgba(255,255,255,0.14)'; g.lineWidth = 3;
                g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke(); g.setLineDash([]);
                g.font = '700 64px Poppins, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'top';
                g.fillStyle = 'rgba(255,255,255,0.12)';
                g.fillText(String(pl), W / 4, 14); g.fillText(String(ai), (W * 3) / 4, 14);
                const grad = (y) => { const gr = g.createLinearGradient(0, y, 0, y + PH); gr.addColorStop(0, '#feda75'); gr.addColorStop(0.5, '#d62976'); gr.addColorStop(1, '#4f5bd5'); return gr; };
                g.fillStyle = grad(py); roundRect(g, 20, py, PW, PH, 5); g.fill();
                g.fillStyle = grad(ay); roundRect(g, W - 20 - PW, ay, PW, PH, 5); g.fill();
                g.shadowColor = '#007bff'; g.shadowBlur = 18; g.fillStyle = '#ffffff';
                g.beginPath(); g.arc(bx, by, 7, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
            }
            function start() {
                root.querySelectorAll('.ov').forEach(o => o.remove());
                if (state === 'run') return;
                state = 'run';
            }

            const loop = rafLoop(f => { if (state === 'run') step(f); draw(); });
            const kd = e => { if (!root.isConnected) return; if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); keys[e.key] = true; if (state === 'ready') start(); } };
            const ku = e => { keys[e.key] = false; };
            const toCanvas = e => { const r = cv.getBoundingClientRect(); mouseY = (e.clientY - r.top) * (H / r.height); if (state === 'ready') start(); };
            document.addEventListener('keydown', kd);
            document.addEventListener('keyup', ku);
            cv.addEventListener('pointermove', toCanvas);
            cv.addEventListener('pointerdown', toCanvas);
            cv.addEventListener('pointerleave', () => { mouseY = null; });

            reset();
            overlay(root, 'Ping', 'Souris, doigt ou flèches haut/bas pour bouger la raquette', 'Démarrer', start);
            loop.start();
            return {
                destroy() {
                    loop.stop();
                    document.removeEventListener('keydown', kd);
                    document.removeEventListener('keyup', ku);
                }
            };
        }
    };

    /* ==========================================================
       3. DÉMINEUR : découvre les cases, évite les bugs (mines)
       ========================================================== */
    GAMES.mines = {
        name: 'Démineur',
        desc: 'Découvre les cases sans faire sauter le serveur.',
        icon: 'fa-bomb',
        start(root, api) {
            const N = 10, MINES = 14;
            let board, open, flag, state, t0 = 0, tick = 0, suppress = false;
            const info = document.createElement('div');
            info.className = 'minfo';
            const left = document.createElement('span');
            const time = document.createElement('span');
            info.append(left, time);
            const grid = document.createElement('div');
            grid.className = 'mgrid';
            grid.style.gridTemplateColumns = `repeat(${N}, 1fr)`;
            root.append(info, grid);

            const cells = [];
            for (let i = 0; i < N * N; i++) {
                const c = document.createElement('button');
                c.type = 'button';
                c.className = 'mcell';
                c.setAttribute('aria-label', 'Case ' + (i + 1));
                c.addEventListener('click', () => { if (suppress) { suppress = false; return; } reveal(i); });
                c.addEventListener('contextmenu', e => { e.preventDefault(); toggleFlag(i); });
                let lp = 0;
                c.addEventListener('pointerdown', e => {
                    if (e.pointerType !== 'touch') return;
                    lp = setTimeout(() => { suppress = true; toggleFlag(i); }, 420);
                });
                const cancel = () => clearTimeout(lp);
                c.addEventListener('pointerup', cancel);
                c.addEventListener('pointerleave', cancel);
                grid.appendChild(c);
                cells.push(c);
            }
            const nb = i => {
                const x = i % N, y = Math.floor(i / N), out = [];
                for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                    if (!dx && !dy) continue;
                    const nx = x + dx, ny = y + dy;
                    if (nx >= 0 && ny >= 0 && nx < N && ny < N) out.push(ny * N + nx);
                }
                return out;
            };
            function newGame() {
                board = new Array(N * N).fill(0);
                open = new Array(N * N).fill(false);
                flag = new Array(N * N).fill(false);
                state = 'ready';
                clearInterval(tick);
                render(); hud();
            }
            function place(safe) {
                const pool = [];
                for (let i = 0; i < N * N; i++) if (i !== safe) pool.push(i);
                shuffle(pool);
                for (let k = 0; k < MINES; k++) board[pool[k]] = -1;
                for (let i = 0; i < N * N; i++) if (board[i] !== -1) board[i] = nb(i).filter(j => board[j] === -1).length;
            }
            function flood(i) {
                const q = [i];
                while (q.length) {
                    const c = q.pop();
                    if (open[c] || flag[c]) continue;
                    open[c] = true;
                    if (board[c] === 0) nb(c).forEach(n => { if (!open[n]) q.push(n); });
                }
            }
            function reveal(i) {
                if (state === 'over' || state === 'won' || open[i] || flag[i]) return;
                if (state === 'ready') {
                    place(i); state = 'run'; t0 = Date.now();
                    tick = setInterval(hud, 500);
                }
                if (board[i] === -1) {
                    open[i] = true; state = 'over'; clearInterval(tick);
                    board.forEach((v, j) => { if (v === -1) open[j] = true; });
                    render(); hud();
                    overlay(root, 'Boum 💥', 'Un serveur a explosé. Réessaie !', 'Rejouer', newGame);
                    return;
                }
                flood(i);
                render(); hud();
                checkWin();
            }
            function toggleFlag(i) {
                if (state === 'over' || state === 'won' || open[i]) return;
                flag[i] = !flag[i];
                render(); hud();
            }
            function checkWin() {
                const ok = board.every((v, j) => v === -1 || open[j]);
                if (!ok) return;
                state = 'won'; clearInterval(tick);
                const secs = Math.floor((Date.now() - t0) / 1000);
                const bestT = api.best('mines');
                if (!bestT || secs < bestT) setBest('mines', secs);
                hud();
                overlay(root, 'Gagné ! 🎉', 'Temps : ' + secs + ' s' + (!bestT || secs < bestT ? ' · nouveau record !' : ''), 'Rejouer', newGame);
            }
            const COL = ['', '#4f8dff', '#3ddc97', '#ff6b8a', '#9d8cff', '#fa7e1e', '#22d3ee', '#f5f5f7', '#a3a3b2'];
            function render() {
                cells.forEach((c, i) => {
                    c.className = 'mcell';
                    c.textContent = '';
                    c.style.color = '';
                    if (open[i]) {
                        c.classList.add('open');
                        if (board[i] === -1) { c.classList.add('mine'); c.textContent = '💣'; }
                        else if (board[i] > 0) { c.textContent = board[i]; c.style.color = COL[board[i]]; }
                    } else if (flag[i]) {
                        c.textContent = '🚩';
                    }
                });
            }
            function hud() {
                const f = flag.filter(Boolean).length;
                left.textContent = '💣 ' + (MINES - f);
                const secs = state === 'run' ? Math.floor((Date.now() - t0) / 1000) : 0;
                time.textContent = '⏱ ' + secs + ' s';
                api.hud('Mines restantes ' + (MINES - f) + ' · Record ' + (api.best('mines') || '–') + ' s');
            }

            newGame();
            overlay(root, 'Démineur', 'Clic gauche : révéler · clic droit (ou appui long) : drapeau', 'Démarrer', () => {});
            return { destroy() { clearInterval(tick); } };
        }
    };

    /* ==========================================================
       4. FIREWALL : bloque les paquets malveillants, laisse passer les autres
       ========================================================== */
    GAMES.firewall = {
        name: 'Firewall',
        desc: 'Clique sur les paquets malveillants. Ne bloque pas le trafic légitime.',
        icon: 'fa-shield-halved',
        start(root, api) {
            const W = 480, H = 560, BAR = H - 64;
            const cv = makeCanvas(root, W, H);
            const g = cv.getContext('2d');
            const OK = ['HTTPS', 'DNS', 'SMTP', 'SSH', 'HTTP', 'NTP'];
            const BAD = ['MALWARE', 'SQLi', 'DDoS', 'BRUTE', 'VIRUS', 'ROOTKIT'];
            let pk, lives, score, level, spawnT, flashes, bursts, state = 'ready';
            const loop = rafLoop(f => { if (state === 'run') step(f); draw(); });

            const hud = () => api.hud('Score ' + score + ' · Vies ' + '♥'.repeat(lives) + ' · Niveau ' + level + ' · Record ' + api.best('fw'));
            function reset() {
                pk = []; lives = 3; score = 0; level = 1; spawnT = 0; flashes = []; bursts = []; state = 'ready';
                hud(); draw();
            }
            function spawn() {
                const bad = Math.random() < 0.35;
                const list = bad ? BAD : OK;
                pk.push({
                    x: 40 + Math.random() * (W - 110), y: -30,
                    v: (0.9 + level * 0.22) * (0.8 + Math.random() * 0.5),
                    bad, label: list[rnd(list.length)], gone: false
                });
            }
            function step(f) {
                spawnT += f;
                const gap = Math.max(26, 84 - level * 7);
                if (spawnT > gap) { spawnT = 0; spawn(); }
                for (const p of pk) {
                    p.y += p.v * f;
                    if (p.y > BAR && !p.gone) {
                        p.gone = true;
                        if (p.bad) { lives--; flashes.push({ t: 0 }); hud(); }
                    }
                }
                pk = pk.filter(p => !p.gone || p.y < BAR + 60);
                for (const b of bursts) b.t += f;
                bursts = bursts.filter(b => b.t < 40);
                for (const fl of flashes) fl.t += f;
                flashes = flashes.filter(fl => fl.t < 22);
                if (score >= level * 10) { level++; hud(); }
                if (lives <= 0) over();
            }
            function over() {
                state = 'over';
                setBest('fw', Math.max(api.best('fw'), score));
                hud();
                overlay(root, 'Système compromis', 'Score : ' + score + ' · niveau ' + level, 'Rejouer', () => { reset(); start(); });
            }
            function hit(e) {
                const r = cv.getBoundingClientRect();
                const x = (e.clientX - r.left) * (W / r.width), y = (e.clientY - r.top) * (H / r.height);
                for (let i = pk.length - 1; i >= 0; i--) {
                    const p = pk[i];
                    if (p.gone) continue;
                    if (x > p.x - 4 && x < p.x + 96 && y > p.y - 14 && y < p.y + 14) {
                        p.gone = true;
                        if (p.bad) { score += 10; bursts.push({ x: p.x + 40, y: p.y, t: 0 }); }
                        else { lives--; flashes.push({ t: 0 }); }
                        hud();
                        if (lives <= 0) over();
                        return;
                    }
                }
            }
            function draw() {
                g.fillStyle = '#0a0b10'; g.fillRect(0, 0, W, H);
                // Grille de fond
                g.strokeStyle = 'rgba(255,255,255,0.03)';
                g.beginPath();
                for (let x = 0; x < W; x += 24) { g.moveTo(x, 0); g.lineTo(x, H); }
                for (let y = 0; y < H; y += 24) { g.moveTo(0, y); g.lineTo(W, y); }
                g.stroke();
                // Paquets
                g.font = '600 12px "JetBrains Mono", monospace';
                g.textBaseline = 'middle'; g.textAlign = 'left';
                for (const p of pk) {
                    if (p.gone) continue;
                    g.fillStyle = p.bad ? 'rgba(255,77,109,0.2)' : 'rgba(61,220,151,0.16)';
                    g.strokeStyle = p.bad ? '#ff4d6d' : '#3ddc97';
                    g.lineWidth = 1.5;
                    roundRect(g, p.x - 4, p.y - 13, 96, 26, 8); g.fill(); g.stroke();
                    g.fillStyle = p.bad ? '#ff8aa0' : '#7cffb2';
                    g.fillText(p.label, p.x + 6, p.y + 1);
                }
                // Mur de pare-feu
                const gr = g.createLinearGradient(0, BAR, W, BAR);
                gr.addColorStop(0, '#feda75'); gr.addColorStop(0.35, '#d62976'); gr.addColorStop(0.7, '#962fbf'); gr.addColorStop(1, '#4f5bd5');
                g.fillStyle = gr; g.shadowColor = '#d62976'; g.shadowBlur = 14;
                g.fillRect(0, BAR, W, 3);
                g.shadowBlur = 0;
                g.fillStyle = 'rgba(255,255,255,0.35)'; g.font = '600 12px Poppins, sans-serif';
                g.textAlign = 'center';
                g.fillText('PARE-FEU · ne laisse rien passer', W / 2, BAR + 20);
                // Bursts
                for (const b of bursts) {
                    const k = b.t / 40;
                    g.strokeStyle = `rgba(250,126,30,${1 - k})`; g.lineWidth = 2;
                    g.beginPath(); g.arc(b.x, b.y, 10 + k * 40, 0, Math.PI * 2); g.stroke();
                }
                // Flash rouge
                for (const fl of flashes) {
                    g.fillStyle = `rgba(255,40,80,${0.25 * (1 - fl.t / 22)})`;
                    g.fillRect(0, 0, W, H);
                }
            }
            function start() {
                root.querySelectorAll('.ov').forEach(o => o.remove());
                if (state === 'run') return;
                state = 'run';
            }
            const down = e => { if (state === 'ready') start(); if (state === 'run') hit(e); };
            cv.addEventListener('pointerdown', down);

            reset();
            overlay(root, 'Firewall', 'Clique les paquets rouges (malveillants). Les verts sont légitimes : ne les touche pas.', 'Démarrer', start);
            loop.start();
            return { destroy() { loop.stop(); } };
        }
    };

    /* ==========================================================
       5. QUIZ BINAIRE : conversions et calculs réseau, 15 s par question
       ========================================================== */
    GAMES.quiz = {
        name: 'Quiz Binaire',
        desc: 'Binaire, hexadécimal, masques : 10 questions, 15 s chacune.',
        icon: 'fa-binary',
        start(root, api) {
            const TOTAL = 10, TIME = 15;
            let qi = 0, score = 0, cur = null, answered = false, timerId = 0;
            const card = document.createElement('div');
            card.className = 'quiz';
            const bar = document.createElement('div');
            bar.className = 'qbar';
            bar.innerHTML = '<i></i>';
            const q = document.createElement('p');
            q.className = 'qtext';
            const choices = document.createElement('div');
            choices.className = 'qchoices';
            const foot = document.createElement('p');
            foot.className = 'qfoot';
            card.append(bar, q, choices, foot);
            root.appendChild(card);

            const distract = (ans, gen) => {
                const set = new Set([String(ans)]);
                let guard = 0;
                while (set.size < 4 && guard++ < 200) set.add(gen());
                return shuffle([...set]);
            };
            function make() {
                const t = rnd(3);
                if (t === 0) {
                    const n = rnd(256);
                    const bits = n.toString(2).padStart(8, '0').replace(/(.{4})(?=.)/, '$1 ');
                    return { text: `Quelle est la valeur décimale de ${bits} (binaire) ?`, ans: String(n), opts: distract(n, () => String(rnd(256))) };
                }
                if (t === 1) {
                    const n = rnd(256);
                    const hx = n.toString(16).toUpperCase().padStart(2, '0');
                    return { text: `Quelle est la valeur décimale de 0x${hx} (hexadécimal) ?`, ans: String(n), opts: distract(n, () => String(rnd(256))) };
                }
                const cidr = 24 + rnd(7);
                const hosts = Math.pow(2, 32 - cidr) - 2;
                return { text: `Combien d'hôtes utilisables dans un réseau /${cidr} ?`, ans: String(hosts), opts: distract(hosts, () => String(Math.pow(2, 32 - (24 + rnd(7))) - 2)) };
            }
            const hud = () => api.hud('Question ' + (qi + 1) + '/' + TOTAL + ' · Score ' + score + ' · Record ' + api.best('quiz'));
            function ask() {
                answered = false;
                cur = make();
                q.textContent = cur.text;
                foot.textContent = '';
                choices.innerHTML = '';
                cur.opts.forEach(o => {
                    const b = document.createElement('button');
                    b.type = 'button';
                    b.className = 'qopt';
                    b.textContent = o;
                    b.addEventListener('click', () => answer(b, o));
                    choices.appendChild(b);
                });
                hud();
                const t0 = Date.now();
                clearInterval(timerId);
                timerId = setInterval(() => {
                    const left = TIME - (Date.now() - t0) / 1000;
                    bar.firstElementChild.style.width = Math.max(0, left / TIME * 100) + '%';
                    if (left <= 0) answer(null, null);
                }, 100);
            }
            function answer(btn, val) {
                if (answered) return;
                answered = true;
                clearInterval(timerId);
                const ok = val === cur.ans;
                if (ok) score++;
                [...choices.children].forEach(b => {
                    b.disabled = true;
                    if (b.textContent === cur.ans) b.classList.add('good');
                    else if (b === btn) b.classList.add('bad');
                });
                foot.textContent = ok ? '✔ Bien joué !' : (btn ? '✖ Raté : la bonne réponse était ' + cur.ans : '⏱ Temps écoulé : ' + cur.ans);
                hud();
                setTimeout(() => {
                    if (!root.isConnected) return;
                    qi++;
                    if (qi < TOTAL) ask(); else end();
                }, 1200);
            }
            function end() {
                const bestS = api.best('quiz');
                if (score > bestS) setBest('quiz', score);
                overlay(root, score >= 8 ? 'Excellent 🏆' : 'Quiz terminé', 'Score : ' + score + ' / ' + TOTAL + (score > bestS ? ' · nouveau record !' : ''), 'Rejouer', () => { qi = 0; score = 0; ask(); });
                api.hud('Terminé · Score ' + score + '/' + TOTAL + ' · Record ' + api.best('quiz'));
            }

            overlay(root, 'Quiz Binaire', 'Clique sur la bonne réponse avant la fin de la barre.', 'Démarrer', ask);
            return { destroy() { clearInterval(timerId); } };
        }
    };

    /* ==========================================================
       Menu et ouverture des jeux
       ========================================================== */
    let current = null;
    const hudAPI = {
        hud: t => { hudInfo.textContent = t; },
        best: k => best(k),
        setBest: (k, v) => setBest(k, v)
    };

    function open(id) {
        const game = GAMES[id];
        if (!game) return;
        menu.hidden = true;
        stage.hidden = false;
        if (current && current.destroy) current.destroy();
        gameslot.innerHTML = '';
        const wrap = document.createElement('div');
        wrap.className = 'gwrap';
        gameslot.appendChild(wrap);
        hudTitle.textContent = game.name;
        hudInfo.textContent = '';
        current = game.start(wrap, hudAPI);
        stage.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    function close() {
        if (current && current.destroy) current.destroy();
        current = null;
        gameslot.innerHTML = '';
        stage.hidden = true;
        menu.hidden = false;
        hudTitle.textContent = 'Choisis un jeu';
        hudInfo.textContent = '';
        document.querySelector('#menu').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    const grid = $('#games');
    Object.entries(GAMES).forEach(([id, g]) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'gcard';
        card.innerHTML = '<span class="gicon"><i class="fas ' + g.icon + '"></i></span><h3></h3><p></p><span class="gplay">Jouer <i class="fas fa-play"></i></span>';
        card.querySelector('h3').textContent = g.name;
        card.querySelector('p').textContent = g.desc;
        card.addEventListener('click', () => open(id));
        grid.appendChild(card);
    });

    backBtn.addEventListener('click', close);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !stage.hidden) close(); });
})();
