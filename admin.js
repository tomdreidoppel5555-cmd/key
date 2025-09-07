(() => {
  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  const cfg = (window.LAVI_CONFIG||{});
  let app, auth, db;
  try{
    app = firebase.initializeApp(cfg);
    auth = firebase.auth();
    db = firebase.firestore();
  }catch(e){
    alert('Firebase nicht konfiguriert. Trage deine Werte in firebase-config.js ein.');
  }

  const aEmail = document.getElementById('aEmail');
  const aPassword = document.getElementById('aPassword');
  const aLogin = document.getElementById('aLogin');
  const aGoogle = document.getElementById('aGoogle');
  const logoutBtn = document.getElementById('logoutBtn');

  const roleInfo = document.getElementById('roleInfo');
  const adminPanel = document.getElementById('adminPanel');
  const adminAlert = document.getElementById('adminAlert');

  function showAlert(text, ok=false){
    adminAlert.classList.remove('hidden');
    adminAlert.classList.toggle('ok', ok);
    adminAlert.classList.toggle('error', !ok);
    adminAlert.textContent = text;
  }

  async function ensureUserDoc(u){
    const ref = db.collection('users').doc(u.uid);
    await ref.set({ email: u.email||null, createdAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
    const snap = await ref.get();
    return snap.data();
  }

  function isAdmin(userDoc){
    return userDoc && userDoc.role === 'admin';
  }

  if (auth){
    auth.onAuthStateChanged(async u => {
      if (!u){ roleInfo.textContent = 'Nicht angemeldet.'; adminPanel.classList.add('hidden'); return; }
      const uDoc = await ensureUserDoc(u);
      roleInfo.innerHTML = 'Angemeldet als <b>'+(u.email||u.uid)+'</b> — Rolle: <b>'+(uDoc.role||'user')+'</b>';
      if (isAdmin(uDoc)){
        adminPanel.classList.remove('hidden');
        refreshStats();
        refreshKeys();
      } else {
        adminPanel.classList.add('hidden');
        showAlert('Kein Admin. Rolle muss auf "admin" gesetzt sein (users/{uid}.role).', false);
      }
    });
  }

  if (aLogin){
    aLogin.onclick = async () => {
      try { await auth.signInWithEmailAndPassword(aEmail.value, aPassword.value); }
      catch(e){ showAlert('Login fehlgeschlagen: '+e.message, false); }
    };
  }
  if (aGoogle){
    aGoogle.onclick = async () => {
      try { await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()); }
      catch(e){ showAlert('Google-Login fehlgeschlagen: '+e.message, false); }
    };
  }
  if (logoutBtn){
    logoutBtn.onclick = () => auth.signOut();
  }

  // Create keys
  const qtyEl = document.getElementById('qty');
  const planEl = document.getElementById('plan');
  const daysEl = document.getElementById('days');
  const createBtn = document.getElementById('createKeys');
  const createMsg = document.getElementById('createMsg');

  function randChunk(n){ const s='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let r=''; for(let i=0;i<n;i++) r+= s[Math.floor(Math.random()*s.length)]; return r; }
  function makeCode(){ return [randChunk(4),randChunk(4),randChunk(4),randChunk(4)].join('-'); }

  if (createBtn){
    createBtn.onclick = async () => {
      const qty = Math.max(1, Math.min(1000, parseInt(qtyEl.value||'1',10)));
      const plan = (planEl.value||'basic').toLowerCase();
      const durationDays = Math.max(1, Math.min(3650, parseInt(daysEl.value||'30',10)));
      const now = firebase.firestore.FieldValue.serverTimestamp();
      const batch = db.batch();
      const keysCol = db.collection('keys');
      const createdBy = auth.currentUser?.uid || null;
      const codes = [];
      for (let i=0;i<qty;i++){
        const code = makeCode();
        const ref = keysCol.doc();
        batch.set(ref, { code, status:'unused', plan, durationDays, createdAt: now, createdBy });
        codes.push(code);
      }
      try{
        await batch.commit();
        createMsg.textContent = 'Erstellt: ' + codes.slice(0,10).join(', ') + (codes.length>10?' …':''); // Kurzvorschau
      }catch(e){
        showAlert('Fehler beim Erstellen: '+e.message, false);
      }
    };
  }

  // List & search
  const keysTable = document.getElementById('keysTable');
  const refreshBtn = document.getElementById('refreshKeys');
  const searchEl = document.getElementById('search');

  async function refreshKeys(){
    let q = db.collection('keys').orderBy('createdAt','desc').limit(200);
    const search = (searchEl.value||'').trim().toUpperCase();
    const snap = await q.get();
    const rows = [['Code','Status','Plan','Tage','Erstellt','Aktion']];
    snap.forEach(d => {
      const x = d.data();
      if (search && !(String(x.code).toUpperCase().includes(search) || String(x.status).toUpperCase().includes(search))) return;
      rows.push([
        x.code, x.status, x.plan||'', x.durationDays||'', x.createdAt?.toDate?.().toLocaleString?.()||'—',
        `<button data-id="${d.id}" class="mini danger">Löschen</button>`
      ]);
    });
    keysTable.innerHTML = toTable(rows);
    keysTable.querySelectorAll('button.mini.danger').forEach(btn => {
      btn.onclick = async (e) => {
        const id = e.target.getAttribute('data-id');
        if (!confirm('Key wirklich löschen?')) return;
        try { await db.collection('keys').doc(id).delete(); refreshKeys(); }
        catch(err){ showAlert('Löschen fehlgeschlagen: '+err.message, false); }
      };
    });
  }

  function toTable(rows){
    const head = rows[0];
    const body = rows.slice(1);
    return `<table><thead><tr>${head.map(h=>`<th>${h}</th>`).join('')}</tr></thead>
            <tbody>${body.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }

  if (refreshBtn){ refreshBtn.onclick = refreshKeys; }

  async function refreshStats(){
    const keysSnap = await db.collection('keys').get();
    const total = keysSnap.size;
    let used = 0; keysSnap.forEach(d => { if (d.data().status==='used') used++; });
    const usersSnap = await db.collection('users').get();
    const redeemsSnap = await db.collection('redeems').get();
    const stats = document.getElementById('stats');
    stats.innerHTML = `
      <li><span>Keys gesamt</span><b>${total}</b></li>
      <li><span>Keys benutzt</span><b>${used}</b></li>
      <li><span>Benutzer</span><b>${usersSnap.size}</b></li>
      <li><span>Einlösungen</span><b>${redeemsSnap.size}</b></li>
    `;
  }

})();