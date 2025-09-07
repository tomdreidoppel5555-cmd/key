(() => {
  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  const cfg = (window.LAVI_CONFIG||{});
  const setupAlert = document.getElementById('setupAlert');

  const isConfigured = cfg && cfg.apiKey && cfg.projectId;
  if (!isConfigured && setupAlert){
    setupAlert.classList.remove('hidden');
    setupAlert.classList.add('error','alert');
    setupAlert.textContent = 'Firebase ist noch nicht konfiguriert. Öffne firebase-config.js und trage deine Config ein.';
  }

  let app, auth, db;
  try{
    app = firebase.initializeApp(cfg);
    auth = firebase.auth();
    db = firebase.firestore();
  }catch(e){
    console.warn('Firebase not initialized (likely no config). Some features will not work.');
  }

  // Email/Pass
  const email = document.getElementById('email');
  const password = document.getElementById('password');
  const loginEmail = document.getElementById('loginEmail');
  const registerEmail = document.getElementById('registerEmail');
  const loginGoogle = document.getElementById('loginGoogle');
  const userInfo = document.getElementById('userInfo');

  function setUserInfo(u){
    if (!userInfo) return;
    if (u){
      userInfo.innerHTML = 'Angemeldet als <b>'+(u.email||u.uid)+'</b>';
    } else {
      userInfo.textContent = 'Nicht angemeldet';
    }
  }

  if (auth){
    auth.onAuthStateChanged(u => {
      setUserInfo(u);
      if (u){
        // ensure user doc exists
        const ref = db.collection('users').doc(u.uid);
        ref.set({ email: u.email||null, role: 'user', createdAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
      }
    });
  } else {
    setUserInfo(null);
  }

  if (loginEmail){
    loginEmail.onclick = async () => {
      try {
        await auth.signInWithEmailAndPassword(email.value, password.value);
      } catch (e) {
        alert('Login fehlgeschlagen: '+e.message);
      }
    };
  }
  if (registerEmail){
    registerEmail.onclick = async () => {
      try {
        await auth.createUserWithEmailAndPassword(email.value, password.value);
      } catch (e) {
        alert('Registrierung fehlgeschlagen: '+e.message);
      }
    };
  }
  if (loginGoogle){
    loginGoogle.onclick = async () => {
      try {
        const provider = new firebase.auth.GoogleAuthProvider();
        await auth.signInWithPopup(provider);
      } catch (e) {
        alert('Google-Login fehlgeschlagen: '+e.message);
      }
    };
  }

  // Redeem
  const redeemForm = document.getElementById('redeemForm');
  const keyInput = document.getElementById('keyInput');
  const redeemMsg = document.getElementById('redeemMsg');

  function showRedeemMsg(text, ok=false){
    redeemMsg.textContent = text;
    redeemMsg.classList.toggle('ok', ok);
  }

  if (redeemForm && db){
    redeemForm.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const code = keyInput.value.trim().toUpperCase();
      if (!code) return;
      try{
        // query key by code
        const snap = await db.collection('keys').where('code','==',code).limit(1).get();
        if (snap.empty) { showRedeemMsg('Key nicht gefunden.', false); return; }
        const doc = snap.docs[0]; const data = doc.data();
        if (data.status !== 'unused'){ showRedeemMsg('Key bereits benutzt / gesperrt.', false); return; }
        const uid = auth?.currentUser?.uid || null;

        await db.runTransaction(async (tx) => {
          const d = await tx.get(doc.ref);
          const cur = d.data();
          if (!cur || cur.status !== 'unused'){ throw new Error('Key bereits benutzt.'); }
          tx.update(doc.ref, {
            status: 'used',
            redeemedBy: uid,
            redeemedAt: firebase.firestore.FieldValue.serverTimestamp()
          });
          tx.set(db.collection('redeems').doc(), {
            keyRef: doc.ref,
            code: cur.code,
            user: uid,
            plan: cur.plan||null,
            durationDays: cur.durationDays||null,
            at: firebase.firestore.FieldValue.serverTimestamp()
          });
        });

        showRedeemMsg('Key erfolgreich eingelöst! Viel Spaß 🎉', true);
        keyInput.value = '';
      }catch(e){
        console.error(e);
        showRedeemMsg('Fehler: '+e.message, false);
      }
    });
  }
})();