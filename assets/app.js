// Lernen – statische Quiz-Seite. Hierarchie: Schule › Klasse › Gegenstand › Test (Datum).
// Daten: data/katalog.json (Struktur) + eine JSON-Datei pro Test (Fragen).
(() => {
  const app = document.getElementById('app');
  const crumbs = document.getElementById('crumbs');
  let katalog = null;

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // "2026-11-27" = konkreter Testtermin, "2026-12" = nur Monat (Übung ohne fixen Test)
  const MONATE = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August',
    'September', 'Oktober', 'November', 'Dezember'];
  const datumDE = iso => {
    const [y, m, d] = String(iso).split('-');
    if (d) return `${d}.${m}.${y}`;
    return m ? `${MONATE[+m - 1]} ${y}` : iso;
  };
  const nurMonat = iso => String(iso).split('-').length === 2;
  const shuffle = a => {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  // Tief-/hochgestellte Zeichen (H₂O, SO₄²⁻) wie normal getippte behandeln: H2O, SO42-
  const SUBSUP = { '₀':'0','₁':'1','₂':'2','₃':'3','₄':'4','₅':'5','₆':'6','₇':'7','₈':'8','₉':'9',
    '⁰':'0','¹':'1','²':'2','³':'3','⁴':'4','⁵':'5','⁶':'6','⁷':'7','⁸':'8','⁹':'9','⁺':'+','⁻':'-' };
  const plain = s => String(s).replace(/[₀-₉⁰¹²³⁴-⁹⁺⁻]/g, c => SUBSUP[c] || c).trim().replace(/\s+/g, ' ');
  const norm = s => plain(s).toLowerCase();
  const plural = (n, e, m) => `${n} ${n === 1 ? e : m}`;

  function setCrumbs(parts) {
    crumbs.innerHTML = parts.map((p, i) => i === parts.length - 1
      ? `<span>${esc(p.name)}</span>`
      : `<a href="${p.href}">${esc(p.name)}</a>`).join('<span class="sep">›</span>');
  }

  function tiles(items) {
    if (!items.length) return '<p class="muted">Noch nichts vorhanden.</p>';
    return `<div class="grid">${items.map(i => `
      <a class="tile" href="${i.href}"${/^https?:/.test(i.href) ? ' target="_blank" rel="noopener"' : ''}>
        <div class="title">${esc(i.title)}</div>
        ${i.sub ? `<div class="sub">${esc(i.sub)}</div>` : ''}
      </a>`).join('')}</div>`;
  }

  // ---------- Geschützter Bereich ----------
  // Katalog-Eintrag { id, name, geschuetzt: "data/privat.enc" } ohne "klassen". Die Datei enthält
  // { schule: {klassen: […]}, dateien: {pfad: quizJSON} }, AES-GCM-verschlüsselt mit einem per
  // PBKDF2-SHA256 aus dem Kennwort abgeleiteten Schlüssel (erzeugt mit tools/privat.mjs).
  // Der Schlüssel (nicht das Kennwort) bleibt bis zum Schließen des Tabs in sessionStorage.
  const privatDateien = {};
  const SKEY = 'lernen-schluessel';
  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const ssGet = () => { try { return sessionStorage.getItem(SKEY); } catch (e) { return null; } };
  const ssSet = v => { try { v ? sessionStorage.setItem(SKEY, v) : sessionStorage.removeItem(SKEY); } catch (e) { /* egal */ } };

  async function entschluesseln(schule, kennwort, gespeichert) {
    const enc = await (await fetch(schule.geschuetzt, { cache: 'no-cache' })).json();
    let key;
    if (gespeichert) {
      key = await crypto.subtle.importKey('raw', b64(gespeichert), 'AES-GCM', false, ['decrypt']);
    } else {
      const basis = await crypto.subtle.importKey('raw', new TextEncoder().encode(kennwort), 'PBKDF2', false, ['deriveKey']);
      key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: b64(enc.salt), iterations: enc.iter },
        basis, { name: 'AES-GCM', length: 256 }, true, ['decrypt']);
    }
    const klar = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(enc.iv) }, key, b64(enc.daten));
    const inhalt = JSON.parse(new TextDecoder().decode(klar));
    if (!gespeichert) {
      const roh = new Uint8Array(await crypto.subtle.exportKey('raw', key));
      ssSet(btoa(String.fromCharCode(...roh)));
    }
    Object.assign(schule, inhalt.schule, { id: schule.id, geschuetzt: schule.geschuetzt });
    Object.assign(privatDateien, inhalt.dateien);
  }

  async function entsperren(schule, bc) {
    const gespeichert = ssGet();
    if (gespeichert) {
      try { await entschluesseln(schule, null, gespeichert); return true; } catch (e) { ssSet(null); }
    }
    setCrumbs(bc);
    app.innerHTML = `
      <h1>🔒 ${esc(schule.name)}</h1>
      <form class="card" id="login">
        <p>Dieser Bereich ist kennwortgeschützt.</p>
        <input class="answer" type="password" id="pw" autocomplete="current-password" placeholder="Kennwort" required>
        <div id="fb"></div>
        <div class="actions"><button class="btn" type="submit">Öffnen</button></div>
      </form>`;
    const pw = app.querySelector('#pw');
    pw.focus();
    app.querySelector('#login').onsubmit = async e => {
      e.preventDefault();
      const btn = app.querySelector('button');
      btn.disabled = true; btn.textContent = 'Prüfe …';
      try {
        await entschluesseln(schule, pw.value);
        route();
      } catch (err) {
        app.querySelector('#fb').innerHTML = '<div class="feedback bad"><strong>Kennwort falsch.</strong></div>';
        btn.disabled = false; btn.textContent = 'Öffnen';
        pw.select();
      }
    };
    return false;
  }

  // ---------- Routing: #/schule/klasse/fach/test ----------
  async function route() {
    if (!katalog) {
      try {
        katalog = await (await fetch('data/katalog.json', { cache: 'no-cache' })).json();
      } catch (e) {
        app.innerHTML = '<p>Katalog konnte nicht geladen werden.</p>';
        return;
      }
    }
    const [sId, kId, fId, tId] = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
    const path = ['#'];
    const bc = [{ name: 'Start', href: '#/' }];

    const schule = sId && katalog.schulen.find(s => s.id === sId);
    if (!schule) return showList('Bereich wählen', bc, katalog.schulen.map(s => ({
      href: `#/${s.id}`, title: s.name,
      sub: s.klassen ? plural(s.klassen.length, 'Klasse', 'Klassen') : '🔒 Kennwort nötig'
    })));
    path.push(schule.id); bc.push({ name: schule.name, href: path.join('/') });
    if (!schule.klassen && schule.geschuetzt && !(await entsperren(schule, bc))) return;
    const sperren = schule.geschuetzt
      ? '<p><button class="btn secondary" id="sperren">🔒 Bereich wieder sperren</button></p>' : '';

    const klasse = kId && schule.klassen.find(k => k.id === kId);
    if (!klasse) return showList(schule.name, bc, schule.klassen.map(k => ({
      href: `${path.join('/')}/${k.id}`, title: k.name, sub: k.schuljahr || ''
    })), sperren);
    path.push(klasse.id); bc.push({ name: klasse.name, href: path.join('/') });

    const fach = fId && klasse.faecher.find(f => f.id === fId);
    if (!fach) return showList(klasse.name, bc, klasse.faecher.map(f => ({
      href: `${path.join('/')}/${f.id}`, title: f.name, sub: plural(f.tests.length, 'Test', 'Tests')
    })));
    path.push(fach.id); bc.push({ name: fach.name, href: path.join('/') });

    // Mehrere Quizze pro Testdatum möglich: optionales "id" unterscheidet sie in der URL.
    const testId = t => t.id || t.datum;
    const test = tId && fach.tests.find(t => testId(t) === tId);
    // Ohne "datum" (z. B. Weiterbildung ohne Termin) bleibt die Reihenfolge aus dem Katalog.
    const tests = fach.tests.slice().sort((a, b) => (b.datum || '').localeCompare(a.datum || ''));
    // Einträge mit "seite" sind Erklär-Seiten (eigene HTML-Datei) statt Quiz.
    // "karten": true = reine Lernkarten-Datei; jedes andere Quiz kann auch als Lernkarten abgefragt werden.
    // "pool": [dateien] + "anzahl": n = Probeprüfung mit n zufälligen Fragen aus mehreren Quizzen.
    const art = t => t.seite ? (/^https?:/.test(t.seite) ? 'Externer Link ↗' : 'Erklärung') : t.karten ? 'Lernkarten' : t.pool ? 'Probeprüfung' : 'Lernkarten + Quiz';
    const wann = t => !t.datum ? '' : ` · ${nurMonat(t.datum) ? datumDE(t.datum) : 'Test am ' + datumDE(t.datum)}`;
    if (!test) return showList(fach.name, bc, tests.map(t => ({
      href: t.seite || `${path.join('/')}/${testId(t)}`, title: t.titel, sub: art(t) + wann(t)
    })), sperren);
    if (test.seite) { location.href = test.seite; return; }
    bc.push({ name: !test.datum ? test.titel : test.id ? `${datumDE(test.datum)} · ${test.titel}` : datumDE(test.datum), href: '' });
    setCrumbs(bc);
    startQuiz(test);
  }

  function showList(title, bc, items, extra = '') {
    setCrumbs(bc);
    app.innerHTML = `<h1>${esc(title)}</h1>${tiles(items)}${extra}`;
    const s = app.querySelector('#sperren');
    if (s) s.onclick = () => { ssSet(null); location.hash = '#/'; location.reload(); };
  }

  // ---------- Start: Lernkarten (Standard) oder Quiz ----------
  const laden = async datei => privatDateien[datei]
    || await (await fetch(datei, { cache: 'no-cache' })).json();

  async function startQuiz(test) {
    app.innerHTML = '<p class="muted">Lade Fragen …</p>';
    let quiz;
    const dateien = test.pool || [test.datei];
    try {
      const alle = await Promise.all(dateien.map(laden));
      quiz = test.pool
        ? { titel: test.titel, fragen: shuffle(alle.flatMap(q => q.fragen || [])).slice(0, test.anzahl || 40) }
        : alle[0];
    } catch (e) {
      app.innerHTML = `<p>Fragen konnten nicht geladen werden (${esc(dateien.join(', '))}).</p>`;
      return;
    }
    // Probeprüfung: direkt als Quiz, mit Bestehensgrenze
    if (test.pool) return run({ ...quiz, grenze: test.grenze }, test, quiz.fragen);
    if (quiz.karten) return kartenStart({ ...quiz, anleitung: quiz.anleitung || test.anleitung });
    kartenStart({
      titel: quiz.titel || test.titel,
      anleitung: quiz.anleitung || test.anleitung,
      karten: quiz.fragen.map(alsKarte),
      quiz: () => run(quiz, test, quiz.fragen)
    });
  }

  // Quizfrage → Lernkarte (Antwort zum Aufdecken; Auswahl nur bei Bedarf vorlesen).
  const zahlText = n => String(n).replace('.', ',');
  function alsKarte(q) {
    const typ = q.typ || 'auswahl';
    const k = { frage: q.frage, bild: q.bild, erklaerung: q.erklaerung, tipp: q.hinweis };
    if (typ === 'auswahl') {
      k.antwort = q.optionen[q.richtig];
      k.auswahl = q.mischen === false ? q.optionen : shuffle(q.optionen);
    } else if (typ === 'mehrfach') {
      k.antwort = q.richtig.map(i => q.optionen[i]);
      k.auswahl = shuffle(q.optionen);
    } else if (typ === 'wahrfalsch') {
      k.frage = `Stimmt das?\n${q.frage}`;
      k.antwort = q.richtig ? 'Stimmt.' : 'Stimmt nicht.';
    } else if (typ === 'text') {
      k.antwort = q.antworten[0];
    } else if (typ === 'zahl') {
      k.antwort = `${zahlText(q.wert)}${q.einheit ? ' ' + q.einheit : ''}`;
    }
    return k;
  }

  // ---------- Lernkarten: ein Erwachsener liest vor, das Kind antwortet ----------
  // Datei: { titel, quelle, lernzettel: [{ueberschrift, punkte: []}], karten: [{frage, antwort, tipp}] }
  // "antwort" ist ein Text oder eine Liste von Stichworten.
  const antwortHtml = a => Array.isArray(a)
    ? `<ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`
    : `<p>${esc(a)}</p>`;
  const erklHtml = k => k.erklaerung ? `<div class="erkl">${esc(k.erklaerung)}</div>` : '';
  const zettelLabel = quiz => quiz.lernzettel ? 'Lernzettel ansehen' : 'Alle Fragen mit Antworten';

  function kartenStart(quiz) {
    window.scrollTo(0, 0);
    app.innerHTML = `
      <h1>${esc(quiz.titel)}</h1>
      <div class="card">
        <p><strong>So geht's:</strong> ${quiz.anleitung ? esc(quiz.anleitung) : `Frage vorlesen, Ihr Kind antworten lassen, dann „Antwort zeigen“
          und vergleichen. Danach „Gewusst“ oder „Noch üben“ tippen – die Karten zum Üben kommen am Ende noch einmal.`}</p>
        ${quiz.quelle ? `<p class="muted">Grundlage: ${esc(quiz.quelle)}</p>` : ''}
        <label class="check"><input type="checkbox" id="mix"> Reihenfolge mischen</label>
        <div class="actions">
          <button class="btn" id="abfragen">Abfragen (${quiz.karten.length} Karten)</button>
          <button class="btn secondary" id="zettel">${zettelLabel(quiz)}</button>
          ${quiz.quiz ? '<button class="btn secondary" id="quiz">Selbst lösen (Quiz)</button>' : ''}
        </div>
      </div>`;
    app.querySelector('#abfragen').onclick = () =>
      kartenRun(quiz, app.querySelector('#mix').checked ? shuffle(quiz.karten) : quiz.karten.slice());
    app.querySelector('#zettel').onclick = () => lernzettel(quiz);
    const qz = app.querySelector('#quiz');
    if (qz) qz.onclick = quiz.quiz;
  }

  function lernzettel(quiz) {
    window.scrollTo(0, 0);
    const inhalt = quiz.lernzettel
      ? quiz.lernzettel.map(a => `
        <section class="card zettel">
          <h2>${esc(a.ueberschrift)}</h2>
          ${antwortHtml(a.punkte)}
        </section>`).join('')
      : quiz.karten.map((k, n) => `
        <section class="card zettel">
          <h2>${n + 1}. ${esc(k.frage)}</h2>
          ${k.bild ? `<img src="${esc(k.bild)}" alt="">` : ''}
          <div class="antwort">${antwortHtml(k.antwort)}${erklHtml(k)}</div>
        </section>`).join('');
    app.innerHTML = `
      <h1>${esc(quiz.titel)}</h1>
      <div class="actions" style="margin:0 0 16px">
        <button class="btn" id="abfragen">Abfragen</button>
        <button class="btn secondary" id="zurueck">Zurück</button>
      </div>
      ${inhalt}`;
    app.querySelector('#abfragen').onclick = () => kartenRun(quiz, quiz.karten.slice());
    app.querySelector('#zurueck').onclick = () => kartenStart(quiz);
  }

  function kartenRun(quiz, karten) {
    const noch = [];
    let gewusst = 0, i = 0;
    const show = () => {
      window.scrollTo(0, 0);
      if (i >= karten.length) return ende();
      const k = karten[i];
      app.innerHTML = `
        <div class="progress"><div style="width:${(i / karten.length) * 100}%"></div></div>
        <div class="card">
          <div class="qnum">Karte ${i + 1} von ${karten.length}</div>
          <div class="question karte">${esc(k.frage)}${k.bild ? `<br><img src="${esc(k.bild)}" alt="">` : ''}</div>
          ${k.auswahl ? `<details class="tipp"><summary>Antwortmöglichkeiten vorlesen</summary>${antwortHtml(k.auswahl)}</details>` : ''}
          ${k.tipp ? `<details class="tipp"><summary>Hilfe geben</summary>${esc(k.tipp)}</details>` : ''}
          <div id="antwort" class="antwort" hidden>${antwortHtml(k.antwort)}${erklHtml(k)}</div>
          <div class="actions" id="act">
            <button class="btn" id="zeigen">Antwort zeigen</button>
          </div>
        </div>`;
      app.querySelector('#zeigen').onclick = () => {
        app.querySelector('#antwort').hidden = false;
        app.querySelector('#act').innerHTML = `
          <button class="btn ok" id="ja">✓ Gewusst</button>
          <button class="btn bad" id="nein">✗ Noch üben</button>`;
        app.querySelector('#ja').onclick = () => { gewusst++; i++; show(); };
        app.querySelector('#nein').onclick = () => { noch.push(k); i++; show(); };
      };
    };
    const ende = () => {
      window.scrollTo(0, 0);
      app.innerHTML = `
        <div class="progress"><div style="width:100%"></div></div>
        <div class="card center">
          <h1>${esc(quiz.titel)}</h1>
          <div class="score">${gewusst} / ${karten.length}</div>
          <p>${noch.length ? `${plural(noch.length, 'Karte', 'Karten')} noch üben.` : 'Alles gewusst! 🎉'}</p>
          <div class="actions" style="justify-content:center">
            ${noch.length ? '<button class="btn" id="noch">Noch-üben-Karten wiederholen</button>' : ''}
            <button class="btn secondary" id="alle">Alle nochmal</button>
            <button class="btn secondary" id="zettel">${quiz.lernzettel ? 'Lernzettel' : 'Alle Fragen mit Antworten'}</button>
          </div>
          ${noch.length ? `<div class="review" style="text-align:left">${noch.map(k =>
            `<div class="bad"><strong>${esc(k.frage)}</strong>${antwortHtml(k.antwort)}</div>`).join('')}</div>` : ''}
        </div>`;
      const n = app.querySelector('#noch');
      if (n) n.onclick = () => kartenRun(quiz, noch);
      app.querySelector('#alle').onclick = () => kartenRun(quiz, quiz.karten.slice());
      app.querySelector('#zettel').onclick = () => lernzettel(quiz);
    };
    show();
  }

  function run(quiz, test, fragen) {
    const order = quiz.mischen === false ? fragen.slice() : shuffle(fragen);
    const results = [];
    let i = 0;

    const show = () => {
      if (i >= order.length) return finish();
      const q = order[i];
      const typ = q.typ || 'auswahl';
      let body = '';
      let opts = [];

      if (typ === 'auswahl' || typ === 'mehrfach') {
        opts = q.optionen.map((text, idx) => ({ text, idx }));
        if (q.mischen !== false) opts = shuffle(opts);
        body = `<div class="options">${opts.map((o, n) =>
          `<button class="opt" data-n="${n}">${esc(o.text)}</button>`).join('')}</div>`;
        if (typ === 'mehrfach') body = `<p class="muted">Mehrere Antworten können richtig sein.</p>` + body;
      } else if (typ === 'wahrfalsch') {
        opts = [{ text: 'Richtig', idx: true }, { text: 'Falsch', idx: false }];
        body = `<div class="options">${opts.map((o, n) =>
          `<button class="opt" data-n="${n}">${esc(o.text)}</button>`).join('')}</div>`;
      } else if (typ === 'text') {
        body = `<input class="answer" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Antwort eingeben …">`;
      } else if (typ === 'zahl') {
        body = `<div class="zahl"><input class="answer" type="text" inputmode="decimal" autocomplete="off" placeholder="Zahl …">${q.einheit ? `<span>${esc(q.einheit)}</span>` : ''}</div>
          ${q.hinweis ? `<p class="muted">${esc(q.hinweis)}</p>` : ''}`;
      }

      app.innerHTML = `
        <div class="progress"><div style="width:${(i / order.length) * 100}%"></div></div>
        <div class="card">
          <div class="qnum">Frage ${i + 1} von ${order.length}</div>
          <div class="question">${esc(q.frage)}${q.bild ? `<br><img src="${esc(q.bild)}" alt="">` : ''}</div>
          ${body}
          <div id="fb"></div>
          <div class="actions">
            <button class="btn" id="check" ${typ === 'text' || typ === 'zahl' ? '' : 'disabled'}>Prüfen</button>
          </div>
        </div>`;

      const checkBtn = app.querySelector('#check');
      const input = app.querySelector('input.answer');
      const selected = new Set();
      let checked = false;

      app.querySelectorAll('.opt').forEach(btn => btn.addEventListener('click', () => {
        if (checked) return;
        const n = +btn.dataset.n;
        if (typ === 'mehrfach') {
          selected.has(n) ? selected.delete(n) : selected.add(n);
          btn.classList.toggle('selected');
        } else {
          selected.clear(); selected.add(n);
          app.querySelectorAll('.opt').forEach(b => b.classList.toggle('selected', b === btn));
        }
        checkBtn.disabled = selected.size === 0;
      }));
      if (input) {
        input.focus();
        input.addEventListener('keydown', e => { if (e.key === 'Enter') checkBtn.click(); });
      }

      checkBtn.addEventListener('click', () => {
        if (checked) { i++; return show(); }
        let ok, loesung, gegeben;
        if (typ === 'text') {
          gegeben = input.value;
          if (!gegeben.trim()) return input.focus();
          const cmp = q.exakt ? plain : norm;
          ok = q.antworten.some(a => cmp(a) === cmp(gegeben));
          loesung = q.antworten[0];
          input.disabled = true;
          input.style.borderColor = ok ? 'var(--ok)' : 'var(--bad)';
        } else if (typ === 'zahl') {
          // Komma oder Punkt; Toleranz absolut ("toleranz") oder standardmäßig 1 % (Rundung, π ≈ 3,14)
          gegeben = input.value.trim();
          const x = parseFloat(gegeben.replace(/\s/g, '').replace(',', '.'));
          if (!gegeben || isNaN(x)) return input.focus();
          const tol = q.toleranz ?? Math.max(Math.abs(q.wert) * 0.01, 0.01);
          ok = Math.abs(x - q.wert) <= tol;
          const fmt = n => String(n).replace('.', ',');
          loesung = `${fmt(q.wert)}${q.einheit ? ' ' + q.einheit : ''}`;
          gegeben = `${gegeben}${q.einheit ? ' ' + q.einheit : ''}`;
          input.disabled = true;
          input.style.borderColor = ok ? 'var(--ok)' : 'var(--bad)';
        } else {
          const richtig = new Set(typ === 'mehrfach' ? q.richtig : [q.richtig]);
          const gewaehlt = new Set([...selected].map(n => opts[n].idx));
          ok = richtig.size === gewaehlt.size && [...richtig].every(r => gewaehlt.has(r));
          app.querySelectorAll('.opt').forEach(b => {
            const o = opts[+b.dataset.n];
            b.disabled = true;
            b.classList.remove('selected');
            if (richtig.has(o.idx)) b.classList.add('correct');
            else if (gewaehlt.has(o.idx)) b.classList.add('wrong');
          });
          loesung = opts.filter(o => richtig.has(o.idx)).map(o => o.text).join(', ');
          gegeben = [...selected].map(n => opts[n].text).join(', ');
        }
        checked = true;
        results.push({ q, ok, loesung, gegeben });
        app.querySelector('#fb').innerHTML = `
          <div class="feedback ${ok ? 'ok' : 'bad'}">
            <strong>${ok ? '✓ Richtig!' : `✗ Leider falsch. Richtig ist: ${esc(loesung)}`}</strong>
            ${q.erklaerung ? `<div class="explain">${esc(q.erklaerung)}</div>` : ''}
          </div>`;
        checkBtn.textContent = i + 1 < order.length ? 'Weiter' : 'Auswertung';
        checkBtn.focus();
      });
    };

    const finish = () => {
      const richtig = results.filter(r => r.ok).length;
      const pct = Math.round((richtig / results.length) * 100);
      const falsch = results.filter(r => !r.ok).map(r => r.q);
      const msg = quiz.grenze
        ? (pct >= quiz.grenze ? `Bestanden (${pct} %, Grenze ${quiz.grenze} %) ✅` : `Nicht bestanden (${pct} %, Grenze ${quiz.grenze} %)`)
        : pct === 100 ? 'Perfekt! 🎉' : pct >= 80 ? 'Super gemacht! 👍' : pct >= 50 ? 'Gut, weiter üben! 💪' : 'Noch einmal probieren! 🙂';
      app.innerHTML = `
        <div class="progress"><div style="width:100%"></div></div>
        <div class="card center">
          <h1>${esc(quiz.titel || test.titel)}</h1>
          <div class="score">${richtig} / ${results.length}</div>
          <p>${msg}</p>
          <div class="actions" style="justify-content:center">
            ${falsch.length ? '<button class="btn" id="wrong">Falsche wiederholen</button>' : ''}
            <button class="btn secondary" id="again">Alle nochmal</button>
          </div>
          <div class="review" style="text-align:left">
            ${results.map(r => `<div class="${r.ok ? 'ok' : 'bad'}">${r.ok ? '✓' : '✗'} ${esc(r.q.frage)}
              ${r.ok ? '' : `<br><small>Deine Antwort: ${esc(r.gegeben)} · Richtig: ${esc(r.loesung)}</small>`}</div>`).join('')}
          </div>
        </div>`;
      app.querySelector('#again').onclick = () => run(quiz, test, quiz.fragen);
      const w = app.querySelector('#wrong');
      if (w) w.onclick = () => run(quiz, test, falsch);
    };

    show();
  }

  window.addEventListener('hashchange', route);
  route();
})();
