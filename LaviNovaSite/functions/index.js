const functions = require('firebase-functions');
const admin = require('firebase-admin');
const express = require('express');
const cors = require('cors');
const Stripe = require('stripe');

admin.initializeApp();
const db = admin.firestore();

// Stripe Secret Key via env: functions:config:set stripe.secret=sk_test_...
const stripe = new Stripe(process.env.STRIPE_SECRET || functions.config().stripe?.secret || '');

const app = express();
app.use(cors({ origin: true }));
app.use(express.json());

// Middleware: auth optional (for admin endpoints we will verify)
async function verifyAdmin(req, res, next){
  try{
    const idToken = (req.headers.authorization||'').replace('Bearer ','').trim();
    if (!idToken) return res.status(401).json({ error: 'No token' });
    const decoded = await admin.auth().verifyIdToken(idToken);
    const userDoc = await db.collection('users').doc(decoded.uid).get();
    if (!userDoc.exists || userDoc.data().role !== 'admin') return res.status(403).json({ error:'Not admin' });
    req.user = decoded;
    next();
  }catch(e){ res.status(401).json({ error: e.message }); }
}

// Admin: generate N keys server-side (optional hardened endpoint)
app.post('/admin/keys', verifyAdmin, async (req,res) => {
  const { qty=10, plan='basic', durationDays=30 } = req.body||{};
  const codes = [];
  const batch = db.batch();
  const now = admin.firestore.FieldValue.serverTimestamp();
  function randChunk(n){ const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let r=''; for(let i=0;i<n;i++) r+= chars[Math.floor(Math.random()*chars.length)]; return r;}
  function makeCode(){ return [randChunk(4),randChunk(4),randChunk(4),randChunk(4)].join('-'); }
  for (let i=0;i<Math.min(qty,1000);i++){
    const code = makeCode(); codes.push(code);
    const ref = db.collection('keys').doc();
    batch.set(ref, { code, status:'unused', plan, durationDays, createdAt: now, createdBy: req.user.uid });
  }
  await batch.commit();
  res.json({ ok:true, codes });
});

// Stripe Checkout Session (example for selling keys)
app.post('/checkout', async (req,res) => {
  try{
    if (!stripe) return res.status(500).json({ error:'Stripe not configured' });
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      line_items: [{
        price_data: {
          currency: 'eur',
          product_data: { name: 'LaviNova Key (30 Tage)' },
          unit_amount: 499 /* 4.99€ */
        },
        quantity: 1
      }],
      success_url: req.body.success_url || 'https://example.com/success',
      cancel_url: req.body.cancel_url || 'https://example.com/cancel'
    });
    res.json({ id: session.id, url: session.url });
  }catch(e){
    res.status(500).json({ error: e.message });
  }
});

// Stripe Webhook: upon successful payment, create a key
exports.stripeWebhook = functions.region('europe-west1').https.onRequest(async (req,res) => {
  const sig = req.headers['stripe-signature'];
  const whSecret = process.env.STRIPE_WH || functions.config().stripe?.wh || '';
  let event;
  try{
    event = stripe.webhooks.constructEvent(req.rawBody, sig, whSecret);
  }catch (e){
    console.error('Webhook signature verification failed.', e.message);
    return res.status(400).send(`Webhook Error: ${e.message}`);
  }
  if (event.type === 'checkout.session.completed'){
    const now = admin.firestore.FieldValue.serverTimestamp();
    function randChunk(n){ const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let r=''; for(let i=0;i<n;i++) r+= chars[Math.floor(Math.random()*chars.length)]; return r;}
    function makeCode(){ return [randChunk(4),randChunk(4),randChunk(4),randChunk(4)].join('-'); }
    await db.collection('keys').add({ code: makeCode(), status:'unused', plan:'basic', durationDays:30, createdAt: now, createdBy: 'stripe' });
  }
  res.json({ received: true });
});

exports.api = functions.region('europe-west1').https.onRequest(app);
