/* ==========================================================================
   Salle d'arcade : 10 jeux écrits à la main, avec une touche informatique
   Packet Snake · Ping · Démineur · Firewall · Quiz Binaire
   Défragmenteur · Stack Overflow · Antivirus · Terminal Rush · 2048 Octets
   - affichage en quasi plein écran
   - musique 8-bit et bruitages (assets/sound.js)
   - bonus et pouvoirs dans chaque jeu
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
    const pick = a => a[rnd(a.length)];
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const keyOf = e => (e.key.length === 1 ? e.key.toLowerCase() : e.key);
    const now = () => performance.now();
    const secsLeft = until => Math.max(0, Math.ceil((until - now()) / 1000));
    const COLORS = ['#feda75', '#fa7e1e', '#d62976', '#962fbf', '#4f5bd5'];

    const best = k => { try { return Number(localStorage.getItem('arcade-' + k)) || 0; } catch (e) { return 0; } };
    const setBest = (k, v) => { try { localStorage.setItem('arcade-' + k, String(v)); } catch (e) { /* ignoré */ } };

    /* ---------- Son ---------- */
    const SND = window.ArcadeSound || { play() {}, startMusic() {}, stopMusic() {}, setMusic() {}, setSfx() {}, musicOn: () => false, sfxOn: () => false };
    let currentTrack = null;
    const musicGo = () => { if (currentTrack) SND.startMusic(currentTrack); };
    const musicHalt = () => SND.stopMusic();

    /* ---------- Outils communs ---------- */
    const CHROME_H = 120; // place du HUD et des marges (px)
    // Canvas en coordonnées logiques w × h, affiché le plus grand possible et net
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
    const toLocal = (cv, e, w, h) => {
        const r = cv.getBoundingClientRect();
        return { x: (e.clientX - r.left) * (w / r.width), y: (e.clientY - r.top) * (h / r.height) };
    };
    // Écran d'accueil / fin de partie : la musique s'arrête, et repart au clic
    function overlay(root, title, sub, label, fn) {
        root.querySelectorAll('.ov').forEach(o => o.remove());
        musicHalt();
        const o = document.createElement('div');
        o.className = 'ov';
        const h = document.createElement('h3'); h.textContent = title;
        const p = document.createElement('p'); p.textContent = sub;
        o.append(h, p);
        if (label) {
            const b = document.createElement('button');
            b.className = 'btn btn-primary'; b.type = 'button'; b.textContent = label;
            b.addEventListener('click', () => { o.remove(); musicGo(); fn && fn(); });
            o.appendChild(b);
            setTimeout(() => b.focus(), 50);
        }
        root.appendChild(o);
        return o;
    }
    const clearOverlay = root => { root.querySelectorAll('.ov').forEach(o => o.remove()); musicGo(); };
    // Petit message qui monte et disparaît (jeux en HTML)
    function toast(root, text) {
        const t = document.createElement('div');
        t.className = 'toast';
        t.textContent = text;
        root.appendChild(t);
        setTimeout(() => t.remove(), 1900);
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
    const gridBg = (g, W, H, step, alpha) => {
        g.strokeStyle = `rgba(255,255,255,${alpha})`;
        g.lineWidth = 1;
        g.beginPath();
        for (let x = 0; x <= W; x += step) { g.moveTo(x, 0); g.lineTo(x, H); }
        for (let y = 0; y <= H; y += step) { g.moveTo(0, y); g.lineTo(W, y); }
        g.stroke();
    };
    // Pastille de bonus (capsule lumineuse avec un libellé court)
    function pill(g, cx, cy, label, color, scale = 1) {
        g.save();
        g.font = `800 ${Math.round(11 * scale)}px "JetBrains Mono", monospace`;
        const w = Math.max(22 * scale, g.measureText(label).width + 14 * scale), h = 20 * scale;
        const pulse = 1 + Math.sin(now() / 140) * 0.06;
        g.translate(cx, cy); g.scale(pulse, pulse);
        g.shadowColor = color; g.shadowBlur = 16;
        g.fillStyle = color;
        roundRect(g, -w / 2, -h / 2, w, h, h / 2); g.fill();
        g.shadowBlur = 0;
        g.fillStyle = '#0b0c12'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(label, 0, 1);
        g.restore();
    }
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
    // Texte flottant dans un canvas (« Multi-balle ! », « +1 vie »…)
    const addFloat = (list, x, y, text, color = '#fff') => list.push({ x, y, text, color, t: 0 });
    function drawFloats(g, list, f, W) {
        g.save();
        g.font = '800 16px Poppins, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 6;
        for (const p of list) {
            p.t += f; p.y -= 0.6 * f;
            g.globalAlpha = Math.max(0, 1 - p.t / 75);
            g.fillStyle = p.color;
            const w = g.measureText(p.text).width / 2 + 6;
            g.fillText(p.text, clamp(p.x, w, W - w), p.y);
        }
        g.restore();
        return list.filter(p => p.t < 75);
    }

    const GAMES = {};

    /* ==========================================================
       1. PACKET SNAKE : mange les paquets, évite les murs et ta queue
          Bonus : paquet doré, QoS (ralenti), ZIP (raccourcit), VPN (traverse les murs)
       ========================================================== */
    GAMES.snake = {
        name: 'Packet Snake',
        desc: 'Avale les paquets, évite les murs et ta propre queue.',
        powers: 'Paquet doré · QoS · ZIP · VPN',
        icon: 'fa-network-wired',
        start(root, api) {
            const N = 20, CELL = 22, S = N * CELL;
            const cv = makeCanvas(root, S, S);
            const g = cv.getContext('2d');
            const BONUS = {
                gold: { label: '+5', color: '#feda75', txt: 'Paquet doré +5' },
                slow: { label: 'QoS', color: '#3ddc97', txt: 'QoS : ralenti 6 s' },
                zip: { label: 'ZIP', color: '#4f9dff', txt: 'Compression : -3 segments' },
                vpn: { label: 'VPN', color: '#c56cf0', txt: 'VPN : traverse les murs 6 s' }
            };
            const KEYS = { ArrowUp: [0, -1], w: [0, -1], z: [0, -1], ArrowDown: [0, 1], s: [0, 1], ArrowLeft: [-1, 0], a: [-1, 0], q: [-1, 0], ArrowRight: [1, 0], d: [1, 0] };
            let snake, dir, queued, food, score, delay, state = 'ready', acc = 0, bonus = null, slowUntil = 0, vpnUntil = 0, floats = [], parts = [];

            const taken = p => snake.some(s => s.x === p.x && s.y === p.y) || (food && food.x === p.x && food.y === p.y) || (bonus && bonus.x === p.x && bonus.y === p.y);
            const free = () => { let p; do { p = { x: rnd(N), y: rnd(N) }; } while (taken(p)); return p; };
            function hud() {
                let t = 'Score ' + score + ' · Record ' + api.best('snake');
                if (slowUntil > now()) t += ' · QoS ' + secsLeft(slowUntil) + ' s';
                if (vpnUntil > now()) t += ' · VPN ' + secsLeft(vpnUntil) + ' s';
                api.hud(t);
            }
            function reset() {
                snake = [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }];
                dir = queued = { x: 1, y: 0 };
                score = 0; delay = 125; acc = 0; bonus = null; slowUntil = vpnUntil = 0; floats = []; parts = [];
                food = null; food = free();
                state = 'ready';
                hud();
            }
            function turn(k) {
                const m = KEYS[k];
                if (!m) return;
                const nd = { x: m[0], y: m[1] };
                if (nd.x === -dir.x && nd.y === -dir.y) return; // pas de demi-tour
                queued = nd;
            }
            function spawnBonus() {
                const type = pick(Object.keys(BONUS));
                bonus = Object.assign(free(), { type, until: now() + 7000 });
            }
            function applyBonus(type, x, y) {
                const B = BONUS[type];
                if (type === 'gold') score += 5;
                if (type === 'slow') slowUntil = now() + 6000;
                if (type === 'zip') snake.length -= Math.min(3, snake.length - 3);
                if (type === 'vpn') vpnUntil = now() + 6000;
                addFloat(floats, x, y - 12, B.txt, B.color);
                sparks(parts, x, y, B.color, 20);
                api.sfx('power');
            }
            function step() {
                dir = queued;
                const h = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
                if (vpnUntil > now()) { h.x = (h.x + N) % N; h.y = (h.y + N) % N; }
                if (h.x < 0 || h.y < 0 || h.x >= N || h.y >= N || snake.some(s => s.x === h.x && s.y === h.y)) return die();
                snake.unshift(h);
                const cx = h.x * CELL + CELL / 2, cy = h.y * CELL + CELL / 2;
                if (h.x === food.x && h.y === food.y) {
                    score++; delay = Math.max(55, delay - 4);
                    api.sfx('coin');
                    sparks(parts, cx, cy, '#fa7e1e', 8);
                    food = free();
                    if (!bonus && Math.random() < 0.3) spawnBonus();
                } else snake.pop();
                if (bonus && h.x === bonus.x && h.y === bonus.y) { applyBonus(bonus.type, cx, cy); bonus = null; }
                if (bonus && now() > bonus.until) bonus = null;
                hud();
            }
            function die() {
                state = 'over';
                setBest('snake', Math.max(api.best('snake'), score));
                sparks(parts, snake[0].x * CELL + CELL / 2, snake[0].y * CELL + CELL / 2, '#ff4d6d', 26);
                api.sfx('hurt');
                setTimeout(() => api.sfx('over'), 250);
                hud();
                overlay(root, 'Game over', 'Tu as avalé ' + score + ' paquet(s).', 'Rejouer', () => { reset(); start(); });
            }
            function draw(f) {
                g.fillStyle = '#0b0c12';
                g.fillRect(0, 0, S, S);
                gridBg(g, S, S, CELL, 0.04);
                const vpn = vpnUntil > now(), slow = slowUntil > now();
                if (vpn) {
                    g.save(); g.setLineDash([8, 8]); g.lineDashOffset = -now() / 30;
                    g.strokeStyle = '#c56cf0'; g.lineWidth = 3; g.shadowColor = '#c56cf0'; g.shadowBlur = 14;
                    g.strokeRect(2, 2, S - 4, S - 4); g.restore();
                }
                const pulse = Math.sin(now() / 150) * 1.6;
                g.shadowColor = '#d62976'; g.shadowBlur = 16;
                g.fillStyle = '#fa7e1e';
                g.beginPath();
                g.arc(food.x * CELL + CELL / 2, food.y * CELL + CELL / 2, CELL * 0.3 + pulse * 0.5, 0, Math.PI * 2);
                g.fill();
                g.shadowBlur = 0;
                if (bonus && !(bonus.until - now() < 2000 && Math.floor(now() / 140) % 2)) {
                    const B = BONUS[bonus.type];
                    pill(g, bonus.x * CELL + CELL / 2, bonus.y * CELL + CELL / 2, B.label, B.color, 0.9);
                }
                snake.forEach((s, i) => {
                    if (i === 0) { g.fillStyle = '#ffffff'; g.shadowColor = vpn ? '#c56cf0' : slow ? '#3ddc97' : '#4f5bd5'; g.shadowBlur = 14; }
                    else { g.fillStyle = COLORS[Math.min(COLORS.length - 1, Math.floor(i / snake.length * COLORS.length))]; g.shadowBlur = 0; }
                    g.globalAlpha = vpn && i > 0 ? 0.65 : 1;
                    roundRect(g, s.x * CELL + 2, s.y * CELL + 2, CELL - 4, CELL - 4, 6);
                    g.fill();
                });
                g.globalAlpha = 1; g.shadowBlur = 0;
                parts = drawSparks(g, parts, f);
                floats = drawFloats(g, floats, f, S);
            }
            function start() {
                clearOverlay(root);
                if (state !== 'ready') return;
                state = 'run'; acc = 0;
            }
            const loop = rafLoop(f => {
                if (state === 'run') {
                    acc += f * 16.67;
                    const d = slowUntil > now() ? delay * 1.7 : delay;
                    if (acc >= d) { acc = 0; step(); }
                }
                draw(f);
            });
            const onKey = e => {
                if (!root.isConnected) return;
                const k = keyOf(e);
                if (KEYS[k]) { e.preventDefault(); if (state === 'over') return; turn(k); if (state === 'ready') start(); }
                else if (k === ' ' && state === 'ready') { e.preventDefault(); start(); }
            };
            document.addEventListener('keydown', onKey);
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
            overlay(root, 'Packet Snake', 'Flèches, ZQSD ou glisse pour diriger. Bonus à ramasser : paquet doré (+5), QoS (ralenti), ZIP (queue raccourcie), VPN (traverse les murs).', 'Démarrer', start);
            loop.start();
            return { destroy() { loop.stop(); document.removeEventListener('keydown', onKey); state = 'over'; } };
        }
    };

    /* ==========================================================
       2. PING : renvoie la balle, premier à 7 points
          Bonus (touchés par la balle) : XL, XS, ralenti, turbo
       ========================================================== */
    GAMES.pong = {
        name: 'Ping',
        desc: 'Renvoie la balle contre l’IA. Premier à 7 points.',
        powers: 'XL · XS · Ralenti · Turbo',
        icon: 'fa-table-tennis-paddle-ball',
        start(root, api) {
            const W = 640, H = 420, PH = 88, PW = 12, R = 7, MARGIN = 20;
            const P1 = MARGIN + PW, P2 = W - MARGIN - PW;
            const cv = makeCanvas(root, W, H);
            const g = cv.getContext('2d');
            const POW = {
                big: { label: 'XL', color: '#3ddc97' },
                small: { label: 'XS', color: '#ff4d6d' },
                slow: { label: 'SLO', color: '#4f9dff' },
                turbo: { label: 'TRB', color: '#fa7e1e' }
            };
            let py, ay, bx, by, vx, vy, sp, pl, ai, state = 'ready', mouseY = null, lastHit = null;
            let power = null, nextPower = 0, eff, floats = [], parts = [], hudT = 0;
            const keys = {};

            const height = side => PH * (eff[side].big > now() ? 1.5 : 1) * (eff[side].small > now() ? 0.6 : 1);
            function serve(dir) {
                bx = W / 2; by = H / 2; sp = 5.4; lastHit = null;
                const a = Math.random() * 0.6 - 0.3;
                vx = dir * sp * Math.cos(a); vy = sp * Math.sin(a);
            }
            function hud() {
                let t = 'Toi ' + pl + ' · IA ' + ai + ' · premier à 7';
                const fx = [];
                if (eff.pl.big > now()) fx.push('XL ' + secsLeft(eff.pl.big) + ' s');
                if (eff.pl.small > now()) fx.push('XS ' + secsLeft(eff.pl.small) + ' s');
                if (fx.length) t += ' · toi : ' + fx.join(', ');
                api.hud(t);
            }
            function reset() {
                py = ay = H / 2 - PH / 2; pl = 0; ai = 0; state = 'ready';
                eff = { pl: { big: 0, small: 0 }, ai: { big: 0, small: 0 } };
                power = null; nextPower = now() + 5000; floats = []; parts = [];
                serve(Math.random() < 0.5 ? 1 : -1); hud(); draw(0);
            }
            const renorm = () => { const m = Math.hypot(vx, vy) || 1; vx = vx / m * sp; vy = vy / m * sp; };
            function bounce(top, h) {
                const rel = clamp((by - top) / h - 0.5, -0.5, 0.5);
                sp = Math.min(14, sp + 0.3);
                const ang = rel * 1.9;
                vx = Math.sign(vx) * sp * Math.cos(ang);
                vy = sp * Math.sin(ang);
            }
            function applyPower(type) {
                // Le bonus profite à celui qui a frappé la balle en dernier
                const owner = lastHit || (vx > 0 ? 'pl' : 'ai');
                const opp = owner === 'pl' ? 'ai' : 'pl';
                let txt = '';
                if (type === 'big') { eff[owner].big = now() + 8000; txt = owner === 'pl' ? 'Grande raquette pour toi !' : 'Grande raquette pour l’IA'; }
                if (type === 'small') { eff[opp].small = now() + 8000; txt = opp === 'ai' ? 'Raquette de l’IA réduite !' : 'Ta raquette rétrécit…'; }
                if (type === 'slow') { sp = Math.max(4.5, sp * 0.6); renorm(); txt = 'Balle ralentie'; }
                if (type === 'turbo') { sp = Math.min(14, sp * 1.35); renorm(); txt = 'Turbo !'; }
                addFloat(floats, power.x, power.y - 20, txt, POW[type].color);
                sparks(parts, power.x, power.y, POW[type].color, 22);
                api.sfx('power');
                hud();
            }
            function point(dir) {
                api.sfx(dir === -1 ? 'lose' : 'score');
                hud();
                if (pl >= 7 || ai >= 7) {
                    state = 'over';
                    setTimeout(() => api.sfx(pl > ai ? 'win' : 'over'), 300);
                    overlay(root, pl > ai ? 'Gagné !' : 'Perdu…', 'Score final : ' + pl + ' – ' + ai, 'Rejouer', () => { reset(); start(); });
                    return;
                }
                serve(dir);
            }
            function step(f) {
                const php = height('pl'), aph = height('ai');
                if (keys.ArrowUp) py -= 8 * f;
                if (keys.ArrowDown) py += 8 * f;
                if (mouseY !== null) py = mouseY - php / 2;
                py = clamp(py, 0, H - php);
                const target = by - aph / 2 + Math.sin(now() / 260) * 12;
                ay += clamp(target - ay, -4.6 * f, 4.6 * f);
                ay = clamp(ay, 0, H - aph);

                if (!power && now() > nextPower) {
                    power = { x: W * 0.3 + Math.random() * W * 0.4, y: 40 + Math.random() * (H - 80), type: pick(Object.keys(POW)), until: now() + 9000 };
                }
                if (power && now() > power.until) { power = null; nextPower = now() + 4000; }

                // Déplacement découpé en petits pas (3 px max) : la balle ne traverse plus les raquettes
                const n = Math.max(1, Math.ceil(Math.max(Math.abs(vx), Math.abs(vy)) * f / 3));
                for (let s = 0; s < n; s++) {
                    bx += vx * f / n; by += vy * f / n;
                    if (by < R) { by = R; vy = Math.abs(vy); api.sfx('wall'); }
                    if (by > H - R) { by = H - R; vy = -Math.abs(vy); api.sfx('wall'); }
                    if (vx < 0 && bx - R <= P1 && bx >= MARGIN - R && by + R >= py && by - R <= py + php) {
                        bx = P1 + R; vx = Math.abs(vx); bounce(py, php); lastHit = 'pl'; api.sfx('bounce', Math.round(sp));
                    }
                    if (vx > 0 && bx + R >= P2 && bx <= W - MARGIN + R && by + R >= ay && by - R <= ay + aph) {
                        bx = P2 - R; vx = -Math.abs(vx); bounce(ay, aph); lastHit = 'ai'; api.sfx('bounce', Math.round(sp) - 5);
                    }
                    if (power && Math.hypot(bx - power.x, by - power.y) < R + 16) {
                        applyPower(power.type);
                        power = null; nextPower = now() + 6000 + Math.random() * 5000;
                    }
                    if (bx < -R || bx > W + R) break;
                }
                if (bx < -R) { ai++; point(-1); }
                else if (bx > W + R) { pl++; point(1); }
                hudT += f;
                if (hudT > 30) { hudT = 0; hud(); }
            }
            function draw(f) {
                g.fillStyle = '#0b0c12'; g.fillRect(0, 0, W, H);
                g.setLineDash([10, 12]); g.strokeStyle = 'rgba(255,255,255,0.14)'; g.lineWidth = 3;
                g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke(); g.setLineDash([]);
                g.font = '700 64px Poppins, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'top';
                g.fillStyle = 'rgba(255,255,255,0.12)';
                g.fillText(String(pl), W / 4, 14); g.fillText(String(ai), (W * 3) / 4, 14);
                const php = height('pl'), aph = height('ai');
                const grad = (y, h) => { const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#feda75'); gr.addColorStop(0.5, '#d62976'); gr.addColorStop(1, '#4f5bd5'); return gr; };
                g.fillStyle = grad(py, php); roundRect(g, MARGIN, py, PW, php, 5); g.fill();
                g.fillStyle = grad(ay, aph); roundRect(g, P2, ay, PW, aph, 5); g.fill();
                if (power && !(power.until - now() < 2000 && Math.floor(now() / 140) % 2)) {
                    const P = POW[power.type];
                    pill(g, power.x, power.y, P.label, P.color, 1.2);
                }
                g.shadowColor = sp > 10 ? '#fa7e1e' : '#007bff'; g.shadowBlur = 18; g.fillStyle = '#ffffff';
                g.beginPath(); g.arc(bx, by, R, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
                parts = drawSparks(g, parts, f);
                floats = drawFloats(g, floats, f, W);
            }
            function start() {
                clearOverlay(root);
                if (state !== 'ready') return;
                state = 'run';
                nextPower = now() + 5000;
            }

            const loop = rafLoop(f => { if (state === 'run') step(f); draw(f); });
            const kd = e => { if (!root.isConnected) return; if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); keys[e.key] = true; if (state === 'ready') start(); } };
            const ku = e => { keys[e.key] = false; };
            const onPtr = e => { mouseY = toLocal(cv, e, W, H).y; if (state === 'ready' && e.type === 'pointerdown') start(); };
            document.addEventListener('keydown', kd);
            document.addEventListener('keyup', ku);
            cv.addEventListener('pointermove', onPtr);
            cv.addEventListener('pointerdown', onPtr);
            cv.addEventListener('pointerleave', () => { mouseY = null; });

            reset();
            overlay(root, 'Ping', 'Souris, doigt ou flèches pour bouger la raquette. Touche les bonus avec la balle : XL (grande raquette), XS (rétrécit l’adversaire), ralenti, turbo.', 'Démarrer', start);
            loop.start();
            return { destroy() { loop.stop(); document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku); } };
        }
    };

    /* ==========================================================
       3. DÉMINEUR : découvre les cases, évite les bugs (mines)
          Pouvoirs : Scanner (repère une mine), Sauvegarde (survit à une mine)
       ========================================================== */
    GAMES.mines = {
        name: 'Démineur',
        desc: 'Découvre les cases sans faire sauter le serveur.',
        powers: 'Scanner · Sauvegarde',
        icon: 'fa-bomb',
        start(root, api) {
            const N = 10, MINES = 14;
            let board, open, flag, state, t0 = 0, tick = 0, suppress = false, scans = 1, saves = 1;
            const scanned = new Set();
            const info = document.createElement('div');
            info.className = 'minfo';
            const left = document.createElement('span');
            const time = document.createElement('span');
            info.append(left, time);
            const grid = document.createElement('div');
            grid.className = 'mgrid';
            grid.style.gridTemplateColumns = `repeat(${N}, 1fr)`;
            const tools = document.createElement('div');
            tools.className = 'mtools';
            const scanBtn = document.createElement('button');
            scanBtn.type = 'button'; scanBtn.className = 'ptool';
            const saveEl = document.createElement('span');
            saveEl.className = 'ptool passive';
            tools.append(scanBtn, saveEl);
            root.append(info, grid, tools);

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
            function paintTools() {
                scanBtn.innerHTML = '<i class="fas fa-satellite-dish"></i> Scanner <b>' + scans + '</b>';
                scanBtn.disabled = !scans || state === 'over' || state === 'won';
                saveEl.innerHTML = '<i class="fas fa-shield-halved"></i> Sauvegarde <b>' + saves + '</b>';
                saveEl.classList.toggle('used', !saves);
            }
            function newGame() {
                board = new Array(N * N).fill(0);
                open = new Array(N * N).fill(false);
                flag = new Array(N * N).fill(false);
                scanned.clear();
                state = 'ready'; scans = 1; saves = 1;
                clearInterval(tick);
                render(); hud(); paintTools();
            }
            function place(safe) {
                const forbidden = new Set([safe, ...nb(safe)]);
                const pool = [];
                for (let i = 0; i < N * N; i++) if (!forbidden.has(i)) pool.push(i);
                shuffle(pool);
                for (let k = 0; k < MINES; k++) board[pool[k]] = -1;
                for (let i = 0; i < N * N; i++) if (board[i] !== -1) board[i] = nb(i).filter(j => board[j] === -1).length;
            }
            function flood(i) {
                const q = [i];
                let count = 0;
                while (q.length) {
                    const c = q.pop();
                    if (open[c] || flag[c]) continue;
                    open[c] = true; count++;
                    if (board[c] === 0) nb(c).forEach(n => { if (!open[n]) q.push(n); });
                }
                return count;
            }
            function reveal(i) {
                if (state === 'over' || state === 'won' || open[i] || flag[i]) return;
                if (state === 'ready') {
                    place(i); state = 'run'; t0 = Date.now();
                    tick = setInterval(hud, 500);
                }
                if (board[i] === -1) {
                    if (saves > 0) {
                        // La sauvegarde neutralise la mine au lieu d'exploser
                        saves--; flag[i] = true; scanned.add(i);
                        render(); hud(); paintTools();
                        toast(root, 'Sauvegarde restaurée : mine neutralisée 🛡');
                        api.sfx('shield');
                        return;
                    }
                    open[i] = true; state = 'over'; clearInterval(tick);
                    board.forEach((v, j) => { if (v === -1) open[j] = true; });
                    render(); hud(); paintTools();
                    api.sfx('explode');
                    setTimeout(() => api.sfx('over'), 350);
                    overlay(root, 'Boum 💥', 'Un serveur a explosé. Réessaie !', 'Rejouer', newGame);
                    return;
                }
                const n = flood(i);
                api.sfx(n > 1 ? 'blip' : 'click', n > 1 ? Math.min(12, n) : 0);
                render(); hud();
                checkWin();
            }
            function toggleFlag(i) {
                if (state === 'over' || state === 'won' || open[i]) return;
                flag[i] = !flag[i];
                if (!flag[i]) scanned.delete(i);
                api.sfx('hit', -12);
                render(); hud();
            }
            function scan() {
                if (state !== 'run') { toast(root, 'Révèle d’abord une case'); api.sfx('bad'); return; }
                if (!scans) return;
                const cand = [];
                board.forEach((v, j) => { if (v === -1 && !flag[j]) cand.push(j); });
                if (!cand.length) return;
                const j = pick(cand);
                flag[j] = true; scanned.add(j); scans--;
                render(); hud(); paintTools();
                toast(root, 'Scanner : une mine repérée 🛰');
                api.sfx('power');
            }
            scanBtn.addEventListener('click', scan);
            function checkWin() {
                const ok = board.every((v, j) => v === -1 || open[j]);
                if (!ok) return;
                state = 'won'; clearInterval(tick);
                const secs = Math.floor((Date.now() - t0) / 1000);
                const bestT = api.best('mines');
                if (!bestT || secs < bestT) setBest('mines', secs);
                hud(); paintTools();
                api.sfx('win');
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
                        if (scanned.has(i)) c.classList.add('scanned');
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
            overlay(root, 'Démineur', 'Clic gauche : révéler · clic droit ou appui long : drapeau. Pouvoirs : Scanner (repère une mine) et Sauvegarde (survit à une explosion).', 'Démarrer', () => {});
            return { destroy() { clearInterval(tick); } };
        }
    };

    /* ==========================================================
       4. FIREWALL : bloque les paquets malveillants, laisse passer les autres
          Paquets bonus (bleus) : PATCH (+1 vie), SCAN (bloque tout), QoS (ralenti)
       ========================================================== */
    GAMES.firewall = {
        name: 'Firewall',
        desc: 'Clique sur les paquets malveillants. Ne bloque pas le trafic légitime.',
        powers: 'PATCH · SCAN · QoS',
        icon: 'fa-shield-halved',
        start(root, api) {
            const W = 520, H = 600, BAR = H - 64;
            const cv = makeCanvas(root, W, H);
            const g = cv.getContext('2d');
            const OK = ['HTTPS', 'DNS', 'SMTP', 'SSH', 'HTTP', 'NTP', 'DHCP', 'IMAP'];
            const BAD = ['MALWARE', 'SQLi', 'DDoS', 'BRUTE', 'VIRUS', 'ROOTKIT', 'PHISH', 'XSS'];
            const SPECIAL = ['PATCH', 'SCAN', 'QoS'];
            let pk, lives, score, level, spawnT, flashes, bursts, floats, slowUntil, scanT, state = 'ready';
            const loop = rafLoop(f => { if (state === 'run') step(f); draw(f); });

            function hud() {
                let t = 'Score ' + score + ' · Vies ' + '♥'.repeat(Math.max(0, lives)) + ' · Niveau ' + level + ' · Record ' + api.best('fw');
                if (slowUntil > now()) t += ' · QoS ' + secsLeft(slowUntil) + ' s';
                api.hud(t);
            }
            function reset() {
                pk = []; lives = 3; score = 0; level = 1; spawnT = 0; flashes = []; bursts = []; floats = []; slowUntil = 0; scanT = 0; state = 'ready';
                hud(); draw(0);
            }
            function spawn() {
                const r = Math.random();
                const special = r < 0.07 ? pick(SPECIAL) : null;
                const bad = !special && r < 0.42;
                pk.push({
                    x: 30 + Math.random() * (W - 130), y: -30,
                    v: (0.9 + level * 0.22) * (0.8 + Math.random() * 0.5),
                    bad, special, label: special || pick(bad ? BAD : OK), gone: false
                });
            }
            function step(f) {
                spawnT += f;
                const gap = Math.max(24, 84 - level * 7);
                if (spawnT > gap) { spawnT = 0; spawn(); }
                const sf = slowUntil > now() ? 0.45 : 1;
                for (const p of pk) {
                    p.y += p.v * f * sf;
                    if (p.y > BAR && !p.gone) {
                        p.gone = true;
                        if (p.bad) { lives--; flashes.push({ t: 0 }); api.sfx('hurt'); hud(); }
                    }
                }
                pk = pk.filter(p => !p.gone || p.y < BAR + 60);
                for (const b of bursts) b.t += f;
                bursts = bursts.filter(b => b.t < 40);
                for (const fl of flashes) fl.t += f;
                flashes = flashes.filter(fl => fl.t < 22);
                if (scanT > 0) scanT -= f;
                if (score >= level * 100) { level++; api.sfx('score'); addFloat(floats, W / 2, H / 2, 'Niveau ' + level, '#feda75'); hud(); }
                if (lives <= 0) over();
            }
            function over() {
                if (state === 'over') return;
                state = 'over';
                setBest('fw', Math.max(api.best('fw'), score));
                api.sfx('over');
                hud();
                overlay(root, 'Système compromis', 'Score : ' + score + ' · niveau ' + level, 'Rejouer', () => { reset(); start(); });
            }
            function useSpecial(p) {
                let txt = '';
                if (p.special === 'PATCH') { lives = Math.min(5, lives + 1); txt = 'PATCH : +1 vie'; }
                if (p.special === 'QoS') { slowUntil = now() + 5000; txt = 'QoS : trafic ralenti'; }
                if (p.special === 'SCAN') {
                    let n = 0;
                    for (const q of pk) if (q.bad && !q.gone) { q.gone = true; n++; score += 10; bursts.push({ x: q.x + 46, y: q.y, t: 0 }); }
                    scanT = 40;
                    txt = 'SCAN : ' + n + ' menace(s) bloquée(s)';
                }
                addFloat(floats, p.x + 46, p.y - 20, txt, '#8fc1ff');
                api.sfx('power');
                hud();
            }
            function hit(e) {
                const { x, y } = toLocal(cv, e, W, H);
                for (let i = pk.length - 1; i >= 0; i--) {
                    const p = pk[i];
                    if (p.gone) continue;
                    if (x > p.x - 8 && x < p.x + 100 && y > p.y - 18 && y < p.y + 18) {
                        p.gone = true;
                        if (p.special) useSpecial(p);
                        else if (p.bad) { score += 10; bursts.push({ x: p.x + 46, y: p.y, t: 0 }); api.sfx('pop', rnd(6)); }
                        else { lives--; flashes.push({ t: 0 }); api.sfx('bad'); addFloat(floats, p.x + 46, p.y - 18, 'Trafic légitime bloqué !', '#ff8aa0'); }
                        hud();
                        if (lives <= 0) over();
                        return;
                    }
                }
            }
            function draw(f) {
                g.fillStyle = '#0a0b10'; g.fillRect(0, 0, W, H);
                gridBg(g, W, H, 24, 0.03);
                if (slowUntil > now()) { g.fillStyle = 'rgba(79,157,255,0.07)'; g.fillRect(0, 0, W, H); }
                g.font = '600 13px "JetBrains Mono", monospace';
                g.textBaseline = 'middle'; g.textAlign = 'left';
                for (const p of pk) {
                    if (p.gone) continue;
                    if (p.special) {
                        g.shadowColor = '#4f9dff'; g.shadowBlur = 14;
                        g.fillStyle = 'rgba(79,157,255,0.28)'; g.strokeStyle = '#8fc1ff';
                    } else {
                        g.fillStyle = p.bad ? 'rgba(255,77,109,0.2)' : 'rgba(61,220,151,0.16)';
                        g.strokeStyle = p.bad ? '#ff4d6d' : '#3ddc97';
                    }
                    g.lineWidth = 1.5;
                    roundRect(g, p.x - 4, p.y - 14, 100, 28, 8); g.fill(); g.stroke();
                    g.shadowBlur = 0;
                    g.fillStyle = p.special ? '#ffffff' : p.bad ? '#ff8aa0' : '#7cffb2';
                    g.fillText((p.special ? '★ ' : '') + p.label, p.x + 6, p.y + 1);
                }
                if (scanT > 0) {
                    const y = H * (1 - scanT / 40);
                    const gr = g.createLinearGradient(0, y - 30, 0, y);
                    gr.addColorStop(0, 'rgba(79,157,255,0)'); gr.addColorStop(1, 'rgba(143,193,255,0.6)');
                    g.fillStyle = gr; g.fillRect(0, y - 30, W, 30);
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
                floats = drawFloats(g, floats, f, W);
            }
            function start() {
                clearOverlay(root);
                if (state !== 'ready') return;
                state = 'run';
            }
            cv.addEventListener('pointerdown', e => { if (state === 'ready') start(); else if (state === 'run') hit(e); });

            reset();
            overlay(root, 'Firewall', 'Clique les paquets rouges (malveillants), laisse passer les verts. Les paquets bleus ★ sont des bonus : PATCH (+1 vie), SCAN (bloque toutes les menaces), QoS (ralentit le trafic).', 'Démarrer', start);
            loop.start();
            return { destroy() { loop.stop(); } };
        }
    };

    /* ==========================================================
       5. QUIZ BINAIRE : conversions et calculs réseau, 15 s par question
          Jokers : 50/50, +10 s, passer (une fois chacun)
       ========================================================== */
    GAMES.quiz = {
        name: 'Quiz Binaire',
        desc: 'Binaire, hexadécimal, masques : 10 questions, 15 s chacune.',
        powers: 'Jokers 50/50 · +10 s · Passer',
        icon: 'fa-microchip',
        start(root, api) {
            const TOTAL = 10, TIME = 15;
            let qi = 0, score = 0, cur = null, answered = true, timerId = 0, nextId = 0, deadline = 0, lastTick = 0;
            let used = { half: false, time: false, skip: false };
            const card = document.createElement('div');
            card.className = 'quiz';
            const bar = document.createElement('div');
            bar.className = 'qbar';
            bar.appendChild(document.createElement('i'));
            const q = document.createElement('p');
            q.className = 'qtext';
            const choices = document.createElement('div');
            choices.className = 'qchoices';
            const jokers = document.createElement('div');
            jokers.className = 'qjokers';
            const mkJoker = (key, icon, label) => {
                const b = document.createElement('button');
                b.type = 'button'; b.className = 'ptool';
                b.innerHTML = '<i class="fas ' + icon + '"></i> ' + label;
                b.addEventListener('click', () => joker(key));
                jokers.appendChild(b);
                return b;
            };
            const J = { half: mkJoker('half', 'fa-scissors', '50/50'), time: mkJoker('time', 'fa-stopwatch', '+10 s'), skip: mkJoker('skip', 'fa-forward', 'Passer') };
            const foot = document.createElement('p');
            foot.className = 'qfoot';
            card.append(bar, q, choices, jokers, foot);
            root.appendChild(card);

            const paintJokers = () => Object.keys(J).forEach(k => { J[k].disabled = used[k] || answered; J[k].classList.toggle('used', used[k]); });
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
                    return { text: `Comment s'écrit ${n} en binaire (8 bits) ?`, ans: bin, opts: distract(bin, () => rnd(256).toString(2).padStart(8, '0')) };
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
                hud(); paintJokers();
                deadline = Date.now() + TIME * 1000;
                lastTick = 0;
                clearInterval(timerId);
                timerId = setInterval(() => {
                    const left = (deadline - Date.now()) / 1000;
                    bar.firstElementChild.style.width = clamp(left / TIME * 100, 0, 100) + '%';
                    const sec = Math.ceil(left);
                    if (left > 0 && left < 4 && sec !== lastTick) { lastTick = sec; api.sfx('tick'); }
                    if (left <= 0) answer(null, null);
                }, 100);
            }
            function joker(k) {
                if (used[k] || answered) return;
                used[k] = true;
                if (k === 'half') {
                    const wrong = shuffle([...choices.children].filter(b => b.textContent !== cur.ans && !b.disabled));
                    wrong.slice(0, 2).forEach(b => { b.disabled = true; b.classList.add('gone'); });
                    toast(root, '50/50 : deux mauvaises réponses retirées');
                }
                if (k === 'time') { deadline += 10000; toast(root, '+10 secondes ⏱'); }
                if (k === 'skip') { toast(root, 'Question passée'); api.sfx('power'); ask(); return; }
                api.sfx('power');
                paintJokers();
            }
            function answer(btn, val) {
                if (answered) return;
                answered = true;
                clearInterval(timerId);
                const ok = val === cur.ans;
                if (ok) score++;
                api.sfx(ok ? 'good' : 'bad');
                [...choices.children].forEach(b => {
                    b.disabled = true;
                    if (b.textContent === cur.ans) b.classList.add('good');
                    else if (b === btn) b.classList.add('bad');
                });
                foot.textContent = ok ? '✔ Bien joué !' : (btn ? '✖ Raté : la bonne réponse était ' + cur.ans : '⏱ Temps écoulé : ' + cur.ans);
                hud(); paintJokers();
                nextId = setTimeout(() => {
                    if (!root.isConnected) return;
                    qi++;
                    if (qi < TOTAL) ask(); else end();
                }, 1200);
            }
            function end() {
                const bestS = api.best('quiz');
                if (score > bestS) setBest('quiz', score);
                api.sfx(score >= 8 ? 'win' : 'over');
                overlay(root, score >= 8 ? 'Excellent 🏆' : 'Quiz terminé', 'Score : ' + score + ' / ' + TOTAL + (score > bestS ? ' · nouveau record !' : ''), 'Rejouer', () => {
                    qi = 0; score = 0; used = { half: false, time: false, skip: false }; ask();
                });
                api.hud('Terminé · Score ' + score + '/' + TOTAL + ' · Record ' + api.best('quiz'));
            }

            paintJokers();
            overlay(root, 'Quiz Binaire', 'Clique sur la bonne réponse avant la fin de la barre. Trois jokers, une fois chacun : 50/50, +10 s et Passer.', 'Démarrer', ask);
            return { destroy() { clearInterval(timerId); clearTimeout(nextId); } };
        }
    };

    /* ==========================================================
       6. DÉFRAGMENTEUR : un casse-briques sur les blocs d'un disque
          Bonus (à rattraper) : XL, multi-balle, balle de feu, ralenti, +1 vie
       ========================================================== */
    GAMES.defrag = {
        name: 'Défragmenteur',
        desc: 'Casse-briques : libère les blocs fragmentés du disque. 3 vies.',
        powers: 'XL · Multi-balle · FIRE · Ralenti · +1 vie',
        icon: 'fa-hard-drive',
        start(root, api) {
            const W = 640, H = 480, PH = 12, R = 7, COLS = 10, ROWS = 6, BW = 56, BH = 20, GAP = 6, TOP = 54;
            const LEFT = (W - (COLS * BW + (COLS - 1) * GAP)) / 2;
            const PADY = H - 40;
            const cv = makeCanvas(root, W, H);
            const g = cv.getContext('2d');
            const DROPS = {
                wide: { label: 'XL', color: '#3ddc97', txt: 'Raquette élargie' },
                multi: { label: 'x3', color: '#feda75', txt: 'Multi-balle !' },
                fire: { label: 'FIRE', color: '#ff6b3d', txt: 'Balle de feu !' },
                slow: { label: 'SLO', color: '#4f9dff', txt: 'Balle ralentie' },
                life: { label: '+1', color: '#ff4d8a', txt: '+1 vie' }
            };
            let px, balls, sp, bricks, lives, score, level, stuck, mouseX = null, parts = [], drops = [], floats = [];
            let wideUntil = 0, fireUntil = 0, hudT = 0, state = 'ready';
            const keys = {};

            const pw = () => (wideUntil > now() ? 160 : 100);
            function hud() {
                let t = 'Score ' + score + ' · Vies ' + '♥'.repeat(Math.max(0, lives)) + ' · Niveau ' + level + ' · Record ' + api.best('defrag');
                if (wideUntil > now()) t += ' · XL ' + secsLeft(wideUntil) + ' s';
                if (fireUntil > now()) t += ' · FIRE ' + secsLeft(fireUntil) + ' s';
                api.hud(t);
            }
            function build() {
                bricks = [];
                for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
                    const hp = level >= 2 && Math.random() < Math.min(0.45, 0.12 * level) ? 2 : 1;
                    bricks.push({ x: LEFT + c * (BW + GAP), y: TOP + r * (BH + GAP), hp, row: r, col: COLORS[r % COLORS.length], alive: true });
                }
            }
            function resetBall() {
                stuck = true; sp = 5 + level * 0.5; fireUntil = 0;
                balls = [{ x: px + pw() / 2, y: PADY - R, vx: 0, vy: 0 }];
            }
            function reset() {
                level = 1; lives = 3; score = 0; px = W / 2 - 50; parts = []; drops = []; floats = []; wideUntil = 0; state = 'ready';
                build(); resetBall(); hud(); draw(0);
            }
            function launch() {
                if (!stuck) return;
                stuck = false;
                const a = Math.random() * 0.8 - 0.4;
                balls[0].vx = sp * Math.sin(a); balls[0].vy = -sp * Math.cos(a);
                api.sfx('blip');
            }
            const setSpeed = b => { const m = Math.hypot(b.vx, b.vy) || 1; b.vx = b.vx / m * sp; b.vy = b.vy / m * sp; };
            function applyDrop(type, x) {
                if (type === 'wide') wideUntil = now() + 12000;
                if (type === 'multi') {
                    if (stuck) launch();
                    const add = [];
                    for (const b of balls) {
                        for (const da of [-0.45, 0.45]) {
                            if (balls.length + add.length >= 6) break;
                            const ang = Math.atan2(b.vx, -b.vy) + da;
                            add.push({ x: b.x, y: b.y, vx: sp * Math.sin(ang), vy: -sp * Math.cos(ang) });
                        }
                    }
                    balls.push(...add);
                }
                if (type === 'fire') fireUntil = now() + 7000;
                if (type === 'slow') { sp = Math.max(4, sp * 0.7); balls.forEach(setSpeed); }
                if (type === 'life') lives = Math.min(5, lives + 1);
                addFloat(floats, x, PADY - 30, DROPS[type].txt, DROPS[type].color);
                sparks(parts, x, PADY, DROPS[type].color, 18);
                api.sfx('power');
                hud();
            }
            function over() {
                state = 'over';
                setBest('defrag', Math.max(api.best('defrag'), score));
                api.sfx('over');
                hud();
                overlay(root, 'Défragmentation interrompue', 'Score : ' + score + ' · niveau ' + level, 'Rejouer', () => { reset(); start(); });
            }
            function step(f) {
                if (keys.ArrowLeft) px -= 9 * f;
                if (keys.ArrowRight) px += 9 * f;
                if (mouseX !== null) px = mouseX - pw() / 2;
                px = clamp(px, 0, W - pw());
                if (stuck) { balls[0].x = px + pw() / 2; balls[0].y = PADY - R; }
                else {
                    const fire = fireUntil > now();
                    for (const b of balls) {
                        const n = Math.max(1, Math.ceil(Math.max(Math.abs(b.vx), Math.abs(b.vy)) * f / 3));
                        for (let s = 0; s < n; s++) {
                            b.x += b.vx * f / n; b.y += b.vy * f / n;
                            if (b.x < R) { b.x = R; b.vx = Math.abs(b.vx); api.sfx('wall'); }
                            if (b.x > W - R) { b.x = W - R; b.vx = -Math.abs(b.vx); api.sfx('wall'); }
                            if (b.y < R) { b.y = R; b.vy = Math.abs(b.vy); api.sfx('wall'); }
                            if (b.vy > 0 && b.y + R >= PADY && b.y - R <= PADY + PH && b.x + R >= px && b.x - R <= px + pw()) {
                                b.y = PADY - R;
                                const ang = clamp((b.x - px) / pw() - 0.5, -0.5, 0.5) * 2.2;
                                b.vx = sp * Math.sin(ang); b.vy = -sp * Math.cos(ang);
                                api.sfx('bounce');
                            }
                            for (const br of bricks) {
                                if (!br.alive) continue;
                                if (b.x + R < br.x || b.x - R > br.x + BW || b.y + R < br.y || b.y - R > br.y + BH) continue;
                                if (!fire) {
                                    const ox = Math.min(b.x + R - br.x, br.x + BW - (b.x - R));
                                    const oy = Math.min(b.y + R - br.y, br.y + BH - (b.y - R));
                                    if (ox < oy) { b.x += b.x < br.x + BW / 2 ? -ox : ox; b.vx = -b.vx; }
                                    else { b.y += b.y < br.y + BH / 2 ? -oy : oy; b.vy = -b.vy; }
                                }
                                br.hp = fire ? 0 : br.hp - 1;
                                if (br.hp <= 0) {
                                    br.alive = false; score += 10 * level;
                                    sparks(parts, br.x + BW / 2, br.y + BH / 2, fire ? '#ff6b3d' : br.col);
                                    api.sfx('hit', 12 - br.row * 2);
                                    if (Math.random() < 0.15) drops.push({ x: br.x + BW / 2, y: br.y + BH / 2, type: pick(Object.keys(DROPS)) });
                                } else { score += 2; api.sfx('blip', -5); }
                                hud();
                                break;
                            }
                            if (b.y > H + R) break;
                        }
                    }
                    balls = balls.filter(b => b.y <= H + R);
                    if (!balls.length) {
                        lives--; api.sfx('lose'); hud();
                        if (lives <= 0) { over(); return; }
                        resetBall();
                    }
                }
                for (const d of drops) {
                    d.y += 2.4 * f;
                    if (d.y + 10 >= PADY && d.y - 10 <= PADY + PH && d.x >= px - 14 && d.x <= px + pw() + 14) { d.got = true; applyDrop(d.type, d.x); }
                }
                drops = drops.filter(d => !d.got && d.y < H + 20);
                if (bricks.every(b => !b.alive)) {
                    level++; score += 50; api.sfx('win');
                    addFloat(floats, W / 2, H / 2, 'Niveau ' + level + ' !', '#feda75');
                    drops = []; build(); resetBall(); hud();
                }
                hudT += f;
                if (hudT > 30) { hudT = 0; hud(); }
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
                for (const d of drops) pill(g, d.x, d.y, DROPS[d.type].label, DROPS[d.type].color);
                parts = drawSparks(g, parts, f);
                const w = pw();
                const gr = g.createLinearGradient(px, 0, px + w, 0);
                gr.addColorStop(0, '#feda75'); gr.addColorStop(0.5, '#d62976'); gr.addColorStop(1, '#4f5bd5');
                g.fillStyle = gr; roundRect(g, px, PADY, w, PH, 6); g.fill();
                const fire = fireUntil > now();
                for (const b of balls) {
                    g.shadowColor = fire ? '#ff6b3d' : '#007bff'; g.shadowBlur = fire ? 24 : 16; g.fillStyle = fire ? '#ffd2b8' : '#fff';
                    g.beginPath(); g.arc(b.x, b.y, R, 0, Math.PI * 2); g.fill();
                }
                g.shadowBlur = 0;
                if (stuck && state === 'run') {
                    g.fillStyle = 'rgba(255,255,255,0.55)'; g.font = '600 14px Poppins, sans-serif';
                    g.textAlign = 'center'; g.textBaseline = 'middle';
                    g.fillText('Clic, toucher ou Espace pour lancer', W / 2, H / 2 + 60);
                }
                floats = drawFloats(g, floats, f, W);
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
            overlay(root, 'Défragmenteur', 'Souris, doigt ou flèches pour la raquette, clic ou Espace pour lancer. Rattrape les bonus qui tombent : XL, multi-balle, balle de feu, ralenti, +1 vie.', 'Démarrer', start);
            loop.start();
            return { destroy() { loop.stop(); document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku); } };
        }
    };

    /* ==========================================================
       7. STACK OVERFLOW : un Tetris où la pile ne doit pas déborder
          Pouvoir : Garbage Collector (efface les 2 lignes du bas)
       ========================================================== */
    GAMES.tetris = {
        name: 'Stack Overflow',
        desc: 'Empile les blocs de code et efface les lignes avant le débordement de pile.',
        powers: 'Garbage Collector',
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
            let board, cur, next, bag = [], score, lines, level, dropT, flash, gcCharges, gcLines, gcFlash, floats = [], state = 'ready';

            const newBoard = () => Array.from({ length: ROWS }, () => new Array(COLS).fill(null));
            const take = () => { if (!bag.length) bag = shuffle(Object.keys(SHAPES)); return bag.pop(); };
            const piece = t => ({ t, m: SHAPES[t].map(r => r.slice()), x: Math.floor((COLS - SHAPES[t][0].length) / 2), y: t === 'I' ? -1 : 0 });
            const rot = m => m[0].map((_, i) => m.map(r => r[i]).reverse());
            const fits = (m, x, y) => m.every((r, j) => r.every((v, i) => {
                if (!v) return true;
                const cx = x + i, cy = y + j;
                return cx >= 0 && cx < COLS && cy < ROWS && (cy < 0 || !board[cy][cx]);
            }));
            const hud = () => api.hud('Score ' + score + ' · Lignes ' + lines + ' · Niveau ' + level + ' · GC ×' + gcCharges + ' · Record ' + api.best('tetris'));

            function reset() {
                board = newBoard(); bag = []; score = 0; lines = 0; level = 1; dropT = 0; flash = 0;
                gcCharges = 1; gcLines = 0; gcFlash = 0; floats = []; state = 'ready';
                next = take(); spawn(); hud(); draw(0);
            }
            function spawn() {
                cur = piece(next); next = take();
                if (!fits(cur.m, cur.x, cur.y)) over();
            }
            function over() {
                if (state === 'over') return;
                state = 'over';
                setBest('tetris', Math.max(api.best('tetris'), score));
                api.sfx('over');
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
                    const newLevel = 1 + Math.floor(lines / 10);
                    if (newLevel > level) { level = newLevel; addFloat(floats, BWID / 2, H / 2 - 40, 'Niveau ' + level, '#feda75'); api.sfx('score'); }
                    flash = 14;
                    api.sfx('line', cleared);
                    // Une charge de Garbage Collector toutes les 4 lignes
                    gcLines += cleared;
                    while (gcLines >= 4) {
                        gcLines -= 4;
                        if (gcCharges < 3) { gcCharges++; addFloat(floats, BWID / 2, H / 2, 'Garbage Collector +1', '#3ddc97'); }
                    }
                } else api.sfx('click');
                hud();
                spawn();
            }
            function gc() {
                if (state !== 'run') return;
                if (!gcCharges) { api.sfx('bad'); return; }
                gcCharges--;
                board = [new Array(COLS).fill(null), new Array(COLS).fill(null), ...board.slice(0, ROWS - 2)];
                while (!fits(cur.m, cur.x, cur.y) && cur.y > -3) cur.y--;
                score += 50; gcFlash = 26;
                addFloat(floats, BWID / 2, H - 70, 'Garbage Collector : -2 lignes', '#3ddc97');
                api.sfx('power');
                hud();
            }
            const move = dx => { if (fits(cur.m, cur.x + dx, cur.y)) { cur.x += dx; api.sfx('move'); } };
            function rotate() {
                const m = rot(cur.m);
                for (const k of [0, -1, 1, -2, 2]) if (fits(m, cur.x + k, cur.y)) { cur.m = m; cur.x += k; api.sfx('rotate'); return; }
            }
            function soft() {
                if (fits(cur.m, cur.x, cur.y + 1)) { cur.y++; score += 1; hud(); } else lock();
                dropT = 0;
            }
            function hard() {
                let d = 0;
                while (fits(cur.m, cur.x, cur.y + 1)) { cur.y++; d++; }
                score += d * 2;
                api.sfx('drop');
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
            function draw(f) {
                if (flash > 0) flash -= f;
                if (gcFlash > 0) gcFlash -= f;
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
                if (gcFlash > 0) {
                    const gr = g.createLinearGradient(0, H - 4 * C, 0, H);
                    gr.addColorStop(0, 'rgba(61,220,151,0)'); gr.addColorStop(1, `rgba(61,220,151,${0.45 * gcFlash / 26})`);
                    g.fillStyle = gr; g.fillRect(0, H - 4 * C, BWID, 4 * C);
                }
                floats = drawFloats(g, floats, f, BWID);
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
                const stat = (label, val, y, color = '#fff') => {
                    g.fillStyle = 'rgba(255,255,255,0.5)'; g.font = '600 12px "JetBrains Mono", monospace';
                    g.fillText(label, sx, y);
                    g.fillStyle = color; g.font = '700 22px Poppins, sans-serif';
                    g.fillText(String(val), sx, y + 18);
                };
                stat('SCORE', score, 150);
                stat('LIGNES', lines, 215);
                stat('NIVEAU', level, 280);
                stat('RECORD', Math.max(api.best('tetris'), 0), 345);
                stat('GARBAGE C.', '×' + gcCharges, 420, gcCharges ? '#3ddc97' : 'rgba(255,255,255,0.35)');
                g.fillStyle = 'rgba(255,255,255,0.45)'; g.font = '600 11px "JetBrains Mono", monospace';
                g.fillText('touche C', sx, 470);
                g.fillText('ou touche ici', sx, 486);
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
                const map = { ArrowLeft: 1, q: 1, a: 1, ArrowRight: 1, d: 1, ArrowUp: 1, z: 1, w: 1, ArrowDown: 1, s: 1, ' ': 1, c: 1 };
                if (!map[k]) return;
                e.preventDefault();
                if (state === 'ready') { start(); return; }
                if (state !== 'run') return;
                if (k === 'ArrowLeft' || k === 'q' || k === 'a') move(-1);
                else if (k === 'ArrowRight' || k === 'd') move(1);
                else if (k === 'ArrowUp' || k === 'z' || k === 'w') rotate();
                else if (k === 'ArrowDown' || k === 's') soft();
                else if (k === ' ') hard();
                else if (k === 'c') gc();
            };
            document.addEventListener('keydown', kd);
            // Mobile : toucher = tourner, glisser = déplacer, glisser vers le bas = poser, toucher le panneau = GC
            let sx0 = 0, sy0 = 0;
            cv.addEventListener('pointerdown', e => { sx0 = e.clientX; sy0 = e.clientY; });
            cv.addEventListener('pointerup', e => {
                if (state === 'ready') { start(); return; }
                if (state !== 'run') return;
                const dx = e.clientX - sx0, dy = e.clientY - sy0;
                const cellPx = cv.getBoundingClientRect().width / W * C;
                if (Math.hypot(dx, dy) < 14) {
                    if (toLocal(cv, e, W, H).x > BWID) gc(); else rotate();
                    return;
                }
                if (Math.abs(dx) > Math.abs(dy)) {
                    const n = Math.max(1, Math.round(Math.abs(dx) / cellPx));
                    for (let i = 0; i < n; i++) move(Math.sign(dx));
                } else if (dy > 0) {
                    if (dy > cellPx * 3) hard(); else soft();
                }
            });

            reset();
            overlay(root, 'Stack Overflow', '← → déplacer · ↑ tourner · ↓ descendre · Espace poser. Pouvoir : Garbage Collector (touche C) efface les 2 lignes du bas, +1 charge toutes les 4 lignes.', 'Démarrer', start);
            loop.start();
            return { destroy() { loop.stop(); document.removeEventListener('keydown', kd); } };
        }
    };

    /* ==========================================================
       8. ANTIVIRUS : un Space Invaders contre des virus
          Bonus (à rattraper) : tir triple, tir rapide, bouclier, +1 vie
       ========================================================== */
    GAMES.antivirus = {
        name: 'Antivirus',
        desc: 'Space Invaders version sécurité : élimine les vagues de virus.',
        powers: 'Tir triple · Tir rapide · Bouclier · +1 vie',
        icon: 'fa-virus',
        start(root, api) {
            const W = 560, H = 620, PY = H - 54;
            const cv = makeCanvas(root, W, H);
            const g = cv.getContext('2d');
            const POW = {
                triple: { label: 'x3', color: '#feda75', txt: 'Tir triple !' },
                rapid: { label: '>>', color: '#fa7e1e', txt: 'Tir rapide !' },
                shield: { label: 'SH', color: '#4f9dff', txt: 'Bouclier activé' },
                life: { label: '+1', color: '#ff4d8a', txt: '+1 vie' }
            };
            let px, shots, enemies, eshots, lives, score, wave, dir, cd, inv, parts, drops, floats, stars;
            let tripleUntil = 0, rapidUntil = 0, shield = false, hudT = 0, mouseX = null, state = 'ready';
            const keys = {};

            function hud() {
                let t = 'Score ' + score + ' · Vies ' + '♥'.repeat(Math.max(0, lives)) + ' · Vague ' + wave + ' · Record ' + api.best('av');
                if (tripleUntil > now()) t += ' · x3 ' + secsLeft(tripleUntil) + ' s';
                if (rapidUntil > now()) t += ' · >> ' + secsLeft(rapidUntil) + ' s';
                if (shield) t += ' · bouclier';
                api.hud(t);
            }
            function spawnWave() {
                enemies = [];
                const cols = 8, rows = Math.min(5, 3 + Math.floor(wave / 2));
                for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
                    enemies.push({ x: 70 + c * 56, y: 70 + r * 46, alive: true, col: COLORS[r % COLORS.length], ph: Math.random() * 6 });
                }
                dir = 1;
            }
            function reset() {
                px = W / 2; shots = []; eshots = []; lives = 3; score = 0; wave = 1; cd = 0; inv = 0; parts = []; drops = []; floats = [];
                tripleUntil = rapidUntil = 0; shield = false; state = 'ready';
                stars = Array.from({ length: 70 }, () => ({ x: Math.random() * W, y: Math.random() * H, s: 0.3 + Math.random() * 1.2 }));
                spawnWave(); hud(); draw(0);
            }
            function over(msg) {
                if (state === 'over') return;
                state = 'over';
                setBest('av', Math.max(api.best('av'), score));
                api.sfx('over');
                hud();
                overlay(root, msg, 'Score : ' + score + ' · vague ' + wave, 'Rejouer', () => { reset(); start(); });
            }
            function applyPow(type) {
                if (type === 'triple') tripleUntil = now() + 8000;
                if (type === 'rapid') rapidUntil = now() + 8000;
                if (type === 'shield') shield = true;
                if (type === 'life') lives = Math.min(5, lives + 1);
                addFloat(floats, px, PY - 40, POW[type].txt, POW[type].color);
                sparks(parts, px, PY, POW[type].color, 18);
                api.sfx('power');
                hud();
            }
            function step(f) {
                if (keys.ArrowLeft) px -= 7 * f;
                if (keys.ArrowRight) px += 7 * f;
                if (mouseX !== null) px += clamp(mouseX - px, -12 * f, 12 * f);
                px = clamp(px, 24, W - 24);
                // Tir automatique
                cd -= f;
                if (cd <= 0) {
                    if (tripleUntil > now()) [-2.2, 0, 2.2].forEach(vx => shots.push({ x: px, y: PY - 18, vx }));
                    else shots.push({ x: px, y: PY - 18, vx: 0 });
                    cd = rapidUntil > now() ? 7 : 15;
                    api.sfx('shoot');
                }
                for (const s of shots) { s.y -= 10 * f; s.x += s.vx * f; }
                shots = shots.filter(s => s.y > -10 && s.x > -10 && s.x < W + 10 && !s.hit);
                const alive = enemies.filter(e => e.alive);
                const speed = (0.6 + wave * 0.18) * (1 + (1 - alive.length / enemies.length) * 1.4);
                let minX = W, maxX = 0;
                for (const e of alive) { e.x += speed * dir * f; minX = Math.min(minX, e.x); maxX = Math.max(maxX, e.x); }
                if (maxX > W - 26 || minX < 26) {
                    dir = -dir;
                    for (const e of alive) { e.y += 16; e.x += speed * dir * f; }
                }
                if (alive.length && Math.random() < (0.012 + wave * 0.004) * f) {
                    const e = pick(alive);
                    eshots.push({ x: e.x, y: e.y + 14, v: 3.2 + wave * 0.25 });
                }
                for (const s of eshots) s.y += s.v * f;
                eshots = eshots.filter(s => s.y < H + 10 && !s.hit);
                for (const s of shots) for (const e of alive) {
                    if (!e.alive || s.hit) continue;
                    if (Math.hypot(s.x - e.x, s.y - e.y) < 18) {
                        e.alive = false; s.hit = true; score += 10 * wave;
                        sparks(parts, e.x, e.y, e.col, 16);
                        api.sfx('pop', rnd(8));
                        if (Math.random() < 0.09) drops.push({ x: e.x, y: e.y, type: pick(Object.keys(POW)) });
                        hud();
                    }
                }
                for (const d of drops) {
                    d.y += 2.2 * f;
                    if (Math.abs(d.x - px) < 28 && Math.abs(d.y - PY) < 22) { d.got = true; applyPow(d.type); }
                }
                drops = drops.filter(d => !d.got && d.y < H + 20);
                if (inv > 0) inv -= f;
                for (const s of eshots) {
                    if (inv <= 0 && Math.abs(s.x - px) < 20 && s.y > PY - 16 && s.y < PY + 16) {
                        s.hit = true;
                        if (shield) {
                            shield = false; inv = 40; api.sfx('shield');
                            addFloat(floats, px, PY - 40, 'Bouclier détruit', '#8fc1ff');
                        } else {
                            lives--; inv = 70; sparks(parts, px, PY, '#ff4d6d', 22); api.sfx('hurt');
                            if (lives <= 0) { hud(); over('Système infecté'); return; }
                        }
                        hud();
                    }
                }
                if (alive.some(e => e.alive && e.y > PY - 40)) { over('Les virus ont tout envahi'); return; }
                if (!enemies.some(e => e.alive)) {
                    wave++; score += 100; eshots = [];
                    api.sfx('win');
                    addFloat(floats, W / 2, H / 2, 'Vague ' + wave, '#feda75');
                    spawnWave(); hud();
                }
                hudT += f;
                if (hudT > 30) { hudT = 0; hud(); }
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
                const t = now() / 600;
                for (const e of enemies) if (e.alive) virus(e, t + e.ph);
                g.fillStyle = rapidUntil > now() ? '#ffcf8a' : '#9fe8ff';
                for (const s of shots) g.fillRect(s.x - 1.5, s.y - 8, 3, 12);
                g.fillStyle = '#ff4d6d';
                for (const s of eshots) { g.beginPath(); g.arc(s.x, s.y, 4, 0, Math.PI * 2); g.fill(); }
                for (const d of drops) pill(g, d.x, d.y, POW[d.type].label, POW[d.type].color);
                parts = drawSparks(g, parts, f);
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
                if (shield) {
                    g.strokeStyle = `rgba(79,157,255,${0.55 + Math.sin(now() / 120) * 0.25})`; g.lineWidth = 3;
                    g.shadowColor = '#4f9dff'; g.shadowBlur = 14;
                    g.beginPath(); g.arc(px, PY, 30, 0, Math.PI * 2); g.stroke();
                    g.shadowBlur = 0;
                }
                floats = drawFloats(g, floats, f, W);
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
            overlay(root, 'Antivirus', 'Souris, doigt ou flèches pour bouger, le tir est automatique. Rattrape les bonus : tir triple, tir rapide, bouclier, +1 vie.', 'Démarrer', start);
            loop.start();
            return { destroy() { loop.stop(); document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku); } };
        }
    };

    /* ==========================================================
       9. TERMINAL RUSH : tape les commandes le plus vite possible
          Bonus : une commande sur cinq est dorée et rapporte +5 s
       ========================================================== */
    GAMES.rush = {
        name: 'Terminal Rush',
        desc: 'Tape un maximum de vraies commandes système en 60 secondes.',
        powers: 'Commandes dorées +5 s',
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
            let state = 'ready', target = '', golden = false, done = 0, chars = 0, typed = 0, errors = 0, t0 = 0, deadline = 0, timerId = 0, prevLen = 0, lastTick = 0;

            const card = document.createElement('div');
            card.className = 'rush';
            const bar = document.createElement('div');
            bar.className = 'qbar';
            bar.appendChild(document.createElement('i'));
            const lineEl = document.createElement('div');
            lineEl.className = 'rline';
            const prompt = document.createElement('span');
            prompt.className = 'rprompt';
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
            function next() {
                let n;
                do { n = pick(LIST); } while (n === target);
                target = n;
                golden = done % 5 === 4;
                lineEl.classList.toggle('gold', golden);
                prompt.textContent = golden ? '★ BONUS +5 s  $ ' : 'maxime@srv:~$ ';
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
                return { wpm: Math.round(chars / 5 / mins), acc: typed ? Math.round((1 - errors / typed) * 100) : 100 };
            }
            input.addEventListener('input', () => {
                if (state !== 'run') return;
                const v = input.value;
                if (v.length > prevLen) {
                    typed++;
                    const i = v.length - 1;
                    if (v[i] !== target[i]) { errors++; api.sfx('hit', -20); } else api.sfx('key');
                }
                prevLen = v.length;
                if (v === target) {
                    done++; chars += target.length;
                    if (golden) { deadline += 5000; api.sfx('power'); toast(root, 'Commande dorée : +5 s ⏱'); }
                    else api.sfx('coin');
                    card.classList.remove('hit'); void card.offsetWidth; card.classList.add('hit');
                    next();
                } else paint();
            });
            function start() {
                clearOverlay(root);
                state = 'run'; done = 0; chars = 0; typed = 0; errors = 0; t0 = Date.now(); deadline = t0 + TIME * 1000; lastTick = 0;
                input.disabled = false;
                next();
                input.focus();
                clearInterval(timerId);
                timerId = setInterval(() => {
                    const left = (deadline - Date.now()) / 1000;
                    bar.firstElementChild.style.width = clamp(left / TIME * 100, 0, 100) + '%';
                    const { wpm, acc } = statText();
                    stats.textContent = done + ' commande(s) · ' + wpm + ' mots/min · précision ' + acc + ' %';
                    hud(Math.max(0, left));
                    const sec = Math.ceil(left);
                    if (left > 0 && left < 6 && sec !== lastTick) { lastTick = sec; api.sfx('tick'); }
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
                api.sfx(done > prev ? 'win' : 'over');
                hud(0);
                overlay(root, 'Temps écoulé ⌛', done + ' commande(s) · ' + wpm + ' mots/min · précision ' + acc + ' %' + (done > prev ? ' · nouveau record !' : ''), 'Rejouer', start);
            }

            target = 'ping 8.8.8.8';
            prompt.textContent = 'maxime@srv:~$ ';
            paint();
            stats.textContent = 'Prêt quand tu l’es.';
            hud(TIME);
            overlay(root, 'Terminal Rush', 'Recopie chaque commande exactement (espaces et symboles compris). 60 secondes, et chaque commande dorée ★ rapporte 5 secondes de plus.', 'Démarrer', start);
            return { destroy() { clearInterval(timerId); } };
        }
    };

    /* ==========================================================
       10. 2048 OCTETS : fusionne les blocs mémoire jusqu'à 2 Ko
           Pouvoirs : Annuler (×2), Corbeille (×2)
       ========================================================== */
    GAMES.g2048 = {
        name: '2048 Octets',
        desc: 'Fusionne les blocs mémoire jusqu’à atteindre 2 Ko (2048 octets).',
        powers: 'Annuler · Corbeille',
        icon: 'fa-memory',
        start(root, api) {
            const N = 4;
            const TILE_COL = ['#2c3150', '#4f5bd5', '#6a4fd0', '#962fbf', '#b02f9e', '#d62976', '#e5505a', '#fa7e1e', '#fb9f3d', '#fcbf55', '#feda75'];
            let grid, score, won, state, fresh, merged, history = null, undos = 2, trashes = 2, trashMode = false;
            const label = v => (v >= 1024 ? v / 1024 + ' Ko' : v + ' o');

            const info = document.createElement('div');
            info.className = 'minfo';
            const sc = document.createElement('span');
            const bs = document.createElement('span');
            info.append(sc, bs);
            const boardEl = document.createElement('div');
            boardEl.className = 'b2048';
            const tiles = [];
            for (let i = 0; i < N * N; i++) {
                const t = document.createElement('div');
                t.className = 't48';
                t.addEventListener('click', () => trashTile(i));
                boardEl.appendChild(t);
                tiles.push(t);
            }
            const tools = document.createElement('div');
            tools.className = 'mtools';
            const undoBtn = document.createElement('button');
            undoBtn.type = 'button'; undoBtn.className = 'ptool';
            const trashBtn = document.createElement('button');
            trashBtn.type = 'button'; trashBtn.className = 'ptool';
            tools.append(undoBtn, trashBtn);
            root.append(info, boardEl, tools);

            const hud = () => {
                sc.textContent = 'Score ' + score;
                bs.textContent = 'Record ' + api.best('2048');
                api.hud('Score ' + score + ' · Record ' + api.best('2048') + ' · objectif 2 Ko');
            };
            function paintTools() {
                undoBtn.innerHTML = '<i class="fas fa-rotate-left"></i> Annuler <b>' + undos + '</b>';
                undoBtn.disabled = !undos || !history || state !== 'run';
                trashBtn.innerHTML = '<i class="fas fa-trash-can"></i> ' + (trashMode ? 'Choisis un bloc…' : 'Corbeille') + ' <b>' + trashes + '</b>';
                trashBtn.disabled = !trashes || state !== 'run';
                trashBtn.classList.toggle('active', trashMode);
                boardEl.classList.toggle('trash', trashMode);
            }
            function addRandom() {
                const empty = [];
                grid.forEach((v, i) => { if (!v) empty.push(i); });
                if (!empty.length) return;
                const i = pick(empty);
                grid[i] = Math.random() < 0.9 ? 2 : 4;
                fresh.add(i);
            }
            function newGame() {
                grid = new Array(N * N).fill(0); score = 0; won = false; state = 'run';
                fresh = new Set(); merged = new Set(); history = null; undos = 2; trashes = 2; trashMode = false;
                addRandom(); addRandom();
                render(); hud(); paintTools();
            }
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
                if (state !== 'run' || trashMode) return;
                const snapshot = { grid: grid.slice(), score };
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
                history = snapshot;
                const biggest = Math.max(0, ...[...merged].map(i => grid[i]));
                if (biggest) { api.sfx('merge', Math.log2(biggest)); if (biggest >= 512) api.sfx('score'); }
                else api.sfx('move');
                addRandom();
                render(); hud(); paintTools();
                if (score > api.best('2048')) { setBest('2048', score); hud(); }
                if (!won && grid.some(v => v >= 2048)) {
                    won = true; state = 'pause';
                    api.sfx('win');
                    overlay(root, '2 Ko atteints ! 🎉', 'Tu as fusionné 2048 octets. Continue pour battre ton record.', 'Continuer', () => { state = 'run'; paintTools(); });
                    return;
                }
                if (!canMove()) {
                    state = 'over';
                    api.sfx('over');
                    paintTools();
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
            function undo() {
                if (!history || !undos || state !== 'run') return;
                grid = history.grid; score = history.score; history = null; undos--;
                fresh = new Set(); merged = new Set();
                render(); hud(); paintTools();
                toast(root, 'Coup annulé ↩');
                api.sfx('power');
            }
            function trashTile(i) {
                if (!trashMode || !grid[i]) return;
                grid[i] = 0; trashes--; trashMode = false; history = null;
                if (grid.every(v => !v)) addRandom();
                fresh = new Set(); merged = new Set();
                render(); hud(); paintTools();
                toast(root, 'Bloc envoyé à la corbeille 🗑');
                api.sfx('pop');
            }
            undoBtn.addEventListener('click', undo);
            trashBtn.addEventListener('click', () => {
                if (!trashes || state !== 'run') return;
                trashMode = !trashMode;
                api.sfx('click');
                paintTools();
            });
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
            paintTools();
            overlay(root, '2048 Octets', 'Flèches, ZQSD ou glisse : deux blocs identiques fusionnent. Objectif : 2 Ko. Pouvoirs : Annuler (×2) et Corbeille (×2) pour supprimer un bloc.', 'Démarrer', () => { state = 'run'; paintTools(); });
            return { destroy() { document.removeEventListener('keydown', kd); } };
        }
    };

    /* ==========================================================
       Menu, son et ouverture des jeux (en quasi plein écran)
       ========================================================== */
    let current = null;
    const hudAPI = {
        hud: t => { hudInfo.textContent = t; },
        best: k => best(k),
        setBest: (k, v) => setBest(k, v),
        sfx: (n, p) => SND.play(n, p)
    };

    // Boutons musique / bruitages (réglages mémorisés)
    const musicBtn = $('#snd-music');
    const sfxBtn = $('#snd-sfx');
    function paintSound() {
        if (musicBtn) {
            musicBtn.classList.toggle('off', !SND.musicOn());
            musicBtn.setAttribute('aria-label', SND.musicOn() ? 'Couper la musique' : 'Activer la musique');
            musicBtn.title = musicBtn.getAttribute('aria-label');
        }
        if (sfxBtn) {
            sfxBtn.classList.toggle('off', !SND.sfxOn());
            sfxBtn.innerHTML = '<i class="fas ' + (SND.sfxOn() ? 'fa-volume-high' : 'fa-volume-xmark') + '"></i>';
            sfxBtn.setAttribute('aria-label', SND.sfxOn() ? 'Couper les bruitages' : 'Activer les bruitages');
            sfxBtn.title = sfxBtn.getAttribute('aria-label');
        }
    }
    if (musicBtn) musicBtn.addEventListener('click', () => { SND.setMusic(!SND.musicOn()); paintSound(); });
    if (sfxBtn) sfxBtn.addEventListener('click', () => { SND.setSfx(!SND.sfxOn()); paintSound(); if (SND.sfxOn()) SND.play('blip'); });
    paintSound();

    function open(id) {
        const game = GAMES[id];
        if (!game) return;
        if (current && current.destroy) current.destroy();
        currentTrack = id;
        stage.hidden = false;
        document.body.classList.add('playing');
        gameslot.textContent = '';
        const wrap = document.createElement('div');
        wrap.className = 'gwrap';
        gameslot.appendChild(wrap);
        hudTitle.textContent = game.name;
        hudInfo.textContent = '';
        SND.play('click');
        current = game.start(wrap, hudAPI);
    }
    function close() {
        if (current && current.destroy) current.destroy();
        current = null;
        currentTrack = null;
        SND.stopMusic();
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
        card.innerHTML = '<span class="gicon"><i class="fas ' + g.icon + '"></i></span><h3></h3><p></p><span class="gpow"><i class="fas fa-bolt"></i> <span></span></span><span class="gplay">Jouer <i class="fas fa-play"></i></span>';
        card.querySelector('h3').textContent = g.name;
        card.querySelector('p').textContent = g.desc;
        card.querySelector('.gpow span').textContent = g.powers;
        card.addEventListener('click', () => open(id));
        grid.appendChild(card);
    });

    backBtn.addEventListener('click', close);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !stage.hidden) close(); });
    if (menu) menu.hidden = false;
})();
