/* ==========================================================================
   Salle d'arcade : 10 jeux écrits à la main, avec une touche informatique
   Packet Snake · Ping · Démineur · Firewall · Quiz Binaire
   Défragmenteur · Stack Overflow · Antivirus · Terminal Rush · 2048 Octets
   Chaque jeu s'affiche en quasi plein écran.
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
    const keyOf = e => (e.key.length === 1 ? e.key.toLowerCase() : e.key);
    const COLORS = ['#feda75', '#fa7e1e', '#d62976', '#962fbf', '#4f5bd5'];

    const best = k => { try { return Number(localStorage.getItem('arcade-' + k)) || 0; } catch (e) { return 0; } };
    const setBest = (k, v) => { try { localStorage.setItem('arcade-' + k, String(v)); } catch (e) { /* ignoré */ } };

    /* ---------- Outils communs ---------- */
    // Place réservée au HUD et aux marges autour du jeu (en px)
    const CHROME_H = 120;
    // Crée un canvas en coordonnées logiques w × h, affiché le plus grand possible.
    // La résolution interne suit la taille d'affichage pour rester net.
    function makeCanvas(root, w, h) {
        const c = document.createElement('canvas');
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const shown = Math.min(window.innerWidth - 32, (window.innerHeight - CHROME_H) * (w / h));
        let k = Math.max(1, shown / w) * dpr;
        if (w * k > 3200) k = 3200 / w;
        c.width = Math.round(w * k); c.height = Math.round(h * k);
        c.className = 'game-canvas';
        c.style.setProperty('--ar', String(w / h));
        c.style.aspectRatio = w + ' / ' + h;
        root.appendChild(c);
        c.getContext('2d').setTransform(k, 0, 0, k, 0, 0);
        return c;
    }
    // Convertit un événement pointeur en coordonnées logiques du canvas
    const toLocal = (cv, e, w, h) => {
        const r = cv.getBoundingClientRect();
        return { x: (e.clientX - r.left) * (w / r.width), y: (e.clientY - r.top) * (h / r.height) };
    };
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
    const clearOverlay = root => root.querySelectorAll('.ov').forEach(o => o.remove());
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
    const gridBg = (g, W, H, step, alpha) => {
        g.strokeStyle = `rgba(255,255,255,${alpha})`;
        g.lineWidth = 1;
        g.beginPath();
        for (let x = 0; x <= W; x += step) { g.moveTo(x, 0); g.lineTo(x, H); }
        for (let y = 0; y <= H; y += step) { g.moveTo(0, y); g.lineTo(W, y); }
        g.stroke();
    };
    // Petites étincelles réutilisées par plusieurs jeux
    function sparks(list, x, y, color, n = 14) {
        for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 3.5;
            list.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, c: color });
        }
    }
    function drawSparks(g, list, f, life = 36) {
        for (const p of list) {
            p.x += p.vx * f; p.y += p.vy * f; p.vy += 0.08 * f; p.t += f;
            g.globalAlpha = Math.max(0, 1 - p.t / life);
            g.fillStyle = p.c;
            g.fillRect(p.x - 2, p.y - 2, 4, 4);
        }
        g.globalAlpha = 1;
        return list.filter(p => p.t < life);
    }

    const GAMES = {};

    /* ==========================================================
       1. PACKET SNAKE : mange les paquets, évite les murs et ta queue
       ========================================================== */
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
                if (!m) return;
                const nd = { x: m[0], y: m[1] };
                if (nd.x === -dir.x && nd.y === -dir.y) return; // pas de demi-tour
                queued = nd;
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
                clearOverlay(root);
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
                gridBg(g, S, S, CELL, 0.04);
                const pulse = Math.sin(performance.now() / 150) * 1.6;
                g.shadowColor = '#d62976'; g.shadowBlur = 16;
                g.fillStyle = '#fa7e1e';
                g.beginPath();
                g.arc(food.x * CELL + CELL / 2, food.y * CELL + CELL / 2, CELL * 0.3 + pulse * 0.5, 0, Math.PI * 2);
                g.fill();
                g.shadowBlur = 0;
                snake.forEach((s, i) => {
                    if (i === 0) { g.fillStyle = '#ffffff'; g.shadowColor = '#4f5bd5'; g.shadowBlur = 12; }
                    else { g.fillStyle = COLORS[Math.min(COLORS.length - 1, Math.floor(i / snake.length * COLORS.length))]; g.shadowBlur = 0; }
                    roundRect(g, s.x * CELL + 2, s.y * CELL + 2, CELL - 4, CELL - 4, 6);
                    g.fill();
                });
                g.shadowBlur = 0;
            }

            const onKey = e => {
                if (!root.isConnected) return;
                const k = keyOf(e);
                if (KEYS[k]) { e.preventDefault(); if (state === 'over') return; turn(k); if (state === 'ready') start(); }
                else if (k === ' ' && state === 'ready') { e.preventDefault(); start(); }
            };
            document.addEventListener('keydown', onKey);

            // Glisser sur mobile
            let sx = 0, sy = 0;
            cv.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; });
            cv.addEventListener('pointerup', e => {
                if (state === 'over') return;
                const dx = e.clientX - sx, dy = e.clientY - sy;
                if (Math.hypot(dx, dy) < 16) { if (state === 'ready') start(); return; }
                turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'ArrowRight' : 'ArrowLeft') : (dy > 0 ? 'ArrowDown' : 'ArrowUp'));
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
            const W = 640, H = 420, PH = 88, PW = 12, R = 7, MARGIN = 20;
            const P1 = MARGIN + PW;          // face avant de ta raquette
            const P2 = W - MARGIN - PW;      // face avant de la raquette de l'IA
            const cv = makeCanvas(root, W, H);
            const g = cv.getContext('2d');
            let py, ay, bx, by, vx, vy, sp, pl, ai, state = 'ready', mouseY = null;
            const keys = {};

            function serve(dir) {
                bx = W / 2; by = H / 2; sp = 5.4;
                const a = Math.random() * 0.6 - 0.3;
                vx = dir * sp * Math.cos(a); vy = sp * Math.sin(a);
            }
            const hud = () => api.hud('Toi ' + pl + ' · IA ' + ai + ' · premier à 7');
            function reset() {
                py = ay = H / 2 - PH / 2; pl = 0; ai = 0; state = 'ready';
                serve(Math.random() < 0.5 ? 1 : -1); hud(); draw();
            }
            // Angle de renvoi selon l'endroit où la balle touche la raquette
            function bounce(top) {
                const rel = clamp((by - top) / PH - 0.5, -0.5, 0.5);
                sp = Math.min(14, sp + 0.3);
                const ang = rel * 1.9; // jusqu'à ~55° vers le haut ou le bas
                vx = Math.sign(vx) * sp * Math.cos(ang);
                vy = sp * Math.sin(ang);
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
                if (keys.ArrowUp) py -= 8 * f;
                if (keys.ArrowDown) py += 8 * f;
                if (mouseY !== null) py = mouseY - PH / 2;
                py = clamp(py, 0, H - PH);
                // L'IA suit la balle avec une vitesse limitée (elle peut rater)
                const target = by - PH / 2 + Math.sin(performance.now() / 260) * 12;
                ay += clamp(target - ay, -4.6 * f, 4.6 * f);
                ay = clamp(ay, 0, H - PH);

                // Déplacement découpé en petits pas (3 px max) :
                // même rapide, la balle ne peut plus traverser une raquette.
                const n = Math.max(1, Math.ceil(Math.max(Math.abs(vx), Math.abs(vy)) * f / 3));
                for (let s = 0; s < n; s++) {
                    bx += vx * f / n; by += vy * f / n;
                    if (by < R) { by = R; vy = Math.abs(vy); }
                    if (by > H - R) { by = H - R; vy = -Math.abs(vy); }
                    // Ta raquette : la balle (avec son rayon) chevauche la raquette
                    if (vx < 0 && bx - R <= P1 && bx >= MARGIN - R && by + R >= py && by - R <= py + PH) {
                        bx = P1 + R; vx = Math.abs(vx); bounce(py);
                    }
                    // Raquette de l'IA
                    if (vx > 0 && bx + R >= P2 && bx <= W - MARGIN + R && by + R >= ay && by - R <= ay + PH) {
                        bx = P2 - R; vx = -Math.abs(vx); bounce(ay);
                    }
                    if (bx < -R || bx > W + R) break;
                }
                if (bx < -R) { ai++; point(-1); }
                else if (bx > W + R) { pl++; point(1); }
            }
            function draw() {
                g.fillStyle = '#0b0c12'; g.fillRect(0, 0, W, H);
                g.setLineDash([10, 12]); g.strokeStyle = 'rgba(255,255,255,0.14)'; g.lineWidth = 3;
                g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke(); g.setLineDash([]);
                g.font = '700 64px Poppins, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'top';
                g.fillStyle = 'rgba(255,255,255,0.12)';
                g.fillText(String(pl), W / 4, 14); g.fillText(String(ai), (W * 3) / 4, 14);
                const grad = y => { const gr = g.createLinearGradient(0, y, 0, y + PH); gr.addColorStop(0, '#feda75'); gr.addColorStop(0.5, '#d62976'); gr.addColorStop(1, '#4f5bd5'); return gr; };
                g.fillStyle = grad(py); roundRect(g, MARGIN, py, PW, PH, 5); g.fill();
                g.fillStyle = grad(ay); roundRect(g, P2, ay, PW, PH, 5); g.fill();
                g.shadowColor = '#007bff'; g.shadowBlur = 18; g.fillStyle = '#ffffff';
                g.beginPath(); g.arc(bx, by, R, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
            }
            function start() {
                clearOverlay(root);
                if (state !== 'ready') return;
                state = 'run';
            }

            const loop = rafLoop(f => { if (state === 'run') step(f); draw(); });
            const kd = e => { if (!root.isConnected) return; if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); keys[e.key] = true; if (state === 'ready') start(); } };
            const ku = e => { keys[e.key] = false; };
            const onPtr = e => { mouseY = toLocal(cv, e, W, H).y; if (state === 'ready' && e.type === 'pointerdown') start(); };
            document.addEventListener('keydown', kd);
            document.addEventListener('keyup', ku);
            cv.addEventListener('pointermove', onPtr);
            cv.addEventListener('pointerdown', onPtr);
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
                // La première case cliquée et ses voisines sont toujours sûres
                const forbidden = new Set([safe, ...nb(safe)]);
                const pool = [];
                for (let i = 0; i < N * N; i++) if (!forbidden.has(i)) pool.push(i);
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
            const W = 520, H = 600, BAR = H - 64;
            const cv = makeCanvas(root, W, H);
            const g = cv.getContext('2d');
            const OK = ['HTTPS', 'DNS', 'SMTP', 'SSH', 'HTTP', 'NTP', 'DHCP', 'IMAP'];
            const BAD = ['MALWARE', 'SQLi', 'DDoS', 'BRUTE', 'VIRUS', 'ROOTKIT', 'PHISH', 'XSS'];
            let pk, lives, score, level, spawnT, flashes, bursts, state = 'ready';
            const loop = rafLoop(f => { if (state === 'run') step(f); draw(); });

            const hud = () => api.hud('Score ' + score + ' · Vies ' + '♥'.repeat(Math.max(0, lives)) + ' · Niveau ' + level + ' · Record ' + api.best('fw'));
            function reset() {
                pk = []; lives = 3; score = 0; level = 1; spawnT = 0; flashes = []; bursts = []; state = 'ready';
                hud(); draw();
            }
            function spawn() {
                const bad = Math.random() < 0.38;
                const list = bad ? BAD : OK;
                pk.push({
                    x: 30 + Math.random() * (W - 130), y: -30,
                    v: (0.9 + level * 0.22) * (0.8 + Math.random() * 0.5),
                    bad, label: list[rnd(list.length)], gone: false
                });
            }
            function step(f) {
                spawnT += f;
                const gap = Math.max(24, 84 - level * 7);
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
                if (score >= level * 100) { level++; hud(); }
                if (lives <= 0) over();
            }
            function over() {
                if (state === 'over') return;
                state = 'over';
                setBest('fw', Math.max(api.best('fw'), score));
                hud();
                overlay(root, 'Système compromis', 'Score : ' + score + ' · niveau ' + level, 'Rejouer', () => { reset(); start(); });
            }
            function hit(e) {
                const { x, y } = toLocal(cv, e, W, H);
                for (let i = pk.length - 1; i >= 0; i--) {
                    const p = pk[i];
                    if (p.gone) continue;
                    if (x > p.x - 8 && x < p.x + 100 && y > p.y - 18 && y < p.y + 18) {
                        p.gone = true;
                        if (p.bad) { score += 10; bursts.push({ x: p.x + 46, y: p.y, t: 0 }); }
                        else { lives--; flashes.push({ t: 0 }); }
                        hud();
                        if (lives <= 0) over();
                        return;
                    }
                }
            }
            function draw() {
                g.fillStyle = '#0a0b10'; g.fillRect(0, 0, W, H);
                gridBg(g, W, H, 24, 0.03);
                g.font = '600 13px "JetBrains Mono", monospace';
                g.textBaseline = 'middle'; g.textAlign = 'left';
                for (const p of pk) {
                    if (p.gone) continue;
                    g.fillStyle = p.bad ? 'rgba(255,77,109,0.2)' : 'rgba(61,220,151,0.16)';
                    g.strokeStyle = p.bad ? '#ff4d6d' : '#3ddc97';
                    g.lineWidth = 1.5;
                    roundRect(g, p.x - 4, p.y - 14, 100, 28, 8); g.fill(); g.stroke();
                    g.fillStyle = p.bad ? '#ff8aa0' : '#7cffb2';
                    g.fillText(p.label, p.x + 6, p.y + 1);
                }
                const gr = g.createLinearGradient(0, BAR, W, BAR);
                gr.addColorStop(0, '#feda75'); gr.addColorStop(0.35, '#d62976'); gr.addColorStop(0.7, '#962fbf'); gr.addColorStop(1, '#4f5bd5');
                g.fillStyle = gr; g.shadowColor = '#d62976'; g.shadowBlur = 14;
                g.fillRect(0, BAR, W, 3);
                g.shadowBlur = 0;
                g.fillStyle = 'rgba(255,255,255,0.35)'; g.font = '600 13px Poppins, sans-serif';
                g.textAlign = 'center';
                g.fillText('PARE-FEU · ne laisse rien passer', W / 2, BAR + 22);
                for (const b of bursts) {
                    const k = b.t / 40;
                    g.strokeStyle = `rgba(250,126,30,${1 - k})`; g.lineWidth = 2;
                    g.beginPath(); g.arc(b.x, b.y, 10 + k * 40, 0, Math.PI * 2); g.stroke();
                }
                for (const fl of flashes) {
                    g.fillStyle = `rgba(255,40,80,${0.25 * (1 - fl.t / 22)})`;
                    g.fillRect(0, 0, W, H);
                }
            }
            function start() {
                clearOverlay(root);
                if (state !== 'ready') return;
                state = 'run';
            }
            cv.addEventListener('pointerdown', e => { if (state === 'ready') start(); else if (state === 'run') hit(e); });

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
        icon: 'fa-microchip',
        start(root, api) {
            const TOTAL = 10, TIME = 15;
            let qi = 0, score = 0, cur = null, answered = false, timerId = 0, nextId = 0;
            const card = document.createElement('div');
            card.className = 'quiz';
            const bar = document.createElement('div');
            bar.className = 'qbar';
            bar.appendChild(document.createElement('i'));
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
                const t = rnd(4);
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
                if (t === 2) {
                    const n = rnd(256);
                    const bin = n.toString(2).padStart(8, '0');
                    const fake = () => rnd(256).toString(2).padStart(8, '0');
                    return { text: `Comment s'écrit ${n} en binaire (8 bits) ?`, ans: bin, opts: distract(bin, fake) };
                }
                const cidr = 24 + rnd(7);
                const hosts = Math.pow(2, 32 - cidr) - 2;
                return { text: `Combien d'hôtes utilisables dans un réseau /${cidr} ?`, ans: String(hosts), opts: distract(hosts, () => String(Math.pow(2, 32 - (24 + rnd(7))) - 2)) };
            }
            const hud = () => api.hud('Question ' + Math.min(qi + 1, TOTAL) + '/' + TOTAL + ' · Score ' + score + ' · Record ' + api.best('quiz'));
            function ask() {
                answered = false;
                cur = make();
                q.textContent = cur.text;
                foot.textContent = '';
                choices.textContent = '';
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
                nextId = setTimeout(() => {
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
            return { destroy() { clearInterval(timerId); clearTimeout(nextId); } };
        }
    };

    /* ==========================================================
       6. DÉFRAGMENTEUR : un casse-briques sur les blocs d'un disque
       ========================================================== */
    GAMES.defrag = {
        name: 'Défragmenteur',
        desc: 'Casse-briques : libère les blocs fragmentés du disque. 3 vies.',
        icon: 'fa-hard-drive',
        start(root, api) {
            const W = 640, H = 480, PH = 12, R = 7, COLS = 10, ROWS = 6, BW = 56, BH = 20, GAP = 6, TOP = 54;
            const LEFT = (W - (COLS * BW + (COLS - 1) * GAP)) / 2;
            const PADY = H - 40;
            const cv = makeCanvas(root, W, H);
            const g = cv.getContext('2d');
            let px, pw, bx, by, vx, vy, sp, bricks, lives, score, level, stuck, mouseX = null, parts = [], state = 'ready';
            const keys = {};

            const hud = () => api.hud('Score ' + score + ' · Vies ' + '♥'.repeat(Math.max(0, lives)) + ' · Niveau ' + level + ' · Record ' + api.best('defrag'));
            function build() {
                bricks = [];
                for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
                    // À partir du niveau 2, certains blocs « système » demandent deux coups
                    const hp = level >= 2 && Math.random() < Math.min(0.45, 0.12 * level) ? 2 : 1;
                    bricks.push({ x: LEFT + c * (BW + GAP), y: TOP + r * (BH + GAP), hp, col: COLORS[r % COLORS.length], alive: true });
                }
            }
            function resetBall() { stuck = true; sp = 5 + level * 0.5; vx = 0; vy = 0; bx = px + pw / 2; by = PADY - R; }
            function reset() {
                level = 1; lives = 3; score = 0; pw = 100; px = W / 2 - pw / 2; parts = []; state = 'ready';
                build(); resetBall(); hud(); draw(0);
            }
            function launch() {
                if (!stuck) return;
                stuck = false;
                const a = Math.random() * 0.8 - 0.4;
                vx = sp * Math.sin(a); vy = -sp * Math.cos(a);
            }
            function over() {
                state = 'over';
                setBest('defrag', Math.max(api.best('defrag'), score));
                hud();
                overlay(root, 'Défragmentation interrompue', 'Score : ' + score + ' · niveau ' + level, 'Rejouer', () => { reset(); start(); });
            }
            function step(f) {
                if (keys.ArrowLeft) px -= 9 * f;
                if (keys.ArrowRight) px += 9 * f;
                if (mouseX !== null) px = mouseX - pw / 2;
                px = clamp(px, 0, W - pw);
                if (stuck) { bx = px + pw / 2; by = PADY - R; return; }

                const n = Math.max(1, Math.ceil(Math.max(Math.abs(vx), Math.abs(vy)) * f / 3));
                for (let s = 0; s < n; s++) {
                    bx += vx * f / n; by += vy * f / n;
                    if (bx < R) { bx = R; vx = Math.abs(vx); }
                    if (bx > W - R) { bx = W - R; vx = -Math.abs(vx); }
                    if (by < R) { by = R; vy = Math.abs(vy); }
                    // Raquette : l'angle dépend du point d'impact
                    if (vy > 0 && by + R >= PADY && by - R <= PADY + PH && bx + R >= px && bx - R <= px + pw) {
                        by = PADY - R;
                        const ang = clamp((bx - px) / pw - 0.5, -0.5, 0.5) * 2.2;
                        vx = sp * Math.sin(ang); vy = -sp * Math.cos(ang);
                    }
                    // Blocs
                    for (const b of bricks) {
                        if (!b.alive) continue;
                        if (bx + R < b.x || bx - R > b.x + BW || by + R < b.y || by - R > b.y + BH) continue;
                        const ox = Math.min(bx + R - b.x, b.x + BW - (bx - R));
                        const oy = Math.min(by + R - b.y, b.y + BH - (by - R));
                        if (ox < oy) { bx += bx < b.x + BW / 2 ? -ox : ox; vx = -vx; }
                        else { by += by < b.y + BH / 2 ? -oy : oy; vy = -vy; }
                        b.hp--;
                        if (b.hp <= 0) { b.alive = false; score += 10 * level; sparks(parts, b.x + BW / 2, b.y + BH / 2, b.col); }
                        else score += 2;
                        hud();
                        break;
                    }
                    if (by > H + R) break;
                }
                if (by > H + R) {
                    lives--; hud();
                    if (lives <= 0) { over(); return; }
                    resetBall();
                }
                if (bricks.every(b => !b.alive)) { level++; score += 50; build(); resetBall(); hud(); }
            }
            function draw(f) {
                g.fillStyle = '#0b0c12'; g.fillRect(0, 0, W, H);
                gridBg(g, W, H, 32, 0.03);
                for (const b of bricks) {
                    if (!b.alive) continue;
                    g.fillStyle = b.col;
                    g.globalAlpha = b.hp > 1 ? 1 : 0.85;
                    roundRect(g, b.x, b.y, BW, BH, 5); g.fill();
                    g.globalAlpha = 1;
                    if (b.hp > 1) {
                        g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.stroke();
                        g.fillStyle = '#0b0c12'; g.font = '700 10px "JetBrains Mono", monospace';
                        g.textAlign = 'center'; g.textBaseline = 'middle';
                        g.fillText('SYS', b.x + BW / 2, b.y + BH / 2 + 1);
                    }
                }
                parts = drawSparks(g, parts, f);
                const gr = g.createLinearGradient(px, 0, px + pw, 0);
                gr.addColorStop(0, '#feda75'); gr.addColorStop(0.5, '#d62976'); gr.addColorStop(1, '#4f5bd5');
                g.fillStyle = gr; roundRect(g, px, PADY, pw, PH, 6); g.fill();
                g.shadowColor = '#007bff'; g.shadowBlur = 16; g.fillStyle = '#fff';
                g.beginPath(); g.arc(bx, by, R, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
                if (stuck && state === 'run') {
                    g.fillStyle = 'rgba(255,255,255,0.55)'; g.font = '600 14px Poppins, sans-serif';
                    g.textAlign = 'center'; g.textBaseline = 'middle';
                    g.fillText('Clic, toucher ou Espace pour lancer', W / 2, H / 2 + 60);
                }
            }
            function start() {
                clearOverlay(root);
                if (state !== 'ready') return;
                state = 'run';
            }
            const loop = rafLoop(f => { if (state === 'run') step(f); draw(f); });
            const kd = e => {
                if (!root.isConnected) return;
                if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); keys[e.key] = true; mouseX = null; }
                if (e.key === ' ') { e.preventDefault(); if (state === 'ready') start(); else if (state === 'run') launch(); }
            };
            const ku = e => { keys[e.key] = false; };
            document.addEventListener('keydown', kd);
            document.addEventListener('keyup', ku);
            cv.addEventListener('pointermove', e => { mouseX = toLocal(cv, e, W, H).x; });
            cv.addEventListener('pointerdown', e => {
                mouseX = toLocal(cv, e, W, H).x;
                if (state === 'ready') start(); else if (state === 'run') launch();
            });

            reset();
            overlay(root, 'Défragmenteur', 'Souris, doigt ou flèches pour la raquette · clic ou Espace pour lancer la balle', 'Démarrer', start);
            loop.start();
            return { destroy() { loop.stop(); document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku); } };
        }
    };

    /* ==========================================================
       7. STACK OVERFLOW : un Tetris où la pile ne doit pas déborder
       ========================================================== */
    GAMES.tetris = {
        name: 'Stack Overflow',
        desc: 'Empile les blocs de code et efface les lignes avant le débordement de pile.',
        icon: 'fa-layer-group',
        start(root, api) {
            const COLS = 10, ROWS = 20, C = 28, SIDE = 140, BWID = COLS * C, W = BWID + SIDE, H = ROWS * C;
            const cv = makeCanvas(root, W, H);
            const g = cv.getContext('2d');
            const SHAPES = {
                I: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]],
                O: [[1, 1], [1, 1]],
                T: [[0, 1, 0], [1, 1, 1], [0, 0, 0]],
                S: [[0, 1, 1], [1, 1, 0], [0, 0, 0]],
                Z: [[1, 1, 0], [0, 1, 1], [0, 0, 0]],
                J: [[1, 0, 0], [1, 1, 1], [0, 0, 0]],
                L: [[0, 0, 1], [1, 1, 1], [0, 0, 0]]
            };
            const PCOL = { I: '#4f5bd5', O: '#feda75', T: '#962fbf', S: '#3ddc97', Z: '#d62976', J: '#22a6ff', L: '#fa7e1e' };
            let board, cur, next, bag = [], score, lines, level, dropT, flash, state = 'ready';

            const newBoard = () => Array.from({ length: ROWS }, () => new Array(COLS).fill(null));
            const take = () => { if (!bag.length) bag = shuffle(Object.keys(SHAPES)); return bag.pop(); };
            const piece = t => ({ t, m: SHAPES[t].map(r => r.slice()), x: Math.floor((COLS - SHAPES[t][0].length) / 2), y: t === 'I' ? -1 : 0 });
            const rot = m => m[0].map((_, i) => m.map(r => r[i]).reverse());
            const fits = (m, x, y) => m.every((r, j) => r.every((v, i) => {
                if (!v) return true;
                const cx = x + i, cy = y + j;
                return cx >= 0 && cx < COLS && cy < ROWS && (cy < 0 || !board[cy][cx]);
            }));
            const hud = () => api.hud('Score ' + score + ' · Lignes ' + lines + ' · Niveau ' + level + ' · Record ' + api.best('tetris'));

            function reset() {
                board = newBoard(); bag = []; score = 0; lines = 0; level = 1; dropT = 0; flash = 0; state = 'ready';
                next = take(); spawn(); hud(); draw();
            }
            function spawn() {
                cur = piece(next); next = take();
                if (!fits(cur.m, cur.x, cur.y)) over();
            }
            function over() {
                if (state === 'over') return;
                state = 'over';
                setBest('tetris', Math.max(api.best('tetris'), score));
                hud();
                overlay(root, 'Stack Overflow !', 'La pile a débordé. Score : ' + score + ' · ' + lines + ' ligne(s)', 'Rejouer', () => { reset(); start(); });
            }
            function lock() {
                let outside = false;
                cur.m.forEach((r, j) => r.forEach((v, i) => {
                    if (!v) return;
                    if (cur.y + j < 0) outside = true;
                    else board[cur.y + j][cur.x + i] = cur.t;
                }));
                if (outside) { over(); return; }
                const kept = board.filter(r => !r.every(Boolean));
                const cleared = ROWS - kept.length;
                if (cleared) {
                    while (kept.length < ROWS) kept.unshift(new Array(COLS).fill(null));
                    board = kept;
                    lines += cleared;
                    score += [0, 100, 300, 500, 800][cleared] * level;
                    level = 1 + Math.floor(lines / 10);
                    flash = 14;
                }
                hud();
                spawn();
            }
            const move = dx => { if (fits(cur.m, cur.x + dx, cur.y)) cur.x += dx; };
            function rotate() {
                const m = rot(cur.m);
                for (const k of [0, -1, 1, -2, 2]) if (fits(m, cur.x + k, cur.y)) { cur.m = m; cur.x += k; return; }
            }
            function soft() {
                if (fits(cur.m, cur.x, cur.y + 1)) { cur.y++; score += 1; hud(); } else lock();
                dropT = 0;
            }
            function hard() {
                let d = 0;
                while (fits(cur.m, cur.x, cur.y + 1)) { cur.y++; d++; }
                score += d * 2;
                lock();
                dropT = 0;
            }
            const interval = () => Math.max(5, 48 - (level - 1) * 4.5);
            function step(f) {
                dropT += f;
                if (dropT >= interval()) {
                    dropT = 0;
                    if (fits(cur.m, cur.x, cur.y + 1)) cur.y++; else lock();
                }
                if (flash > 0) flash -= f;
            }
            function cell(x, y, col, size = C, ghost = false) {
                if (ghost) {
                    g.strokeStyle = col; g.globalAlpha = 0.45; g.lineWidth = 2;
                    roundRect(g, x + 3, y + 3, size - 6, size - 6, 5); g.stroke();
                    g.globalAlpha = 1;
                    return;
                }
                g.fillStyle = col;
                roundRect(g, x + 1.5, y + 1.5, size - 3, size - 3, 5); g.fill();
                g.fillStyle = 'rgba(255,255,255,0.22)';
                roundRect(g, x + 4, y + 4, size - 8, (size - 8) / 3, 3); g.fill();
            }
            function draw() {
                g.fillStyle = '#0b0c12'; g.fillRect(0, 0, W, H);
                g.save();
                g.beginPath(); g.rect(0, 0, BWID, H); g.clip();
                gridBg(g, BWID, H, C, 0.045);
                board.forEach((r, y) => r.forEach((t, x) => { if (t) cell(x * C, y * C, PCOL[t]); }));
                if (state !== 'over' && cur) {
                    let gy = cur.y;
                    while (fits(cur.m, cur.x, gy + 1)) gy++;
                    cur.m.forEach((r, j) => r.forEach((v, i) => { if (v) cell((cur.x + i) * C, (gy + j) * C, PCOL[cur.t], C, true); }));
                    cur.m.forEach((r, j) => r.forEach((v, i) => { if (v && cur.y + j >= 0) cell((cur.x + i) * C, (cur.y + j) * C, PCOL[cur.t]); }));
                }
                if (flash > 0) { g.fillStyle = `rgba(255,255,255,${0.18 * flash / 14})`; g.fillRect(0, 0, BWID, H); }
                g.restore();
                // Panneau latéral
                const gr = g.createLinearGradient(BWID, 0, BWID, H);
                gr.addColorStop(0, '#feda75'); gr.addColorStop(0.5, '#d62976'); gr.addColorStop(1, '#4f5bd5');
                g.fillStyle = gr; g.fillRect(BWID, 0, 2, H);
                const sx = BWID + 18;
                g.textAlign = 'left'; g.textBaseline = 'top';
                g.fillStyle = 'rgba(255,255,255,0.5)'; g.font = '600 12px "JetBrains Mono", monospace';
                g.fillText('SUIVANT', sx, 20);
                const nm = SHAPES[next], ns = 22;
                nm.forEach((r, j) => r.forEach((v, i) => { if (v) cell(sx + i * ns, 46 + j * ns, PCOL[next], ns); }));
                const stat = (label, val, y) => {
                    g.fillStyle = 'rgba(255,255,255,0.5)'; g.font = '600 12px "JetBrains Mono", monospace';
                    g.fillText(label, sx, y);
                    g.fillStyle = '#fff'; g.font = '700 22px Poppins, sans-serif';
                    g.fillText(String(val), sx, y + 18);
                };
                stat('SCORE', score, 160);
                stat('LIGNES', lines, 230);
                stat('NIVEAU', level, 300);
                stat('RECORD', Math.max(api.best('tetris'), 0), 370);
            }
            function start() {
                clearOverlay(root);
                if (state !== 'ready') return;
                state = 'run';
            }
            const loop = rafLoop(f => { if (state === 'run') step(f); draw(); });
            const kd = e => {
                if (!root.isConnected) return;
                const k = keyOf(e);
                const map = { ArrowLeft: 1, q: 1, a: 1, ArrowRight: 1, d: 1, ArrowUp: 1, z: 1, w: 1, ArrowDown: 1, s: 1, ' ': 1 };
                if (!map[k]) return;
                e.preventDefault();
                if (state === 'ready') { start(); return; }
                if (state !== 'run') return;
                if (k === 'ArrowLeft' || k === 'q' || k === 'a') move(-1);
                else if (k === 'ArrowRight' || k === 'd') move(1);
                else if (k === 'ArrowUp' || k === 'z' || k === 'w') rotate();
                else if (k === 'ArrowDown' || k === 's') soft();
                else if (k === ' ') hard();
            };
            document.addEventListener('keydown', kd);
            // Mobile : toucher = tourner, glisser = déplacer, glisser vers le bas = poser
            let sx0 = 0, sy0 = 0;
            cv.addEventListener('pointerdown', e => { sx0 = e.clientX; sy0 = e.clientY; });
            cv.addEventListener('pointerup', e => {
                if (state === 'ready') { start(); return; }
                if (state !== 'run') return;
                const dx = e.clientX - sx0, dy = e.clientY - sy0;
                const cellPx = cv.getBoundingClientRect().width / W * C;
                if (Math.hypot(dx, dy) < 14) { rotate(); return; }
                if (Math.abs(dx) > Math.abs(dy)) {
                    const n = Math.max(1, Math.round(Math.abs(dx) / cellPx));
                    for (let i = 0; i < n; i++) move(Math.sign(dx));
                } else if (dy > 0) {
                    if (dy > cellPx * 3) hard(); else soft();
                }
            });

            reset();
            overlay(root, 'Stack Overflow', '← → déplacer · ↑ tourner · ↓ descendre · Espace poser · sur mobile : toucher et glisser', 'Démarrer', start);
            loop.start();
            return { destroy() { loop.stop(); document.removeEventListener('keydown', kd); } };
        }
    };

    /* ==========================================================
       8. ANTIVIRUS : un Space Invaders contre des virus
       ========================================================== */
    GAMES.antivirus = {
        name: 'Antivirus',
        desc: 'Space Invaders version sécurité : élimine les vagues de virus.',
        icon: 'fa-virus',
        start(root, api) {
            const W = 560, H = 620, PY = H - 54;
            const cv = makeCanvas(root, W, H);
            const g = cv.getContext('2d');
            let px, shots, enemies, eshots, lives, score, wave, dir, cd, inv, parts, mouseX = null, state = 'ready', stars;
            const keys = {};

            const hud = () => api.hud('Score ' + score + ' · Vies ' + '♥'.repeat(Math.max(0, lives)) + ' · Vague ' + wave + ' · Record ' + api.best('av'));
            function spawnWave() {
                enemies = [];
                const cols = 8, rows = Math.min(5, 3 + Math.floor(wave / 2));
                for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
                    enemies.push({ x: 70 + c * 56, y: 70 + r * 46, alive: true, col: COLORS[r % COLORS.length], ph: Math.random() * 6 });
                }
                dir = 1;
            }
            function reset() {
                px = W / 2; shots = []; eshots = []; lives = 3; score = 0; wave = 1; cd = 0; inv = 0; parts = []; state = 'ready';
                stars = Array.from({ length: 70 }, () => ({ x: Math.random() * W, y: Math.random() * H, s: 0.3 + Math.random() * 1.2 }));
                spawnWave(); hud(); draw(0);
            }
            function over(msg) {
                if (state === 'over') return;
                state = 'over';
                setBest('av', Math.max(api.best('av'), score));
                hud();
                overlay(root, msg, 'Score : ' + score + ' · vague ' + wave, 'Rejouer', () => { reset(); start(); });
            }
            function step(f) {
                if (keys.ArrowLeft) px -= 7 * f;
                if (keys.ArrowRight) px += 7 * f;
                if (mouseX !== null) px += clamp(mouseX - px, -12 * f, 12 * f);
                px = clamp(px, 24, W - 24);
                // Tir automatique
                cd -= f;
                if (cd <= 0) { shots.push({ x: px, y: PY - 18 }); cd = 15; }
                for (const s of shots) s.y -= 10 * f;
                shots = shots.filter(s => s.y > -10 && !s.hit);
                // Déplacement des virus
                const alive = enemies.filter(e => e.alive);
                const speed = (0.6 + wave * 0.18) * (1 + (1 - alive.length / enemies.length) * 1.4);
                let minX = W, maxX = 0;
                for (const e of alive) { e.x += speed * dir * f; minX = Math.min(minX, e.x); maxX = Math.max(maxX, e.x); }
                if (maxX > W - 26 || minX < 26) {
                    dir = -dir;
                    for (const e of alive) { e.y += 16; e.x += speed * dir * f; }
                }
                // Tirs ennemis
                if (alive.length && Math.random() < (0.012 + wave * 0.004) * f) {
                    const e = alive[rnd(alive.length)];
                    eshots.push({ x: e.x, y: e.y + 14, v: 3.2 + wave * 0.25 });
                }
                for (const s of eshots) s.y += s.v * f;
                eshots = eshots.filter(s => s.y < H + 10 && !s.hit);
                // Collisions tirs / virus
                for (const s of shots) for (const e of alive) {
                    if (!e.alive || s.hit) continue;
                    if (Math.hypot(s.x - e.x, s.y - e.y) < 18) {
                        e.alive = false; s.hit = true; score += 10 * wave;
                        sparks(parts, e.x, e.y, e.col, 16);
                        hud();
                    }
                }
                // Collisions tirs ennemis / joueur
                if (inv > 0) inv -= f;
                for (const s of eshots) {
                    if (inv <= 0 && Math.abs(s.x - px) < 20 && s.y > PY - 16 && s.y < PY + 16) {
                        s.hit = true; lives--; inv = 70; sparks(parts, px, PY, '#ff4d6d', 22); hud();
                        if (lives <= 0) { over('Système infecté'); return; }
                    }
                }
                if (alive.some(e => e.alive && e.y > PY - 40)) { over('Les virus ont tout envahi'); return; }
                if (!enemies.some(e => e.alive)) { wave++; score += 100; eshots = []; spawnWave(); hud(); }
            }
            function virus(e, t) {
                const r = 13;
                g.strokeStyle = e.col; g.lineWidth = 2.5;
                g.beginPath();
                for (let i = 0; i < 8; i++) {
                    const a = i * Math.PI / 4 + t;
                    g.moveTo(e.x + Math.cos(a) * r, e.y + Math.sin(a) * r);
                    g.lineTo(e.x + Math.cos(a) * (r + 6), e.y + Math.sin(a) * (r + 6));
                }
                g.stroke();
                g.fillStyle = e.col;
                g.beginPath(); g.arc(e.x, e.y, r, 0, Math.PI * 2); g.fill();
                g.fillStyle = '#0b0c12';
                g.beginPath(); g.arc(e.x - 4, e.y - 2, 2.6, 0, Math.PI * 2); g.arc(e.x + 4, e.y - 2, 2.6, 0, Math.PI * 2); g.fill();
            }
            function draw(f) {
                g.fillStyle = '#07080d'; g.fillRect(0, 0, W, H);
                for (const s of stars) {
                    if (state === 'run') { s.y += s.s * f; if (s.y > H) { s.y = 0; s.x = Math.random() * W; } }
                    g.fillStyle = `rgba(255,255,255,${0.15 + s.s * 0.25})`;
                    g.fillRect(s.x, s.y, 1.5, 1.5);
                }
                const t = performance.now() / 600;
                for (const e of enemies) if (e.alive) virus(e, t + e.ph);
                g.fillStyle = '#9fe8ff';
                for (const s of shots) { g.fillRect(s.x - 1.5, s.y - 8, 3, 12); }
                g.fillStyle = '#ff4d6d';
                for (const s of eshots) { g.beginPath(); g.arc(s.x, s.y, 4, 0, Math.PI * 2); g.fill(); }
                parts = drawSparks(g, parts, f);
                // Bouclier du joueur
                if (!(inv > 0 && Math.floor(inv / 6) % 2)) {
                    const gr = g.createLinearGradient(px - 22, PY - 20, px + 22, PY + 18);
                    gr.addColorStop(0, '#feda75'); gr.addColorStop(0.5, '#d62976'); gr.addColorStop(1, '#4f5bd5');
                    g.fillStyle = gr;
                    g.beginPath();
                    g.moveTo(px, PY - 20);
                    g.lineTo(px + 20, PY - 12);
                    g.quadraticCurveTo(px + 18, PY + 8, px, PY + 18);
                    g.quadraticCurveTo(px - 18, PY + 8, px - 20, PY - 12);
                    g.closePath(); g.fill();
                    g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 2;
                    g.beginPath(); g.moveTo(px - 7, PY - 1); g.lineTo(px - 1, PY + 5); g.lineTo(px + 8, PY - 7); g.stroke();
                }
            }
            function start() {
                clearOverlay(root);
                if (state !== 'ready') return;
                state = 'run';
            }
            const loop = rafLoop(f => { if (state === 'run') step(f); draw(f); });
            const kd = e => {
                if (!root.isConnected) return;
                const k = keyOf(e);
                if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); keys[k] = true; mouseX = null; if (state === 'ready') start(); }
                if (k === 'q' || k === 'a') { keys.ArrowLeft = true; mouseX = null; }
                if (k === 'd') { keys.ArrowRight = true; mouseX = null; }
            };
            const ku = e => {
                const k = keyOf(e);
                if (k === 'ArrowLeft' || k === 'q' || k === 'a') keys.ArrowLeft = false;
                if (k === 'ArrowRight' || k === 'd') keys.ArrowRight = false;
            };
            document.addEventListener('keydown', kd);
            document.addEventListener('keyup', ku);
            cv.addEventListener('pointermove', e => { mouseX = toLocal(cv, e, W, H).x; });
            cv.addEventListener('pointerdown', e => { mouseX = toLocal(cv, e, W, H).x; if (state === 'ready') start(); });

            reset();
            overlay(root, 'Antivirus', 'Souris, doigt ou flèches pour bouger · le tir est automatique · évite les tirs rouges', 'Démarrer', start);
            loop.start();
            return { destroy() { loop.stop(); document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku); } };
        }
    };

    /* ==========================================================
       9. TERMINAL RUSH : tape les commandes le plus vite possible
       ========================================================== */
    GAMES.rush = {
        name: 'Terminal Rush',
        desc: 'Tape un maximum de vraies commandes système en 60 secondes.',
        icon: 'fa-keyboard',
        start(root, api) {
            const TIME = 60;
            const LIST = [
                'ping 8.8.8.8', 'ipconfig /all', 'ssh admin@192.168.1.1', 'sudo apt update', 'git commit -m "fix"',
                'nslookup google.com', 'tracert 1.1.1.1', 'netstat -an', 'chmod 755 script.sh', 'systemctl restart apache2',
                'docker ps -a', 'ls -la /var/log', 'cd /etc/network', 'git push origin main', 'arp -a', 'ip addr show',
                'cat /etc/hosts', 'shutdown /r /t 0', 'gpupdate /force', 'mkdir sauvegardes', 'df -h', 'sudo reboot',
                'route print', 'npm install', 'mysql -u root -p', 'scp backup.tar user@srv:/tmp', 'tail -f syslog',
                'nmap -sn 192.168.1.0/24', 'whoami', 'hostname', 'Get-ADUser -Filter *', 'net user /domain'
            ];
            let state = 'ready', target = '', done = 0, chars = 0, typed = 0, errors = 0, t0 = 0, timerId = 0, prevLen = 0;

            const card = document.createElement('div');
            card.className = 'rush';
            const bar = document.createElement('div');
            bar.className = 'qbar';
            bar.appendChild(document.createElement('i'));
            const lineEl = document.createElement('div');
            lineEl.className = 'rline';
            const prompt = document.createElement('span');
            prompt.className = 'rprompt';
            prompt.textContent = 'maxime@srv:~$ ';
            const tgt = document.createElement('span');
            tgt.className = 'rtarget';
            lineEl.append(prompt, tgt);
            const input = document.createElement('input');
            input.className = 'rinput';
            input.type = 'text';
            input.setAttribute('autocomplete', 'off');
            input.setAttribute('autocapitalize', 'off');
            input.setAttribute('autocorrect', 'off');
            input.spellcheck = false;
            input.placeholder = 'Tape la commande ici…';
            input.disabled = true;
            const stats = document.createElement('div');
            stats.className = 'rstats';
            card.append(bar, lineEl, input, stats);
            root.appendChild(card);

            const hud = left => api.hud('Commandes ' + done + ' · ' + Math.ceil(left) + ' s · Record ' + api.best('rush'));
            function pick() {
                let n;
                do { n = LIST[rnd(LIST.length)]; } while (n === target);
                target = n;
                input.value = '';
                prevLen = 0;
                paint();
            }
            function paint() {
                const v = input.value;
                tgt.textContent = '';
                for (let i = 0; i < target.length; i++) {
                    const s = document.createElement('span');
                    s.textContent = target[i];
                    if (i < v.length) s.className = v[i] === target[i] ? 'ok' : 'ko';
                    else if (i === v.length) s.className = 'cur';
                    tgt.appendChild(s);
                }
            }
            function statText() {
                const mins = Math.max(1 / 60, (Date.now() - t0) / 60000);
                const wpm = Math.round(chars / 5 / mins);
                const acc = typed ? Math.round((1 - errors / typed) * 100) : 100;
                return { wpm, acc };
            }
            input.addEventListener('input', () => {
                if (state !== 'run') return;
                const v = input.value;
                if (v.length > prevLen) {
                    typed++;
                    const i = v.length - 1;
                    if (v[i] !== target[i]) errors++;
                }
                prevLen = v.length;
                if (v === target) {
                    done++; chars += target.length;
                    card.classList.remove('hit'); void card.offsetWidth; card.classList.add('hit');
                    pick();
                } else paint();
            });
            function start() {
                clearOverlay(root);
                state = 'run'; done = 0; chars = 0; typed = 0; errors = 0; t0 = Date.now();
                input.disabled = false;
                pick();
                input.focus();
                clearInterval(timerId);
                timerId = setInterval(() => {
                    const left = TIME - (Date.now() - t0) / 1000;
                    bar.firstElementChild.style.width = Math.max(0, left / TIME * 100) + '%';
                    const { wpm, acc } = statText();
                    stats.textContent = done + ' commande(s) · ' + wpm + ' mots/min · précision ' + acc + ' %';
                    hud(Math.max(0, left));
                    if (left <= 0) end();
                }, 100);
            }
            function end() {
                clearInterval(timerId);
                state = 'over';
                input.disabled = true;
                input.blur();
                const { wpm, acc } = statText();
                const prev = api.best('rush');
                if (done > prev) setBest('rush', done);
                hud(0);
                overlay(root, 'Temps écoulé ⌛', done + ' commande(s) · ' + wpm + ' mots/min · précision ' + acc + ' %' + (done > prev ? ' · nouveau record !' : ''), 'Rejouer', start);
            }

            target = 'ping 8.8.8.8';
            paint();
            stats.textContent = 'Prêt quand tu l’es.';
            hud(TIME);
            overlay(root, 'Terminal Rush', 'Recopie chaque commande exactement (espaces et symboles compris). 60 secondes.', 'Démarrer', start);
            return { destroy() { clearInterval(timerId); } };
        }
    };

    /* ==========================================================
       10. 2048 OCTETS : fusionne les blocs mémoire jusqu'à 2 Ko
       ========================================================== */
    GAMES.g2048 = {
        name: '2048 Octets',
        desc: 'Fusionne les blocs mémoire jusqu’à atteindre 2 Ko (2048 octets).',
        icon: 'fa-memory',
        start(root, api) {
            const N = 4;
            const TILE_COL = ['#2c3150', '#4f5bd5', '#6a4fd0', '#962fbf', '#b02f9e', '#d62976', '#e5505a', '#fa7e1e', '#fb9f3d', '#fcbf55', '#feda75'];
            let grid, score, won, state, fresh, merged;
            const label = v => (v >= 1024 ? v / 1024 + ' Ko' : v + ' o');

            const info = document.createElement('div');
            info.className = 'minfo b48info';
            const sc = document.createElement('span');
            const bs = document.createElement('span');
            info.append(sc, bs);
            const boardEl = document.createElement('div');
            boardEl.className = 'b2048';
            const tiles = [];
            for (let i = 0; i < N * N; i++) {
                const t = document.createElement('div');
                t.className = 't48';
                boardEl.appendChild(t);
                tiles.push(t);
            }
            root.append(info, boardEl);

            const hud = () => {
                sc.textContent = 'Score ' + score;
                bs.textContent = 'Record ' + api.best('2048');
                api.hud('Score ' + score + ' · Record ' + api.best('2048') + ' · objectif 2 Ko');
            };
            function addRandom() {
                const empty = [];
                grid.forEach((v, i) => { if (!v) empty.push(i); });
                if (!empty.length) return;
                const i = empty[rnd(empty.length)];
                grid[i] = Math.random() < 0.9 ? 2 : 4;
                fresh.add(i);
            }
            function newGame() {
                grid = new Array(N * N).fill(0); score = 0; won = false; state = 'run';
                fresh = new Set(); merged = new Set();
                addRandom(); addRandom();
                render(); hud();
            }
            // Fait glisser une ligne vers le début et fusionne les paires
            function slideLine(vals) {
                const nums = vals.filter(Boolean);
                const out = [], mergedAt = [];
                for (let i = 0; i < nums.length; i++) {
                    if (i + 1 < nums.length && nums[i] === nums[i + 1]) {
                        out.push(nums[i] * 2); score += nums[i] * 2; mergedAt.push(out.length - 1); i++;
                    } else out.push(nums[i]);
                }
                while (out.length < N) out.push(0);
                return { out, mergedAt };
            }
            function move(dir) {
                if (state !== 'run') return;
                fresh = new Set(); merged = new Set();
                let moved = false;
                for (let a = 0; a < N; a++) {
                    const idx = [];
                    for (let b = 0; b < N; b++) {
                        if (dir === 'left') idx.push(a * N + b);
                        if (dir === 'right') idx.push(a * N + (N - 1 - b));
                        if (dir === 'up') idx.push(b * N + a);
                        if (dir === 'down') idx.push((N - 1 - b) * N + a);
                    }
                    const { out, mergedAt } = slideLine(idx.map(i => grid[i]));
                    idx.forEach((i, k) => { if (grid[i] !== out[k]) moved = true; grid[i] = out[k]; });
                    mergedAt.forEach(k => merged.add(idx[k]));
                }
                if (!moved) return;
                addRandom();
                render(); hud();
                if (score > api.best('2048')) { setBest('2048', score); hud(); }
                if (!won && grid.some(v => v >= 2048)) {
                    won = true; state = 'pause';
                    overlay(root, '2 Ko atteints ! 🎉', 'Tu as fusionné 2048 octets. Continue pour battre ton record.', 'Continuer', () => { state = 'run'; });
                    return;
                }
                if (!canMove()) {
                    state = 'over';
                    overlay(root, 'Mémoire saturée', 'Score : ' + score + ' · plus gros bloc : ' + label(Math.max(...grid)), 'Rejouer', newGame);
                }
            }
            function canMove() {
                for (let i = 0; i < N * N; i++) {
                    if (!grid[i]) return true;
                    const x = i % N, y = Math.floor(i / N);
                    if (x < N - 1 && grid[i] === grid[i + 1]) return true;
                    if (y < N - 1 && grid[i] === grid[i + N]) return true;
                }
                return false;
            }
            function render() {
                tiles.forEach((t, i) => {
                    const v = grid[i];
                    t.className = 't48';
                    t.textContent = v ? label(v) : '';
                    if (v) {
                        const lv = Math.min(TILE_COL.length - 1, Math.log2(v) - 1);
                        t.style.background = TILE_COL[lv];
                        t.style.color = lv >= 8 ? '#1a1020' : '#fff';
                        t.classList.add('full');
                        if (fresh.has(i)) t.classList.add('pop');
                        if (merged.has(i)) t.classList.add('merge');
                    } else {
                        t.style.background = '';
                        t.style.color = '';
                    }
                });
            }
            const KEYS = { ArrowLeft: 'left', q: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'up', z: 'up', w: 'up', ArrowDown: 'down', s: 'down' };
            const kd = e => {
                if (!root.isConnected) return;
                const d = KEYS[keyOf(e)];
                if (!d) return;
                e.preventDefault();
                move(d);
            };
            document.addEventListener('keydown', kd);
            let sx = 0, sy = 0;
            boardEl.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; });
            boardEl.addEventListener('pointerup', e => {
                const dx = e.clientX - sx, dy = e.clientY - sy;
                if (Math.hypot(dx, dy) < 24) return;
                move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
            });

            newGame();
            state = 'pause';
            overlay(root, '2048 Octets', 'Flèches, ZQSD ou glisse : deux blocs identiques fusionnent. Objectif : 2 Ko.', 'Démarrer', () => { state = 'run'; });
            return { destroy() { document.removeEventListener('keydown', kd); } };
        }
    };

    /* ==========================================================
       Menu et ouverture des jeux (en quasi plein écran)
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
        if (current && current.destroy) current.destroy();
        stage.hidden = false;
        document.body.classList.add('playing');
        gameslot.textContent = '';
        const wrap = document.createElement('div');
        wrap.className = 'gwrap';
        gameslot.appendChild(wrap);
        hudTitle.textContent = game.name;
        hudInfo.textContent = '';
        current = game.start(wrap, hudAPI);
    }
    function close() {
        if (current && current.destroy) current.destroy();
        current = null;
        gameslot.textContent = '';
        stage.hidden = true;
        document.body.classList.remove('playing');
        hudTitle.textContent = 'Choisis un jeu';
        hudInfo.textContent = '';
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
    if (menu) menu.hidden = false;
})();
