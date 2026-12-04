/* ==========================================================================
   Moteur sonore de l'arcade : musique 8-bit et bruitages
   Tout est synthétisé en direct avec la Web Audio API (aucun fichier audio).
   Expose window.ArcadeSound : play(nom, param), startMusic(piste), stopMusic(),
   setMusic(bool), setSfx(bool), musicOn(), sfxOn().
   ========================================================================== */
(() => {
    'use strict';

    const store = {
        get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
        set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignoré */ } }
    };
    const MUSIC_VOL = 0.15, SFX_VOL = 0.3;
    let musicOn = store.get('arcade-music') !== '0';
    let sfxOn = store.get('arcade-sfx') !== '0';
    let ctx = null, musicBus, sfxBus, noiseBuf;

    // Le contexte audio ne peut démarrer qu'après un geste de l'utilisateur
    function ensure() {
        if (!ctx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            ctx = new AC();
            const comp = ctx.createDynamicsCompressor();
            comp.threshold.value = -16; comp.ratio.value = 4;
            comp.connect(ctx.destination);
            musicBus = ctx.createGain(); musicBus.gain.value = musicOn ? MUSIC_VOL : 0; musicBus.connect(comp);
            sfxBus = ctx.createGain(); sfxBus.gain.value = sfxOn ? SFX_VOL : 0; sfxBus.connect(comp);
            noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
            const d = noiseBuf.getChannelData(0);
            for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        }
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        return ctx;
    }
    const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

    /* ---------- Briques de base ---------- */
    function tone(bus, o) {
        const t = o.t, dur = o.dur;
        const osc = ctx.createOscillator();
        osc.type = o.type || 'square';
        osc.frequency.setValueAtTime(o.f, t);
        if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f2), t + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(o.vol || 0.4, t + (o.attack || 0.005));
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        let node = osc;
        if (o.cut) {
            const bq = ctx.createBiquadFilter();
            bq.type = 'lowpass'; bq.frequency.value = o.cut;
            osc.connect(bq); node = bq;
        }
        node.connect(g); g.connect(bus);
        osc.start(t); osc.stop(t + dur + 0.03);
    }
    function noise(bus, o) {
        const t = o.t, dur = o.dur;
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        const bq = ctx.createBiquadFilter();
        bq.type = o.type || 'highpass';
        bq.frequency.setValueAtTime(o.freq || 6000, t);
        if (o.freq2) bq.frequency.exponentialRampToValueAtTime(o.freq2, t + dur);
        bq.Q.value = o.q || 1;
        const g = ctx.createGain();
        g.gain.setValueAtTime(o.vol || 0.3, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(bq); bq.connect(g); g.connect(bus);
        src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.03);
    }
    const arp = (bus, notes, t, gap, o = {}) => notes.forEach((n, i) => tone(bus, { f: mtof(n), t: t + i * gap, dur: o.dur || gap * 1.8, vol: o.vol || 0.3, type: o.type || 'square', cut: o.cut }));

    /* ---------- Bruitages ---------- */
    const S = () => sfxBus;
    const SFX = {
        blip: (t, p = 0) => tone(S(), { f: mtof(76 + p), t, dur: 0.07, vol: 0.28 }),
        bounce: (t, p = 0) => tone(S(), { f: mtof(64 + p), type: 'triangle', t, dur: 0.1, vol: 0.55 }),
        wall: t => tone(S(), { f: mtof(52), type: 'triangle', t, dur: 0.06, vol: 0.35 }),
        hit: (t, p = 0) => tone(S(), { f: mtof(69 + p), t, dur: 0.08, vol: 0.3, cut: 3000 }),
        coin: t => { tone(S(), { f: mtof(83), t, dur: 0.07, vol: 0.28 }); tone(S(), { f: mtof(88), t: t + 0.07, dur: 0.16, vol: 0.28 }); },
        score: t => arp(S(), [72, 76, 79, 84], t, 0.06, { vol: 0.26 }),
        lose: t => tone(S(), { f: 440, f2: 110, type: 'sawtooth', t, dur: 0.38, vol: 0.28, cut: 1600 }),
        hurt: t => { noise(S(), { t, dur: 0.25, vol: 0.5, type: 'lowpass', freq: 1800, freq2: 200 }); tone(S(), { f: 200, f2: 60, type: 'sawtooth', t, dur: 0.25, vol: 0.25, cut: 900 }); },
        explode: t => noise(S(), { t, dur: 0.4, vol: 0.6, type: 'lowpass', freq: 2600, freq2: 100 }),
        pop: (t, p = 0) => { noise(S(), { t, dur: 0.12, vol: 0.4, type: 'bandpass', freq: 1400, freq2: 300, q: 2 }); tone(S(), { f: mtof(72 + p), f2: mtof(60 + p), t, dur: 0.1, vol: 0.18 }); },
        shoot: t => tone(S(), { f: 1200, f2: 280, t, dur: 0.08, vol: 0.12 }),
        power: t => { arp(S(), [72, 76, 79, 84, 88], t, 0.045, { type: 'triangle', vol: 0.32 }); tone(S(), { f: 300, f2: 1500, type: 'sine', t, dur: 0.3, vol: 0.12 }); },
        click: t => noise(S(), { t, dur: 0.03, vol: 0.25, type: 'highpass', freq: 3200 }),
        key: t => noise(S(), { t, dur: 0.025, vol: 0.2, type: 'bandpass', freq: 2200 + Math.random() * 1800, q: 3 }),
        tick: t => tone(S(), { f: mtof(84), type: 'sine', t, dur: 0.05, vol: 0.2 }),
        good: t => { tone(S(), { f: mtof(76), t, dur: 0.09, vol: 0.28 }); tone(S(), { f: mtof(83), t: t + 0.09, dur: 0.18, vol: 0.28 }); },
        bad: t => { tone(S(), { f: 160, type: 'sawtooth', t, dur: 0.14, vol: 0.28, cut: 1000 }); tone(S(), { f: 120, type: 'sawtooth', t: t + 0.14, dur: 0.22, vol: 0.28, cut: 1000 }); },
        move: t => tone(S(), { f: mtof(60), t, dur: 0.035, vol: 0.12 }),
        rotate: t => tone(S(), { f: mtof(67), type: 'triangle', t, dur: 0.05, vol: 0.25 }),
        drop: t => { tone(S(), { f: 260, f2: 70, type: 'triangle', t, dur: 0.14, vol: 0.5 }); noise(S(), { t, dur: 0.08, vol: 0.2, type: 'lowpass', freq: 900 }); },
        line: (t, p = 1) => arp(S(), [72, 76, 79, 84, 88, 91].slice(0, 2 + p), t, 0.055, { vol: 0.3 }),
        merge: (t, p = 0) => tone(S(), { f: mtof(58 + p * 2), type: 'triangle', t, dur: 0.12, vol: 0.35 }),
        shield: t => tone(S(), { f: 300, f2: 900, type: 'sine', t, dur: 0.25, vol: 0.25 }),
        over: t => arp(S(), [67, 64, 60, 55], t, 0.17, { dur: 0.24, vol: 0.28, cut: 2600 }),
        win: t => arp(S(), [72, 76, 79, 84, 79, 84, 88], t, 0.09, { dur: 0.16, vol: 0.28 })
    };
    const lastPlay = {};
    function play(name, p) {
        if (!sfxOn || !SFX[name] || !ensure()) return;
        const now = ctx.currentTime;
        // Évite d'empiler le même son des dizaines de fois dans la même frame
        if (lastPlay[name] && now - lastPlay[name] < 0.03) return;
        lastPlay[name] = now;
        SFX[name](now + 0.005, p);
    }

    /* ---------- Musique : un petit séquenceur 16 pas ----------
       arp  : note de l'accord par pas (0-2 accord, 3-5 octave au-dessus, '.' silence)
       bass : R fondamentale, F quinte, O octave, '.' silence
       k / s / h : grosse caisse, caisse claire, charleston */
    const CHORD = { m: [0, 3, 7], M: [0, 4, 7], d: [0, 3, 6] };
    const TRACKS = {
        snake:     { bpm: 132, root: 57, prog: [[0, 'm'], [-4, 'M'], [3, 'M'], [-2, 'M']], lead: 'square',   arp: '0.2.31.20.2.4.3.', bass: 'R.R.F.R.R.R.F.O.', k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.' },
        pong:      { bpm: 120, root: 60, prog: [[0, 'M'], [-3, 'm'], [5, 'M'], [7, 'M']],   lead: 'square',   arp: '0.1.2.1.3.2.1.2.', bass: 'R...F...R...F.R.', k: 'x.......x.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
        mines:     { bpm: 100, root: 50, prog: [[0, 'm'], [-2, 'M'], [-7, 'm'], [-5, 'M']], lead: 'triangle', arp: '0..2..1..3..2.1.', bass: 'R.......F.......', k: 'x.......x.......', s: '........x.......', h: '....x.......x...' },
        firewall:  { bpm: 140, root: 52, prog: [[0, 'm'], [-4, 'M'], [-2, 'M'], [-5, 'M']], lead: 'sawtooth', arp: '0303132303031323', bass: 'RRRRRRRRFFFFRRRR', k: 'x...x...x...x...', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxx', cut: 2200 },
        quiz:      { bpm: 96,  root: 53, prog: [[0, 'M'], [-3, 'm'], [-7, 'M'], [-5, 'M']], lead: 'triangle', arp: '0.2.4.2.3.2.1.2.', bass: 'R.....F.R.....F.', k: 'x.........x.....', s: '....x.......x...', h: 'x...x...x...x...' },
        defrag:    { bpm: 128, root: 55, prog: [[0, 'M'], [-3, 'm'], [-7, 'M'], [-5, 'M']], lead: 'square',   arp: '0123210.0123432.', bass: 'R.R.R.F.R.R.R.O.', k: 'x..x..x.x..x..x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
        tetris:    { bpm: 144, root: 57, prog: [[0, 'm'], [5, 'm'], [7, 'M'], [0, 'm']],    lead: 'square',   arp: '3.2.1.0.1.2.3.4.', bass: 'R.O.R.O.F.O.F.O.', k: 'x...x...x...x...', s: '....x.......x..x', h: '..x...x...x...x.' },
        antivirus: { bpm: 150, root: 49, prog: [[0, 'm'], [-4, 'M'], [-2, 'M'], [-5, 'M']], lead: 'sawtooth', arp: '0.0.3.0.2.0.4.0.', bass: 'RRR.RRR.FFF.RRO.', k: 'x.x.x.x.x.x.x.x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', cut: 2400 },
        rush:      { bpm: 136, root: 59, prog: [[0, 'm'], [-4, 'M'], [-9, 'M'], [-2, 'M']], lead: 'square',   arp: '01230123.3.2.1.0', bass: 'R.RR.RR.R.RR.RF.', k: 'x...x...x...x...', s: '....x.......x...', h: 'xxx.xxx.xxx.xxx.' },
        g2048:     { bpm: 108, root: 51, prog: [[0, 'M'], [-3, 'm'], [-7, 'M'], [-5, 'M']], lead: 'triangle', arp: '0.1.2.3.4.3.2.1.', bass: 'R...R...F...R...', k: 'x.......x.......', s: '....x.......x...', h: '..x...x...x...x.' }
    };
    let seq = null;

    function kick(bus, t) { tone(bus, { f: 150, f2: 40, type: 'sine', t, dur: 0.14, vol: 0.9 }); }
    function snare(bus, t) { noise(bus, { t, dur: 0.12, vol: 0.35, type: 'bandpass', freq: 1800, q: 0.8 }); }
    function hat(bus, t) { noise(bus, { t, dur: 0.035, vol: 0.16, type: 'highpass', freq: 7500 }); }

    function scheduleStep(tr, bus, step, t, spb) {
        const bars = tr.prog.length;
        const bar = Math.floor(step / 16) % bars;
        const s = step % 16;
        const pass = Math.floor(step / (16 * bars)) % 2; // la 2e boucle monte d'une octave
        const [off, q] = tr.prog[bar];
        const ch = CHORD[q];
        const tones = [ch[0], ch[1], ch[2], 12 + ch[0], 12 + ch[1], 12 + ch[2]];
        const base = tr.root + off;
        const a = tr.arp[s];
        if (a && a !== '.') tone(bus, { f: mtof(base + 12 + tones[+a] + pass * 12), type: tr.lead, t, dur: spb * 0.95, vol: tr.lead === 'triangle' ? 0.42 : 0.2, cut: tr.cut || 3400 });
        const b = tr.bass[s];
        if (b && b !== '.') tone(bus, { f: mtof(base - 12 + (b === 'F' ? 7 : b === 'O' ? 12 : 0)), type: 'triangle', t, dur: spb * 1.7, vol: 0.55 });
        if (tr.k[s] === 'x') kick(bus, t);
        if (tr.s[s] === 'x') snare(bus, t);
        if (tr.h[s] === 'x') hat(bus, t);
    }
    function startMusic(name) {
        if (!ensure()) return;
        if (seq && seq.name === name) return;
        stopMusic();
        const tr = TRACKS[name] || TRACKS.snake;
        const bus = ctx.createGain();
        bus.gain.value = 1;
        bus.connect(musicBus);
        const spb = 60 / tr.bpm / 4;
        let step = 0, next = ctx.currentTime + 0.06;
        const id = setInterval(() => {
            if (ctx.state !== 'running') return;
            while (next < ctx.currentTime + 0.15) { scheduleStep(tr, bus, step, next, spb); next += spb; step++; }
        }, 25);
        seq = { name, id, bus };
    }
    function stopMusic() {
        if (!seq) return;
        clearInterval(seq.id);
        const bus = seq.bus;
        // Coupe aussi les notes déjà programmées
        bus.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
        setTimeout(() => bus.disconnect(), 300);
        seq = null;
    }
    function setMusic(on) {
        musicOn = !!on;
        store.set('arcade-music', musicOn ? '1' : '0');
        if (ctx) musicBus.gain.setTargetAtTime(musicOn ? MUSIC_VOL : 0, ctx.currentTime, 0.05);
    }
    function setSfx(on) {
        sfxOn = !!on;
        store.set('arcade-sfx', sfxOn ? '1' : '0');
        if (ctx) sfxBus.gain.setTargetAtTime(sfxOn ? SFX_VOL : 0, ctx.currentTime, 0.02);
    }
    // Onglet caché : on met le son en pause
    document.addEventListener('visibilitychange', () => {
        if (!ctx) return;
        if (document.hidden) ctx.suspend().catch(() => {});
        else if (seq) ctx.resume().catch(() => {});
    });

    window.ArcadeSound = {
        play, startMusic, stopMusic, setMusic, setSfx,
        musicOn: () => musicOn, sfxOn: () => sfxOn,
        playing: () => (seq ? seq.name : null)
    };
})();
