require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const { createClient } = require('@supabase/supabase-js');
const crypto = require('crypto');
const path = require('path');

const app = express();
app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const JWT_SECRET = process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'local-development-secret-change-me');
const isProduction = process.env.NODE_ENV === 'production';
const COOKIE = 'santa_token';
const supabase = SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY
  ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
  : null;

function configError(res) {
  if (!supabase || !JWT_SECRET) return res.status(503).json({ error: 'Server is not configured. Add SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and JWT_SECRET to the deployment environment.' });
  return null;
}
function tokenFor(user) { return jwt.sign(user, JWT_SECRET, { expiresIn: '7d', issuer: 'secret-santa-club' }); }
function setAuthCookie(res, user) {
  res.cookie(COOKIE, tokenFor(user), { httpOnly: true, secure: isProduction, sameSite: 'lax', path: '/', maxAge: 7 * 24 * 60 * 60 * 1000 });
}
async function auth(req, res, next) {
  const token = req.cookies[COOKIE];
  if (!token) return res.status(401).json({ error: 'Please log in.' });
  try {
    req.user = jwt.verify(token, JWT_SECRET, { issuer: 'secret-santa-club' });
    if (req.user.role === 'participant' && req.path !== '/api/change-password') {
      const { data, error } = await supabase.from('participants').select('must_change_password').eq('id', req.user.id).maybeSingle();
      if (error) throw error;
      if (!data) return res.status(401).json({ error: 'Participant account not found.' });
      if (data.must_change_password) return res.status(403).json({ error: 'Please change your temporary password before continuing.', mustChangePassword: true });
    }
    next();
  } catch (e) {
    if (e.name === 'JsonWebTokenError' || e.name === 'TokenExpiredError') { res.clearCookie(COOKIE, { path: '/' }); return res.status(401).json({ error: 'Your session has expired. Please log in again.' }); }
    return fail(res, e);
  }
}
function admin(req, res, next) { if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Admin access required.' }); next(); }
function participant(req, res, next) { if (req.user?.role !== 'participant') return res.status(403).json({ error: 'Participant account required.' }); next(); }
function safeUser(p) { return { id: p.id, username: p.username, name: p.name, avatar: p.avatar || '🎄', bio: p.bio || '', favouriteThings: p.favourite_things || '', joinedAt: p.created_at }; }
function fail(res, error, status = 500) { console.error(error); return res.status(status).json({ error: status === 500 ? 'The request could not be completed. Check the server configuration and database schema.' : error }); }
async function getEvent() {
  const { data, error } = await supabase.from('event_settings').select('*').eq('id', 1).maybeSingle();
  if (error) throw error;
  if (data) return data;
  const initial = { id: 1, name: 'Secret Santa 2026', date: '2026-12-24', budget: '₹500–₹1000', description: 'A little mystery, a lot of Christmas cheer.', draw_done: false };
  const inserted = await supabase.from('event_settings').insert(initial).select().single();
  if (inserted.error) throw inserted.error;
  return inserted.data;
}
async function getParticipant(id) {
  const { data, error } = await supabase.from('participants').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

app.get('/api/status', async (req, res) => {
  if (configError(res)) return;
  try {
    const { data: adminRow, error } = await supabase.from('app_admin').select('id').eq('id', 1).maybeSingle();
    if (error) throw error;
    let user = null;
    try { if (req.cookies[COOKIE]) user = jwt.verify(req.cookies[COOKIE], JWT_SECRET, { issuer: 'secret-santa-club' }); } catch {}
    if (user?.role === 'participant') {
      const p = await getParticipant(user.id);
      if (!p) user = null;
      else user = { id: p.id, username: p.username, name: p.name, role: 'participant', mustChangePassword: !!p.must_change_password };
    }
    res.json({ setupRequired: !adminRow, loggedIn: !!user, user, mustChangePassword: !!user?.mustChangePassword });
  } catch (e) { fail(res, e); }
});

app.post('/api/setup', async (req, res) => {
  if (configError(res)) return;
  try {
    const username = String(req.body.username || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (!/^[a-z0-9._-]{3,24}$/.test(username) || password.length < 12) return fail(res, 'Use a 3–24 character username and an admin password of at least 12 characters.', 400);
    const password_hash = await bcrypt.hash(password, 12);
    const { error } = await supabase.from('app_admin').insert({ id: 1, username, password_hash });
    if (error) {
      if (error.code === '23505') return fail(res, 'Administrator setup has already been completed.', 409);
      throw error;
    }
    const eventName = String(req.body.eventName || 'Secret Santa 2026').trim().slice(0, 80);
    const eventSetup = await supabase.from('event_settings').upsert({ id: 1, name: eventName, date: '2026-12-24', budget: '₹500–₹1000', description: 'A little mystery, a lot of Christmas cheer.', draw_done: false });
    if (eventSetup.error) throw eventSetup.error;
    const user = { id: 'admin', username, name: 'Administrator', role: 'admin' };
    setAuthCookie(res, user); res.json({ ok: true, user });
  } catch (e) { fail(res, e); }
});

app.post('/api/login', async (req, res) => {
  if (configError(res)) return;
  try {
    const username = String(req.body.username || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const { data: a, error: ae } = await supabase.from('app_admin').select('*').eq('username', username).maybeSingle();
    if (ae) throw ae;
    if (a && await bcrypt.compare(password, a.password_hash)) {
      const user = { id: 'admin', username: a.username, name: 'Administrator', role: 'admin' };
      setAuthCookie(res, user); return res.json({ ok: true, user });
    }
    const { data: p, error } = await supabase.from('participants').select('*').eq('username', username).maybeSingle();
    if (error) throw error;
    if (!p || !await bcrypt.compare(password, p.password_hash)) return fail(res, 'Incorrect username or password.', 401);
    const user = { id: p.id, username: p.username, name: p.name, role: 'participant', mustChangePassword: !!p.must_change_password };
    setAuthCookie(res, user); res.json({ ok: true, user });
  } catch (e) { fail(res, e); }
});
app.post('/api/logout', (req, res) => { res.clearCookie(COOKIE, { httpOnly: true, secure: isProduction, sameSite: 'lax', path: '/' }); res.json({ ok: true }); });

app.post('/api/change-password', auth, participant, async (req, res) => {
  try {
    const password = String(req.body.password || '');
    if (password.length < 10) return fail(res, 'Choose a password with at least 10 characters.', 400);
    const password_hash = await bcrypt.hash(password, 12);
    const { error } = await supabase.from('participants').update({ password_hash, must_change_password: false }).eq('id', req.user.id);
    if (error) throw error;
    setAuthCookie(res, { id: req.user.id, username: req.user.username, name: req.user.name, role: 'participant', mustChangePassword: false });
    res.json({ ok: true });
  } catch (e) { fail(res, e); }
});

app.get('/api/app', auth, async (req, res) => {
  try {
    const [{ data: people, error: pe }, event, { data: polls, error: po }, { data: challenges, error: ce }] = await Promise.all([
      supabase.from('participants').select('*').order('created_at'), getEvent(),
      supabase.from('polls').select('*').order('created_at'), supabase.from('challenges').select('*').order('created_at')
    ]);
    if (pe || po || ce) throw pe || po || ce;
    const drawDone = !!event.draw_done;
    const me = req.user.role === 'participant' ? people.find(p => p.id === req.user.id) : null;

    let recipient = null, messages = [], messageContacts = [];

    if (me && drawDone) {
      const [
        { data: outgoing, error: outgoingError },
        { data: incoming, error: incomingError }
      ] = await Promise.all([
        supabase.from('assignments')
          .select('recipient_id')
          .eq('giver_id', me.id)
          .maybeSingle(),

        supabase.from('assignments')
          .select('giver_id')
          .eq('recipient_id', me.id)
          .maybeSingle()
      ]);

      if (outgoingError || incomingError) {
        throw outgoingError || incomingError;
      }

      const recipientId = outgoing?.recipient_id || null;
      const santaId = incoming?.giver_id || null;

      // Retrieve the person you are gifting.
      if (recipientId) {
        const rp = people.find(p => p.id === recipientId);

        if (rp) {
          const { username: _recipientUsername, ...recipientProfile } = safeUser(rp);

          recipient = {
            ...recipientProfile,
            wishlist: rp.wishlist || {
              ideas: [], likes: '', dislikes: '', notes: ''
            }
          };
        }
      }

      // Build the two permitted conversations.
      if (recipientId && santaId && recipientId === santaId) {
        messageContacts.push({
          id: recipientId,
          label: 'Your gift recipient / Secret Santa'
        });
      } else {
        if (recipientId) {
          messageContacts.push({
            id: recipientId,
            label: 'Your gift recipient'
          });
        }

        if (santaId) {
          messageContacts.push({
            id: santaId,
            label: 'Your Secret Santa'
          });
        }
      }

      // Retrieve messages exchanged with these two people.
      const partnerIds = [recipientId, santaId].filter(Boolean);

      if (partnerIds.length) {
        const { data: msgs, error: meErr } = await supabase
          .from('messages')
          .select('id,from_id,to_id,body,created_at')
          .or(`from_id.eq.${me.id},to_id.eq.${me.id}`)
          .order('created_at');

        if (meErr) throw meErr;

        messages = (msgs || [])
          .filter(m => {
            const otherId = m.from_id === me.id ? m.to_id : m.from_id;
            return partnerIds.includes(otherId);
          })
          .map(m => {
            const partnerId = m.from_id === me.id ? m.to_id : m.from_id;

            return {
              id: m.id,
              text: m.body,
              createdAt: m.created_at,
              direction: m.from_id === me.id ? 'sent' : 'received',
              partnerId
            };
          });
      }
    }

    const pollIds = (polls || []).map(p => p.id);
    let votes = [];
    if (pollIds.length) { const v = await supabase.from('poll_votes').select('*').in('poll_id', pollIds); if (v.error) throw v.error; votes = v.data || []; }
    const formattedPolls = (polls || []).map(p => {
      const pv = votes.filter(v => v.poll_id === p.id); const voteMap = {};
      pv.forEach(v => voteMap[v.participant_id] = v.option_id);
      return { id: p.id, question: p.question, options: p.options, votes: voteMap, myVote: me ? voteMap[me.id] || null : null };
    });
    res.json({ user: req.user, event: { name: event.name, date: event.date, budget: event.budget, description: event.description }, drawDone,
      me: me ? { ...safeUser(me), wishlist: me.wishlist || { ideas: [], likes: '', dislikes: '', notes: '' } } : null,
      recipient, messageContacts, participants: (people || []).map(p => { const u = safeUser(p); if (req.user.role === 'admin') return u; const { username, ...publicProfile } = u; return publicProfile; }), messages, polls: formattedPolls,      challenges: (challenges || []).map(c => ({ id: c.id, title: c.title, description: c.description, active: c.active })),
      adminData: req.user.role === 'admin' ? { participants: (people || []).map(safeUser) } : null
    });
  } catch (e) { fail(res, e); }
});

app.post('/api/admin/participants', auth, admin, async (req, res) => {
  try {
    const name = String(req.body.name || '').trim(), username = String(req.body.username || '').trim().toLowerCase(), password = String(req.body.password || '');
    if (!name || !/^[a-z0-9._-]{3,24}$/.test(username) || password.length < 10) return fail(res, 'Enter a name, a username (3–24 letters/numbers/._-), and a temporary password of at least 10 characters.', 400);
    const { data, error } = await supabase.from('participants').insert({ username, name: name.slice(0, 50), password_hash: await bcrypt.hash(password, 12), must_change_password: true, avatar: '🎄', bio: '', favourite_things: '', wishlist: { ideas: [], likes: '', dislikes: '', notes: '' } }).select('id,username,name,avatar,bio,favourite_things,created_at').single();
    if (error) { if (error.code === '23505') return fail(res, 'That username is already taken.', 409); throw error; }
    const reset = await supabase.from('assignments').delete().not('giver_id', 'is', null);
    if (reset.error) throw reset.error;
    const eventReset = await supabase.from('event_settings').upsert({ id: 1, draw_done: false });
    if (eventReset.error) throw eventReset.error;
    res.json({ ok: true, participant: safeUser(data) });
  } catch (e) { fail(res, e); }
});
app.delete('/api/admin/participants/:id', auth, admin, async (req, res) => {
  try {
    const { error } = await supabase.from('participants').delete().eq('id', req.params.id); if (error) throw error;
    const reset = await supabase.from('assignments').delete().not('giver_id', 'is', null); if (reset.error) throw reset.error;
    const eventReset = await supabase.from('event_settings').upsert({ id: 1, draw_done: false }); if (eventReset.error) throw eventReset.error;
    res.json({ ok: true });
  } catch (e) { fail(res, e); }
});
app.post('/api/admin/reset-password/:id', auth, admin, async (req, res) => {
  try { const password = String(req.body.password || ''); if (password.length < 8) return fail(res, 'Temporary password must be at least 10 characters.', 400);
    const { data, error } = await supabase.from('participants').update({ password_hash: await bcrypt.hash(password, 12), must_change_password: true }).eq('id', req.params.id).select('id').maybeSingle();
    if (error) throw error; if (!data) return fail(res, 'Participant not found.', 404); res.json({ ok: true }); }
  catch (e) { fail(res, e); }
});
app.put('/api/admin/event', auth, admin, async (req, res) => {
  try { const { data, error } = await supabase.from('event_settings').upsert({ id: 1, name: String(req.body.name || 'Secret Santa').slice(0, 80), date: req.body.date || null, budget: String(req.body.budget || '').slice(0, 60), description: String(req.body.description || '').slice(0, 240) }).select().single(); if (error) throw error; res.json({ ok: true, event: data }); }
  catch (e) { fail(res, e); }
});
app.post('/api/admin/draw', auth, admin, async (req, res) => {
  try {
    const { data: people, error } = await supabase.from('participants').select('id'); if (error) throw error;
    if (!people || people.length < 2) return fail(res, 'Add at least two participants before drawing.', 400);
    const shuffled = [...people];
    for (let i = shuffled.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]; }
    let finalOrder = shuffled;
    if (shuffled.some((p, i) => p.id === people[i].id)) {
      const offset = crypto.randomInt(1, people.length);
      finalOrder = people.map((_, i) => people[(i + offset) % people.length]);
    }
    const rows = people.map((p, i) => ({ giver_id: p.id, recipient_id: finalOrder[i].id }));
    const saved = await supabase.rpc('save_secret_santa_draw', { p_assignments: rows });
    if (saved.error) throw saved.error;
    res.json({ ok: true });
  } catch (e) { fail(res, e); }
});
app.post('/api/profile', auth, participant, async (req, res) => {
  try { const { name, avatar, bio, favouriteThings } = req.body;
    const { error } = await supabase.from('participants').update({ name: String(name || '').trim().slice(0, 50), avatar: String(avatar || '🎄').slice(0, 8), bio: String(bio || '').slice(0, 240), favourite_things: String(favouriteThings || '').slice(0, 240) }).eq('id', req.user.id);
    if (error) throw error; res.json({ ok: true }); }
  catch (e) { fail(res, e); }
});
app.put('/api/wishlist', auth, participant, async (req, res) => {
  try {
    const w = req.body;

    const wishlist = {
      ideas: Array.isArray(w.ideas)
        ? w.ideas.map(x => String(x)).filter(Boolean)
        : [],
      likes: String(w.likes || ''),
      dislikes: String(w.dislikes || ''),
      notes: String(w.notes || '')
    };

    const { error } = await supabase
      .from('participants')
      .update({ wishlist })
      .eq('id', req.user.id);

    if (error) throw error;
    res.json({ ok: true });
  } catch (e) {
    fail(res, e);
  }
});
app.get('/api/messages', auth, participant, async (req, res) => {
  try {
    const userId = req.user.id;

    const [
      { data: outgoing, error: outgoingError },
      { data: incoming, error: incomingError }
    ] = await Promise.all([
      supabase.from('assignments')
        .select('recipient_id')
        .eq('giver_id', userId)
        .maybeSingle(),

      supabase.from('assignments')
        .select('giver_id')
        .eq('recipient_id', userId)
        .maybeSingle()
    ]);

    if (outgoingError || incomingError) {
      throw outgoingError || incomingError;
    }

    const partnerIds = [
      outgoing?.recipient_id,
      incoming?.giver_id
    ].filter(Boolean);

    if (!partnerIds.length) {
      return res.json({ messages: [] });
    }

    const { data, error } = await supabase
      .from('messages')
      .select('id, from_id, to_id, body, created_at')
      .or(`from_id.eq.${userId},to_id.eq.${userId}`)
      .order('created_at');

    if (error) throw error;

    const messages = (data || [])
      .filter(m => {
        const otherId = m.from_id === userId
          ? m.to_id
          : m.from_id;

        return partnerIds.includes(otherId);
      })
      .map(m => ({
        id: m.id,
        text: m.body,
        createdAt: m.created_at,
        direction: m.from_id === userId ? 'sent' : 'received',
        partnerId: m.from_id === userId ? m.to_id : m.from_id
      }));

    res.json({ messages });
  } catch (e) {
    fail(res, e);
  }
});
app.post('/api/messages', auth, participant, async (req, res) => {
  try {
    const text = String(req.body.text || '').trim();
    const targetId = String(req.body.toId || '');

    if (!text || text.length > 500) {
      return fail(res, 'Message must be between 1 and 500 characters.', 400);
    }

    if (!targetId) {
      return fail(res, 'Choose a conversation first.', 400);
    }

    const [
      { data: outgoing, error: outgoingError },
      { data: incoming, error: incomingError }
    ] = await Promise.all([
      supabase.from('assignments')
        .select('recipient_id')
        .eq('giver_id', req.user.id)
        .maybeSingle(),

      supabase.from('assignments')
        .select('giver_id')
        .eq('recipient_id', req.user.id)
        .maybeSingle()
    ]);

    if (outgoingError || incomingError) {
      throw outgoingError || incomingError;
    }

    const allowedRecipients = new Set([
      outgoing?.recipient_id,
      incoming?.giver_id
    ].filter(Boolean));

    if (!allowedRecipients.has(targetId)) {
      return fail(res, 'You cannot message this participant.', 403);
    }

    const { error } = await supabase.from('messages').insert({
      from_id: req.user.id,
      to_id: targetId,
      body: text
    });

    if (error) throw error;

    res.json({ ok: true });
  } catch (e) {
    fail(res, e);
  }
});
app.post('/api/admin/polls', auth, admin, async (req, res) => {
  try { const question = String(req.body.question || '').trim(); const options = Array.isArray(req.body.options) ? req.body.options.map((x, i) => ({ id: String(i), label: String(x).trim().slice(0, 80) })).filter(x => x.label).slice(0, 6) : [];
    if (!question || options.length < 2) return fail(res, 'Add a question and at least two options.', 400);
    const { error } = await supabase.from('polls').insert({ question: question.slice(0, 160), options }); if (error) throw error; res.json({ ok: true }); }
  catch (e) { fail(res, e); }
});
app.post('/api/polls/:id/vote', auth, participant, async (req, res) => {
  try { const { data: poll, error: pe } = await supabase.from('polls').select('options').eq('id', req.params.id).maybeSingle(); if (pe) throw pe;
    if (!poll || !poll.options.some(o => o.id === String(req.body.optionId))) return fail(res, 'Poll or option not found.', 404);
    const { error } = await supabase.from('poll_votes').upsert({ poll_id: req.params.id, participant_id: req.user.id, option_id: String(req.body.optionId) }); if (error) throw error; res.json({ ok: true }); }
  catch (e) { fail(res, e); }
});
app.post('/api/admin/challenges', auth, admin, async (req, res) => {
  try { const title = String(req.body.title || '').trim(), description = String(req.body.description || '').trim(); if (!title || !description) return fail(res, 'Enter a challenge title and description.', 400);
    const { error } = await supabase.from('challenges').insert({ title: title.slice(0, 100), description: description.slice(0, 240), active: true }); if (error) throw error; res.json({ ok: true }); }
  catch (e) { fail(res, e); }
});
app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found.' }));

if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => console.log(`Secret Santa is running at http://localhost:${PORT}`));
}
module.exports = app;
