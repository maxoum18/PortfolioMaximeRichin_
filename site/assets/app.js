/* ==========================================================================
   Portfolio Maxime Richin : script commun
   - fond animé (réagit à la souris, clic = onde)
   - changement de thème animé
   - menu, barre de progression, apparitions au défilement
   - terminal (CMD) avec commandes
   - redirection animée vers la page cachée
   - liens de contact (Maps, Gmail, téléphone) selon l'appareil
   ========================================================================== */
(() => {
    'use strict';

    const $ = (s, r = document) => r.querySelector(s);
    const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const store = {
        get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
        set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* navigation privée : on ignore */ } }
    };
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    /* ---------- Thème ---------- */
    const root = document.documentElement;
    const themeBtn = $('#theme-btn');
    const currentTheme = () => (root.getAttribute('data-theme') === 'light' ? 'light' : 'dark');

    function paintThemeBtn() {
        const light = currentTheme() === 'light';
        const icon = $('#theme-icon');
        if (icon) icon.className = light ? 'fas fa-sun' : 'fas fa-moon';
        if (themeBtn) {
            const label = light ? 'Passer au thème sombre' : 'Passer au thème clair';
            themeBtn.setAttribute('aria-label', label);
            themeBtn.title = label;
        }
    }
    function setTheme(t) {
        if (t === 'light') root.setAttribute('data-theme', 'light');
        else root.removeAttribute('data-theme');
        paintThemeBtn();
        store.set('theme', t);
    }
    function switchTheme(x, y) {
        const next = currentTheme() === 'light' ? 'dark' : 'light';
        const cx = x ?? window.innerWidth / 2;
        const cy = y ?? window.innerHeight / 2;
        if (reduce) { setTheme(next); return; }

        if (document.startViewTransition) {
            // Une vague de couleur part du bouton et recouvre la page
            const r = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy));
            const vt = document.startViewTransition(() => setTheme(next));
            vt.ready.then(() => {
                root.animate(
                    { clipPath: [`circle(0px at ${cx}px ${cy}px)`, `circle(${r}px at ${cx}px ${cy}px)`] },
                    { duration: 650, easing: 'cubic-bezier(.2,.8,.2,1)', pseudoElement: '::view-transition-new(root)' }
                );
            }).catch(() => {});
        } else {
            // Repli pour les navigateurs sans transition de vue
            const dot = document.createElement('div');
            dot.className = 'ripple';
            dot.style.left = cx + 'px';
            dot.style.top = cy + 'px';
            dot.style.background = next === 'light' ? '#f5f4fa' : '#07070b';
            document.body.appendChild(dot);
            const r = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy));
            const anim = dot.animate(
                [{ transform: 'translate(-50%,-50%) scale(0)' }, { transform: `translate(-50%,-50%) scale(${r / 10})` }],
                { duration: 600, easing: 'ease-in', fill: 'forwards' }
            );
            anim.onfinish = () => { setTheme(next); dot.remove(); };
        }
    }
    setTheme(store.get('theme') === 'light' ? 'light' : 'dark');
    if (themeBtn) {
        themeBtn.addEventListener('click', e => {
            const b = themeBtn.getBoundingClientRect();
            switchTheme(e.clientX || b.left + b.width / 2, e.clientY || b.top + b.height / 2);
        });
    }

    /* ---------- Fond animé ---------- */
    const bg = $('#bg');
    const PALETTE = {
        dark: ['#feda75', '#fa7e1e', '#d62976', '#962fbf', '#4f5bd5', '#007bff'],
        light: ['#fa7e1e', '#d62976', '#962fbf', '#4f5bd5', '#007bff', '#e0a000']
    };
    const hex = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));

    if (bg) {
        const ctx = bg.getContext('2d');
        let W = 0, H = 0, DPR = 1;
        let parts = [], blobs = [], bursts = [];
        const mouse = { x: -9999, y: -9999, on: false };
        let last = performance.now();

        function makeBlobs() {
            const cols = ['#feda75', '#fa7e1e', '#d62976', '#962fbf', '#4f5bd5'].map(hex);
            blobs = cols.map((c, i) => ({
                x: Math.random() * W, y: Math.random() * H,
                vx: (Math.random() - 0.5) * 22, vy: (Math.random() - 0.5) * 22,
                r: Math.max(W, H) * (0.36 + Math.random() * 0.22),
                c, k: i
            }));
        }
        function makeParticles() {
            const n = Math.min(W < 700 ? 45 : 110, Math.floor((W * H) / 13000));
            parts = Array.from({ length: n }, () => ({
                x: Math.random() * W, y: Math.random() * H,
                vx: (Math.random() - 0.5) * 0.35, vy: (Math.random() - 0.5) * 0.35,
                ci: Math.floor(Math.random() * 6)
            }));
        }
        function resize() {
            DPR = Math.min(window.devicePixelRatio || 1, 1.5);
            W = window.innerWidth; H = window.innerHeight;
            bg.width = Math.round(W * DPR); bg.height = Math.round(H * DPR);
            ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
            makeBlobs(); makeParticles();
            if (reduce) draw(0);
        }

        function step(dt) {
            const f = dt / 16.67;
            for (const b of blobs) {
                b.x += b.vx * 0.02 * f * 10; b.y += b.vy * 0.02 * f * 10;
                if (b.x < -b.r * 0.3 || b.x > W + b.r * 0.3) b.vx *= -1;
                if (b.y < -b.r * 0.3 || b.y > H + b.r * 0.3) b.vy *= -1;
            }
            for (const p of parts) {
                if (mouse.on) {
                    const dx = p.x - mouse.x, dy = p.y - mouse.y;
                    const d = Math.hypot(dx, dy);
                    if (d < 160 && d > 0.1) {
                        const force = (160 - d) / 160 * 0.12;
                        p.vx += dx / d * force; p.vy += dy / d * force;
                    }
                }
                p.vx *= 0.985; p.vy *= 0.985;
                const sp = Math.hypot(p.vx, p.vy);
                if (sp > 1.8) { p.vx = p.vx / sp * 1.8; p.vy = p.vy / sp * 1.8; }
                p.x += p.vx * f; p.y += p.vy * f;
                if (p.x < -10) p.x = W + 10; if (p.x > W + 10) p.x = -10;
                if (p.y < -10) p.y = H + 10; if (p.y > H + 10) p.y = -10;
            }
            for (const u of bursts) u.t += dt;
            bursts = bursts.filter(u => u.t < 1000);
        }

        function draw(dt) {
            const light = currentTheme() === 'light';
            ctx.clearRect(0, 0, W, H);
            ctx.globalCompositeOperation = light ? 'multiply' : 'lighter';

            // Nappes de couleur qui dérivent lentement
            for (const b of blobs) {
                const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
                const a = light ? 0.22 : 0.2;
                g.addColorStop(0, `rgba(${b.c[0]},${b.c[1]},${b.c[2]},${a})`);
                g.addColorStop(1, `rgba(${b.c[0]},${b.c[1]},${b.c[2]},0)`);
                ctx.fillStyle = g;
                ctx.fillRect(0, 0, W, H);
            }
            ctx.globalCompositeOperation = 'source-over';

            // Halo qui suit la souris
            if (mouse.on) {
                const g = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, 230);
                g.addColorStop(0, light ? 'rgba(0,123,255,0.14)' : 'rgba(0,123,255,0.16)');
                g.addColorStop(1, 'rgba(0,123,255,0)');
                ctx.fillStyle = g;
                ctx.fillRect(mouse.x - 230, mouse.y - 230, 460, 460);
            }

            // Constellation : points reliés entre eux
            const pal = PALETTE[light ? 'light' : 'dark'].map(hex);
            const LINK = 125;
            for (let i = 0; i < parts.length; i++) {
                const p = parts[i];
                for (let j = i + 1; j < parts.length; j++) {
                    const q = parts[j];
                    const dx = p.x - q.x, dy = p.y - q.y;
                    if (Math.abs(dx) > LINK || Math.abs(dy) > LINK) continue;
                    const d = Math.hypot(dx, dy);
                    if (d < LINK) {
                        const c = pal[p.ci];
                        ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},${(1 - d / LINK) * (light ? 0.35 : 0.28)})`;
                        ctx.lineWidth = 1;
                        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
                    }
                }
                if (mouse.on) {
                    const d = Math.hypot(p.x - mouse.x, p.y - mouse.y);
                    if (d < 180) {
                        ctx.strokeStyle = `rgba(0,123,255,${(1 - d / 180) * 0.55})`;
                        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke();
                    }
                }
            }
            for (const p of parts) {
                const c = pal[p.ci];
                ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${light ? 0.75 : 0.9})`;
                ctx.beginPath(); ctx.arc(p.x, p.y, 1.7, 0, Math.PI * 2); ctx.fill();
            }

            // Ondes laissées par les clics
            for (const u of bursts) {
                const k = u.t / 1000;
                const rad = 20 + k * 260;
                const g = ctx.createRadialGradient(u.x, u.y, rad * 0.7, u.x, u.y, rad);
                g.addColorStop(0, 'rgba(0,0,0,0)');
                g.addColorStop(0.7, `rgba(214,41,118,${0.35 * (1 - k)})`);
                g.addColorStop(1, 'rgba(79,91,213,0)');
                ctx.fillStyle = g;
                ctx.beginPath(); ctx.arc(u.x, u.y, rad, 0, Math.PI * 2); ctx.fill();
            }
        }

        function frame(now) {
            const dt = Math.min(64, now - last);
            last = now;
            step(dt);
            draw(dt);
            requestAnimationFrame(frame);
        }

        window.addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = true; }, { passive: true });
        window.addEventListener('pointerleave', () => { mouse.on = false; });
        window.addEventListener('pointerdown', e => {
            bursts.push({ x: e.clientX, y: e.clientY, t: 0 });
            for (const p of parts) {
                const dx = p.x - e.clientX, dy = p.y - e.clientY;
                const d = Math.hypot(dx, dy);
                if (d < 220 && d > 0.1) { p.vx += dx / d * 1.6; p.vy += dy / d * 1.6; }
            }
        });
        window.addEventListener('resize', resize);
        resize();
        if (!reduce) requestAnimationFrame(frame);
    }

    /* ---------- Barre de progression, menu, sections actives ---------- */
    const progress = $('#progress');
    const nav = $('#nav');
    const navLinks = $('#nav-links');
    const menuBtn = $('#menu-btn');
    const spyLinks = $$('.nav-links a[href^="#"]');
    const spyTargets = spyLinks.map(a => $(a.getAttribute('href'))).filter(Boolean);

    function onScroll() {
        const max = document.documentElement.scrollHeight - innerHeight;
        if (progress) progress.style.width = (max > 0 ? (scrollY / max) * 100 : 0) + '%';
        if (nav) nav.style.boxShadow = scrollY > 10 ? '0 10px 30px -18px rgba(0,0,0,0.6)' : 'none';
        const line = scrollY + (nav ? nav.offsetHeight : 0) + innerHeight * 0.3;
        let current = -1;
        spyTargets.forEach((t, i) => { if (t.offsetTop <= line) current = i; });
        if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) current = spyTargets.length - 1;
        spyLinks.forEach((a, i) => a.classList.toggle('active', i === current));
    }
    let ticking = false;
    window.addEventListener('scroll', () => {
        if (!ticking) { ticking = true; requestAnimationFrame(() => { onScroll(); ticking = false; }); }
    }, { passive: true });
    window.addEventListener('resize', onScroll);
    onScroll();

    if (menuBtn && navLinks) {
        const setMenu = open => {
            navLinks.classList.toggle('open', open);
            menuBtn.setAttribute('aria-expanded', String(open));
            menuBtn.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
            menuBtn.querySelector('i').className = open ? 'fas fa-xmark' : 'fas fa-bars';
        };
        menuBtn.addEventListener('click', () => setMenu(!navLinks.classList.contains('open')));
        navLinks.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setMenu(false)));
        document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
    }

    /* Apparition des blocs au défilement */
    if ('IntersectionObserver' in window) {
        const io = new IntersectionObserver(entries => {
            for (const en of entries) if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
        }, { threshold: 0.12 });
        $$('.reveal').forEach(el => io.observe(el));
    } else {
        $$('.reveal').forEach(el => el.classList.add('in'));
    }

    /* ---------- Redirection animée (page cachée, retour) ---------- */
    const boot = $('#boot');
    function goTo(url) {
        if (!boot || reduce) { location.href = url; return; }
        const out = $('#boot-out');
        const bar = $('#boot-bar');
        const lines = [
            '> connexion au dossier .arcade ...',
            '> vérification des droits ............ OK',
            '> chargement des modules (5/5) ....... OK',
            '> initialisation du moteur graphique ... OK',
            '> ACCÈS AUTORISÉ'
        ];
        let i = 0, done = false;
        boot.classList.add('on');
        const finish = () => { if (done) return; done = true; location.href = url; };
        boot.onclick = finish;
        const onKey = e => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') finish(); };
        document.addEventListener('keydown', onKey);
        out.textContent = '';
        const step = () => {
            if (i < lines.length) {
                out.textContent += lines[i] + '\n';
                i++;
                if (bar) bar.firstElementChild.style.width = (i / lines.length * 100) + '%';
                if (i === lines.length) boot.classList.add('glitch');
                setTimeout(step, 300 + Math.random() * 280);
            } else {
                setTimeout(finish, 500);
            }
        };
        step();
    }
    window.goTo = goTo;

    /* Code Konami : ↑ ↑ ↓ ↓ ← → ← → B A */
    const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
    let kIdx = 0;
    document.addEventListener('keydown', e => {
        const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
        if (k === KONAMI[kIdx]) {
            kIdx++;
            if (kIdx === KONAMI.length) { kIdx = 0; if (!$('#arcade-page')) goTo('arcade.html'); }
        } else {
            kIdx = k === KONAMI[0] ? 1 : 0;
        }
    });

    /* ---------- Terminal (CMD) ---------- */
    const term = $('#term');
    if (term) {
        const body = $('#term-body');
        const input = $('#term-input');
        const history = [];
        let hIdx = -1;
        const COMMANDS = ['help', 'whoami', 'parcours', 'formation', 'outils', 'veille', 'cv', 'contact', 'theme', 'ls', 'cat', 'cd', 'arcade', 'date', 'echo', 'ping', 'neofetch', 'matrix', 'history', 'clear', 'sudo', 'rm', 'exit'];

        const mail = () => ($('#mail-address') ? $('#mail-address').textContent.trim() : '');
        const phone = () => ($('#phone-text') ? $('#phone-text').textContent.trim() : '');

        function line(text, cls = '') {
            const d = document.createElement('div');
            d.className = 'term-line ' + cls;
            d.textContent = text;
            body.appendChild(d);
            body.scrollTop = body.scrollHeight;
            return d;
        }
        function linkLine(label, href) {
            const d = document.createElement('div');
            d.className = 'term-line';
            const a = document.createElement('a');
            a.href = href; a.textContent = label;
            if (/^https?:/.test(href)) { a.target = '_blank'; a.rel = 'noopener'; }
            d.appendChild(a);
            body.appendChild(d);
            body.scrollTop = body.scrollHeight;
        }
        function echoCmd(raw) {
            const d = document.createElement('div');
            d.className = 'term-line';
            d.innerHTML = `<span class="p1">maxime</span><span class="p2">@portfolio</span><span class="p3">:~$</span> ${esc(raw)}`;
            body.appendChild(d);
        }
        function openTerm() {
            term.classList.remove('closing');
            term.classList.add('open');
            setTimeout(() => input.focus(), 60);
        }
        function closeTerm() {
            term.classList.add('closing');
            setTimeout(() => { term.classList.remove('open', 'closing'); }, 240);
        }
        function veilleLines() {
            line('Mes veilles technologiques :', 'warn');
            line('  claude    Claude : une IA qui passe à l’exécution');
            line('  bmw       Électronique embarquée de la BMW S 1000 R');
            line('  jaguar    Cyberattaque de Jaguar Land Rover (2025)');
            line('Tape « veille <nom> » pour ouvrir une veille, par exemple : veille jaguar', 'muted');
        }
        const VEILLES = { claude: 'veille-claude.html', bmw: 'veille-bmw.html', jaguar: 'veille-jaguar.html' };
        const SECTIONS = { parcours: '#experience', formation: '#education', outils: '#tools', veille: '#veille', contact: '#contact', about: '#about', whoami: '#about' };

        const HELP = () => {
            line('Commandes disponibles :', 'warn');
            [
                ['help', 'affiche cette aide'],
                ['whoami', 'qui je suis'],
                ['parcours', 'mes expériences (stages, jobs d’été)'],
                ['formation', 'mon parcours scolaire'],
                ['outils', 'mes outils et logiciels'],
                ['veille', 'mes trois veilles technologiques'],
                ['cv', 'ouvre mon CV en PDF'],
                ['contact', 'mes coordonnées'],
                ['theme [clair|sombre]', 'change le thème du site'],
                ['ls [-a]', 'liste les fichiers du site'],
                ['cat <fichier>', 'affiche un fichier (ex. cat about.txt)'],
                ['cd <dossier>', 'ouvre un dossier'],
                ['date, echo, ping, history, clear', ''],
                ['neofetch, matrix', 'deux petites surprises'],
                ['exit', 'ferme le terminal']
            ].forEach(([c, d]) => line(`  ${c.padEnd(26)}${d}`));
        };

        const CMDS = {
            help: HELP,
            aide: HELP,
            whoami: () => {
                line('Maxime Richin — étudiant en BTS SIO option SISR', 'ok');
                line('Lycée Saint Michel · Annecy. Passionné par les réseaux, les systèmes et le code.');
            },
            parcours: () => {
                line('Parcours professionnel :', 'warn');
                line('  2025  Job d’été · Cometel SA (Genève) · 4 semaines');
                line('  2025  Stagiaire · Cometel SA (Genève) · 3 semaines (BAC PRO)');
                line('  2024  Stagiaire · ENILV (La Roche-sur-Foron) · 3 semaines');
                line('  2024  Job d’été · Cometel SA (Genève) · 4 semaines');
                line('  2023  Stagiaire · Cometel SA (Genève) · 6 semaines');
            },
            formation: () => {
                line('Parcours scolaire :', 'warn');
                line('  2025 - 2027  BTS SIO option SISR · Lycée Saint Michel (Annecy) — en cours');
                line('  2022 - 2025  BAC PRO SN RISC · Lycée Saint-Vincent de Paul (mention)');
                line('  2018 - 2022  Brevet des Collèges · La Roche-sur-Foron');
            },
            outils: () => {
                line('Mes outils :', 'warn');
                line('  GitHub · Visual Studio · WampServer · Teams');
            },
            veille: () => veilleLines(),
            cv: () => { line('Ouverture de mon CV…', 'ok'); window.open('CV_Maxime_Richin.pdf', '_blank', 'noopener'); },
            contact: () => {
                line('Localisation : 74000 Annecy, France');
                line('Email        : ' + mail());
                line('Téléphone    : ' + phone());
            },
            theme: args => {
                const want = (args[0] || '').toLowerCase();
                const target = want === 'clair' || want === 'light' ? 'light' : want === 'sombre' || want === 'dark' ? 'dark' : null;
                if (!target) { line('Usage : theme clair | theme sombre', 'muted'); return; }
                if (target === currentTheme()) { line('Tu es déjà en thème ' + target + '.', 'muted'); return; }
                const b = themeBtn ? themeBtn.getBoundingClientRect() : { left: innerWidth - 60, top: 60, width: 0, height: 0 };
                switchTheme(b.left + b.width / 2, b.top + b.height / 2);
                line('Thème ' + target + ' activé.', 'ok');
            },
            ls: args => {
                if (args.includes('-a')) line('.  ..  .arcade/  about.txt  veille.md  CV_Maxime_Richin.pdf  index.html');
                else line('about.txt  veille.md  CV_Maxime_Richin.pdf  index.html');
            },
            cat: args => {
                const f = args[0];
                if (f === 'about.txt') { CMDS.whoami(); }
                else if (f === 'veille.md') { veilleLines(); }
                else if (f === '.arcade' || f === '.arcade/') line('cat: .arcade : c’est un dossier. Essaie « cd .arcade ».', 'warn');
                else if (!f) line('Usage : cat <fichier>', 'muted');
                else line(`cat: ${f}: fichier introuvable`, 'err');
            },
            cd: args => {
                const d = (args[0] || '').replace(/\/$/, '');
                if (!d || d === '~' || d === '.') { line('Tu es déjà chez toi 🏠', 'muted'); return; }
                if (d === '.arcade' || d === 'arcade') { line('Accès au dossier .arcade…', 'warn'); setTimeout(() => goTo('arcade.html'), 350); return; }
                line(`cd: ${d}: dossier introuvable`, 'err');
            },
            arcade: () => { line('Lancement de .arcade…', 'warn'); setTimeout(() => goTo('arcade.html'), 350); },
            date: () => line(new Date().toLocaleString('fr-FR', { dateStyle: 'full', timeStyle: 'short' })),
            echo: args => line(args.join(' ')),
            ping: args => {
                const host = args[0];
                if (!host) { line('Usage : ping <hôte>', 'muted'); return; }
                line(`PING ${host} : 32 octets de données`);
                let n = 0;
                const t = setInterval(() => {
                    const ms = 8 + Math.floor(Math.random() * 40);
                    line(`Réponse de ${host} : octets=32 temps=${ms}ms TTL=64`, 'ok');
                    if (++n === 4) {
                        clearInterval(t);
                        line(`Statistiques : paquets envoyés = 4, reçus = 4, perdus = 0 (0 % de perte)`, 'muted');
                    }
                }, 380);
            },
            neofetch: () => {
                const art = [
                    '   ███╗   ███╗██████╗ ',
                    '   ████╗ ████║██╔══██╗',
                    '   ██╔████╔██║██████╔╝',
                    '   ██║╚██╔╝██║██╔══██╗',
                    '   ██║ ╚═╝ ██║██║  ██║',
                    '   ╚═╝     ╚═╝╚═╝  ╚═╝'
                ];
                const info = ['maxime@portfolio', '──────────────', 'OS      : Portfolio SISR', 'Rôle    : Étudiant BTS SIO SISR', 'Lieu    : Annecy, France', 'Shell   : terminal.js', 'Thème   : ' + currentTheme(), 'Veilles : 3'];
                art.forEach((a, i) => line(a + '   ' + (info[i] || ''), i < 6 ? 'grad-line' : ''));
                info.slice(6).forEach(t => line(' '.repeat(24) + t));
            },
            matrix: () => {
                const chars = '01{}<>/\\|;:=+-*#$%&@';
                let n = 0;
                const t = setInterval(() => {
                    let s = '';
                    for (let i = 0; i < 48; i++) s += chars[Math.floor(Math.random() * chars.length)];
                    line(s, 'ok');
                    if (++n === 22) { clearInterval(t); line('Fin de la simulation. Tout est encore là 😉', 'warn'); }
                }, 70);
            },
            history: () => { if (!history.length) line('Aucun historique.', 'muted'); history.forEach((h, i) => line(`${String(i + 1).padStart(3)}  ${h}`)); },
            clear: () => { body.innerHTML = ''; },
            sudo: () => {
                line('[sudo] mot de passe pour maxime : ••••••••', 'muted');
                setTimeout(() => line('Accès refusé. Essaie encore 😏', 'err'), 600);
            },
            rm: args => {
                if (args.includes('-rf')) line('Commande refusée : ton portfolio est protégé. 🛡️', 'err');
                else line('rm: il faut une cible', 'muted');
            },
            exit: () => { line('Fermeture du terminal…', 'muted'); setTimeout(closeTerm, 300); }
        };

        function run(raw) {
            const text = raw.trim();
            echoCmd(raw);
            if (!text) return;
            history.push(text);
            hIdx = -1;
            const [cmdRaw, ...args] = text.split(/\s+/);
            const cmd = cmdRaw.toLowerCase();

            if (SECTIONS[cmd] && cmd !== 'about' && !(cmd === 'veille' && args[0])) {
                line(`→ Direction la section « ${cmd} »`, 'muted');
                const el = $(SECTIONS[cmd]);
                if (el) setTimeout(() => { closeTerm(); el.scrollIntoView({ behavior: 'smooth' }); }, 250);
                return;
            }
            if (cmd === 'veille' && args[0]) {
                const page = VEILLES[args[0].toLowerCase()];
                if (page) { line(`Ouverture de la veille « ${args[0]} »…`, 'ok'); setTimeout(() => goTo(page), 300); }
                else line(`veille: ${args[0]}: veille inconnue (claude, bmw, jaguar)`, 'err');
                return;
            }
            if (cmd === './arcade' || cmd === 'arcade.sh') { CMDS.arcade(); return; }
            const fn = CMDS[cmd];
            if (fn) fn(args);
            else line(`${cmdRaw}: commande introuvable. Tape « help ».`, 'err');
        }

        // Ouverture / fermeture
        const termBtn = $('#term-btn');
        const openTermBtn = $('#open-term');
        if (termBtn) termBtn.addEventListener('click', () => (term.classList.contains('open') ? closeTerm() : openTerm()));
        if (openTermBtn) openTermBtn.addEventListener('click', openTerm);
        const closeBtn = $('#term-close');
        if (closeBtn) closeBtn.addEventListener('click', closeTerm);
        document.addEventListener('keydown', e => {
            if (e.ctrlKey && e.key === '`') { e.preventDefault(); term.classList.contains('open') ? closeTerm() : openTerm(); }
            if (e.key === 'Escape' && term.classList.contains('open')) closeTerm();
        });
        term.addEventListener('click', e => { if (e.target === body || e.target.classList.contains('term-body')) input.focus(); });

        // Saisie
        input.addEventListener('keydown', e => {
            if (e.key === 'Enter') {
                const v = input.value;
                input.value = '';
                run(v);
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (!history.length) return;
                hIdx = hIdx < 0 ? history.length - 1 : Math.max(0, hIdx - 1);
                input.value = history[hIdx];
            } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (hIdx < 0) return;
                hIdx = Math.min(history.length, hIdx + 1);
                input.value = hIdx >= history.length ? '' : history[hIdx];
            } else if (e.key === 'Tab') {
                e.preventDefault();
                const v = input.value.trimStart();
                if (!v || v.includes(' ')) return;
                const m = COMMANDS.filter(c => c.startsWith(v.toLowerCase()));
                if (m.length === 1) input.value = m[0] + ' ';
                else if (m.length > 1) { echoCmd(v); line(m.join('   '), 'muted'); }
            }
        });

        // Message d'accueil à la première ouverture
        let welcomed = false;
        const welcome = () => {
            if (welcomed) return; welcomed = true;
            line('Bienvenue dans le terminal de Maxime. Tape « help » pour commencer.', 'muted');
        };
        const obs = new MutationObserver(() => { if (term.classList.contains('open')) welcome(); });
        obs.observe(term, { attributes: true, attributeFilter: ['class'] });
    }

    /* ---------- Liens de contact ---------- */
    (function contact() {
        const mapLink = $('#contact-map');
        const mailLink = $('#contact-mail');
        const phoneLink = $('#contact-phone');
        if (!mapLink && !mailLink && !phoneLink) return;

        const ua = navigator.userAgent;
        const isAndroid = /Android/i.test(ua);
        const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        const isMobile = isAndroid || isIOS;

        // Ouvre l'application ; si elle ne s'ouvre pas, on bascule sur le site
        function openAppOrWeb(appUrl, webUrl) {
            let left = false;
            const mark = () => { left = true; };
            const onHide = () => { if (document.hidden) left = true; };
            document.addEventListener('visibilitychange', onHide);
            window.addEventListener('pagehide', mark);
            window.addEventListener('blur', mark);
            window.location.href = appUrl;
            setTimeout(() => {
                document.removeEventListener('visibilitychange', onHide);
                window.removeEventListener('pagehide', mark);
                window.removeEventListener('blur', mark);
                if (!left && !document.hidden) window.location.href = webUrl;
            }, 2500);
        }
        const androidIntent = (path, scheme, pkg, fallback) =>
            'intent://' + path + '#Intent;scheme=' + scheme + ';package=' + pkg + ';S.browser_fallback_url=' + encodeURIComponent(fallback) + ';end';

        if (mapLink) {
            const webUrl = mapLink.href;
            const place = encodeURIComponent('Annecy, 74000, France');
            mapLink.addEventListener('click', e => {
                if (!isMobile) return;
                e.preventDefault();
                if (isAndroid) window.location.href = androidIntent('maps.google.com/maps?q=' + place, 'https', 'com.google.android.apps.maps', webUrl);
                else openAppOrWeb('comgooglemaps://?q=' + place, webUrl);
            });
        }

        if (mailLink) {
            const addr = ($('#mail-address') ? $('#mail-address').textContent.trim() : '');
            const to = encodeURIComponent(addr);
            const webUrl = 'https://mail.google.com/mail/?view=cm&fs=1&to=' + to;
            mailLink.href = webUrl;
            mailLink.addEventListener('click', e => {
                if (!isMobile) return;
                e.preventDefault();
                if (isAndroid) window.location.href = 'intent:' + addr + '#Intent;scheme=mailto;action=android.intent.action.SENDTO;package=com.google.android.gm;S.browser_fallback_url=' + encodeURIComponent(webUrl) + ';end';
                else openAppOrWeb('googlegmail://co?to=' + to, webUrl);
            });
        }

        if (phoneLink) {
            const hint = $('#phone-hint');
            const number = ($('#phone-text') ? $('#phone-text').textContent.trim() : '');
            if (isMobile && hint) hint.textContent = 'Appuyer pour appeler';
            const copy = text => {
                if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
                return new Promise((resolve, reject) => {
                    const ta = document.createElement('textarea');
                    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
                    document.body.appendChild(ta); ta.select();
                    try { document.execCommand('copy') ? resolve() : reject(); } catch (err) { reject(err); }
                    ta.remove();
                });
            };
            let t;
            phoneLink.addEventListener('click', e => {
                if (isMobile) return; // mobile : le lien tel: ouvre la page d'appel
                e.preventDefault();
                copy(number).then(() => {
                    if (hint) hint.textContent = 'Numéro copié ✓';
                    phoneLink.classList.add('copied');
                }).catch(() => { if (hint) hint.textContent = 'Copie impossible'; });
                clearTimeout(t);
                t = setTimeout(() => {
                    if (hint) hint.textContent = 'Cliquer pour copier';
                    phoneLink.classList.remove('copied');
                }, 2500);
            });
        }
    })();

    /* ---------- Bouton « Retour » des pages secondaires ---------- */
    $$('[data-goto]').forEach(a => a.addEventListener('click', e => {
        e.preventDefault();
        goTo(a.getAttribute('data-goto'));
    }));

    console.log('%c Maxime Richin · portfolio ', 'background:linear-gradient(90deg,#feda75,#fa7e1e,#d62976,#962fbf,#4f5bd5);color:#fff;padding:6px 12px;border-radius:8px;font-weight:700');
})();
