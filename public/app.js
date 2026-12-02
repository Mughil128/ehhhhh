const root=document.getElementById('root');let messagePollTimer = null;let state=null,tab='home';const $=s=>document.querySelector(s);const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function api(url,method='GET',body){const r=await fetch('/api'+url,{method,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||'Something went wrong.');return d}function toast(t){const el=$('#toast');el.textContent=t;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),2600)}function dateLabel(d){if(!d)return 'Date to be announced';return new Date(d+'T12:00:00').toLocaleDateString(undefined,{day:'numeric',month:'long',year:'numeric'})}function daysLeft(){const target=new Date((state.event.date||'2026-12-24')+'T23:59:59');return Math.max(0,Math.ceil((target-new Date())/86400000))}function countdown(){const ms=Math.max(0,new Date((state.event.date||'2026-12-24')+'T23:59:59')-new Date());const d=Math.floor(ms/86400000),h=Math.floor(ms/3600000)%24,m=Math.floor(ms/60000)%60;return `<div class="countdown"><div class="timebox"><strong>${d}</strong><span>Days</span></div><div class="timebox"><strong>${h}</strong><span>Hours</span></div><div class="timebox"><strong>${m}</strong><span>Minutes</span></div></div>`}
async function init(){try{const s=await api('/status');if(s.setupRequired){setupScreen();return}if(!s.loggedIn){loginScreen();return}if(s.mustChangePassword){changePasswordScreen();return}state=await api('/app');appScreen()}catch(e){root.innerHTML=`<div class="auth-wrap"><div class="auth-card"><h2>Something went wrong</h2><p>${esc(e.message)}</p><button class="btn" onclick="init()">Try again</button></div></div>`}}
function setupScreen(){root.innerHTML=`<div class="auth-wrap"><section class="auth-card"><div class="brand-mark">🎄</div><div class="eyebrow">The North Pole · First-time setup</div><h1>Set up your Secret Santa.</h1><p class="muted">Create the administrator account first. You will use it to add participants and manage the event.</p><form id="setupForm"><div class="field"><label>Event name</label><input name="eventName" value="Secret Santa 2026" required></div><div class="field"><label>Admin username</label><input name="username" placeholder="santaadmin" required autocomplete="username"></div><div class="field"><label>Admin password</label><input name="password" type="password" minlength="12" required autocomplete="new-password"></div><button class="btn full">Create admin account</button></form><p class="auth-foot">After setup, add each participant's name, username and temporary password. Share their credentials with them privately.</p></section></div>`;$('#setupForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);try{await api('/setup','POST',Object.fromEntries(f));await init()}catch(x){toast(x.message)}}}
function changePasswordScreen(){root.innerHTML=`<div class="auth-wrap"><section class="auth-card"><div class="brand-mark">🔐</div><div class="eyebrow">One-time security step</div><h1>Choose your password.</h1><p class="muted">Your administrator gave you a temporary password. Set a new password before accessing the event.</p><form id="changePasswordForm"><div class="field"><label>New password</label><input name="password" type="password" minlength="10" required autocomplete="new-password"></div><div class="field"><label>Confirm new password</label><input name="confirmPassword" type="password" minlength="10" required autocomplete="new-password"></div><button class="btn full">Save new password</button></form><p class="auth-foot">Use at least 10 characters. Do not share your password with anyone.</p></section></div>`;$('#changePasswordForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),password=f.get('password');if(password!==f.get('confirmPassword')){toast('The passwords do not match.');return}try{await api('/change-password','POST',{password});await init()}catch(x){toast(x.message)}}}
function loginScreen(){root.innerHTML=`<div class="auth-wrap"><section class="auth-card"><div class="brand-mark">🎁</div><div class="eyebrow">A little Christmas mystery</div><h1>Welcome to the<br>2026 ehhhhh's Secret Santa.</h1><p class="muted">(i was bored and wanted to do something)</p><form id="loginForm"><div class="field"><label>Username</label><input name="username" required autocomplete="username"></div><div class="field"><label>Password</label><input name="password" type="password" required autocomplete="current-password"></div><button class="btn full">Enter the North Pole</button></form><p class="auth-foot">use the login details i gave you gang</p></section></div>`;$('#loginForm').onsubmit=async e=>{e.preventDefault();try{await api('/login','POST',Object.fromEntries(new FormData(e.target)));await init()}catch(x){toast(x.message)}}}
function appScreen(){const u=state.user;root.innerHTML=`<div class="app-shell"><header class="topbar"><div class="brand"><div class="brand-icon">✳</div><div><div class="brand-name">ehhhhh's secret santa!!</div><div class="brand-sub">(plis appreciate the efforts i put)</div></div></div><div class="user-chip"><div class="avatar">${u.role==='admin'?'🧑‍🎄':esc(state.me?.avatar||'🎄')}</div><div class="user-label"><strong>${esc(u.role==='admin'?'Administrator':state.me?.name||u.name)}</strong><div class="small muted">${u.role==='admin'?'Event admin':'Participant'}</div></div><button class="btn ghost tiny" id="logout">Log out</button></div></header><nav class="nav">${[['home','⌂','Home'],['santa','🎁','My Santa'],['wishlist','♡','Wishlist'],['messages','✉','Messages'],['group','✳','The Group']].map(([id,ic,n])=>`<button data-tab="${id}" class="${tab===id?'active':''}">${ic} &nbsp;${n}</button>`).join('')}</nav><section id="home" class="page ${tab==='home'?'active':''}"></section><section id="santa" class="page ${tab==='santa'?'active':''}"></section><section id="wishlist" class="page ${tab==='wishlist'?'active':''}"></section><section id="messages" class="page ${tab==='messages'?'active':''}"></section><section id="group" class="page ${tab==='group'?'active':''}"></section><div class="footer">Made by MUGHIL with love 🫶 | as mentioned previously, i was bored</div></div>`;$('#logout').onclick=async()=>{await api('/logout','POST');state=null;tab='home';init()};document.querySelectorAll('[data-tab]').forEach(b => {
  b.onclick = () => switchTab(b.dataset.tab);
});
stopMessagePolling();
renderHome();renderSanta();renderWishlist();renderMessages();renderGroup()}
if (tab === 'messages') startMessagePolling();
function renderHome(){const el=$('#home'),admin=state.user.role==='admin';el.innerHTML=`<div class="hero"><div><div class="eyebrow">${esc(state.event.name)}</div><h1>🎉🎉</h1><p>${esc(state.event.description||'A little mystery, a lot of Christmas cheer.')}</p>${countdown()}<div class="small" style="margin-top:12px;color:#d8e2d9">Gift exchange · ${dateLabel(state.event.date)} &nbsp; · &nbsp; Budget ${esc(state.event.budget||'Not set')}</div></div><div class="hero-art">🎄</div></div><div class="grid"><div class="card span-8"><div class="eyebrow">Your Christmas dashboard</div><h2>${admin?'Welcome, Santa.':'Hello, '+esc(state.me?.name||'friend')+'.'}</h2><p class="muted">${admin?'Your event is ready to be set up. Add your participants and prepare the draw.':'Your Secret Santa event lives here. Check your wishlist, visit your messages and get into the festive spirit.'}</p><div class="grid" style="margin-top:15px"><div class="card span-6"><div class="small muted">Participants</div><div class="stat">${state.participants.length}</div></div><div class="card span-6"><div class="small muted">Secret Santa draw</div><div class="stat" style="font-size:22px">${state.drawDone?'Ready':'Not drawn yet'}</div></div></div></div><div class="card span-4"><div class="eyebrow">Coming up</div><h3>Christmas countdown</h3><div class="stat">${daysLeft()} days</div><p class="muted small">Until ${dateLabel(state.event.date)}. Let the festive planning begin.</p><button class="btn secondary full" onclick="switchTab('group')">Explore the group</button></div>${admin?adminPanel():`<div class="card span-6"><div class="eyebrow">Your Secret Santa</div><h3>${state.drawDone&&state.recipient?'Your assignment is waiting':'The mystery is brewing'}</h3><p class="muted small">${state.drawDone?'Your recipient and their wishlist are ready in My Santa.':'Your assignment will appear here after the admin completes the draw.'}</p><button class="btn secondary" onclick="switchTab('santa')">${state.drawDone?'See your recipient':'Visit My Santa'}</button></div><div class="card span-6"><div class="eyebrow">A little reminder</div><h3>Make your wishlist useful.</h3><p class="muted small">Add ideas, favourite things and things to avoid so your Santa has a few good clues.</p><button class="btn secondary" onclick="switchTab('wishlist')">Edit wishlist</button></div>`}</div>`;if(admin)bindAdminHome()}
function adminPanel(){return `<div class="card span-12 admin-panel"><div class="eyebrow">Admin controls</div><h3>Manage your Secret Santa event</h3><div class="two-col"><form id="addPerson"><div class="field"><label>Participant's name</label><input name="name" placeholder="e.g. Alex" required></div><div class="field"><label>Username</label><input name="username" placeholder="alex123" required></div><div class="field"><label>Temporary password (10+ characters)</label><input name="password" minlength="10" required></div><button class="btn">＋ Add participant</button></form><form id="eventForm"><div class="field"><label>Event name</label><input name="name" value="${esc(state.event.name)}" required></div><div class="field"><label>Gift exchange date</label><input name="date" type="date" value="${esc(state.event.date)}"></div><div class="field"><label>Gift budget</label><input name="budget" value="${esc(state.event.budget)}"></div><div class="field"><label>Welcome message</label><input name="description" value="${esc(state.event.description)}"></div><button class="btn secondary">Save event details</button></form></div><div class="divider"></div><div class="section-head"><div><h3>Participants and login details</h3><p class="muted small">Passwords are stored securely as hashes and cannot be viewed again. Share each password when you create the account.</p></div></div><div id="participantTable">${participantTable()}</div><div class="divider"></div><div class="row-actions"><button class="btn red" id="drawBtn">${state.drawDone?'Redraw Secret Santa':'Run Secret Santa draw'}</button><span class="small muted">${state.drawDone?'A draw has already been completed. Redrawing replaces all assignments.':'You need at least two participants.'}</span></div><div class="divider"></div><h3>Create a group poll</h3><form id="pollForm"><div class="field"><label>Question</label><input name="question" placeholder="Where should we have the Christmas party?" required></div><div class="field"><label>Options (separate with commas)</label><input name="options" placeholder="At home, Restaurant, Cafe" required></div><button class="btn secondary">Create poll</button></form><div class="divider"></div><h3>Add a group challenge</h3><form id="challengeForm"><div class="field"><label>Challenge title</label><input name="title" required></div><div class="field"><label>Description</label><input name="description" required></div><button class="btn secondary">Add challenge</button></form></div>`}
function participantTable(){if(!state.participants.length)return '<div class="empty">No participants yet. Add the first person using the form above.</div>';return `<div class="table-wrap"><table><thead><tr><th>Participant</th><th>Username</th><th>Account</th><th>Actions</th></tr></thead><tbody>${state.participants.map(p=>`<tr><td>${esc(p.avatar)} ${esc(p.name)}</td><td>${esc(p.username)}</td><td><span class="pill">Created</span></td><td><div class="row-actions"><button class="btn ghost tiny" onclick="resetPassword('${p.id}')">Reset password</button><button class="btn ghost tiny" onclick="removePerson('${p.id}')">Remove</button></div></td></tr>`).join('')}</tbody></table></div>`}
function bindAdminHome(){$('#addPerson').onsubmit=async e=>{e.preventDefault();try{const d=await api('/admin/participants','POST',Object.fromEntries(new FormData(e.target)));toast(`Account created for ${d.participant.name}. Share the login details now.`);await refresh();tab='home'}catch(x){toast(x.message)}};$('#eventForm').onsubmit=async e=>{e.preventDefault();try{await api('/admin/event','PUT',Object.fromEntries(new FormData(e.target)));toast('Event details saved.');await refresh()}catch(x){toast(x.message)}};$('#drawBtn').onclick=async()=>{if(!confirm(state.drawDone?'This will replace every existing assignment. Continue?':'Run the Secret Santa draw now? Participants will be able to see their assignments.'))return;try{await api('/admin/draw','POST',{});toast('Secret Santa draw completed.');await refresh()}catch(x){toast(x.message)}};$('#pollForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);try{await api('/admin/polls','POST',{question:f.get('question'),options:f.get('options').split(',').map(x=>x.trim())});toast('Poll created.');await refresh()}catch(x){toast(x.message)}};$('#challengeForm').onsubmit=async e=>{e.preventDefault();try{await api('/admin/challenges','POST',Object.fromEntries(new FormData(e.target)));toast('Challenge added.');await refresh()}catch(x){toast(x.message)}}}
async function resetPassword(id){const p=prompt('Enter a temporary password (at least 10 characters).');if(!p)return;try{await api('/admin/reset-password/'+id,'POST',{password:p});toast('Password reset. Share the new password securely.')}catch(e){toast(e.message)}}async function removePerson(id){if(!confirm('Remove this participant? Their assignment and messages will also be removed.'))return;try{await api('/admin/participants/'+id,'DELETE');await refresh();toast('Participant removed.')}catch(e){toast(e.message)}}
function renderSanta(){const el=$('#santa');if(state.user.role==='admin'){el.innerHTML=`<div class="section-head"><div><div class="eyebrow">My Santa</div><h2>Administrator view</h2><p class="muted">You manage the draw but do not receive a participant assignment.</p></div></div><div class="empty">${state.drawDone?'The draw is complete. Each participant can sign in to see their own recipient.':'Run the draw from the Home page once everyone has been added.'}</div>`;return}el.innerHTML=`<div class="section-head"><div><div class="eyebrow">The big reveal</div><h2>The gift recipient 😈</h2><p class="muted">Your assignment is private. Keep it under wraps.</p></div></div>${!state.drawDone?`<div class="empty"><div class="gift">🎁</div><h3>The mystery is still being wrapped.</h3>Your Secret Santa assignment will appear here after the admin runs the draw.</div>`:!state.recipient?'<div class="empty">Your assignment is not available. Please contact the event admin.</div>':`<div class="assignment"><div class="gift">🎁</div><div class="eyebrow">You are gifting</div><div class="recipient">${esc(state.recipient.name)}</div><p class="muted small">${esc(state.recipient.bio||'A fellow member of the Secret Santa Club.')}</p><span class="pill">Your secret recipient</span></div><div class="grid"><div class="card span-6"><div class="eyebrow">A little about them</div><h3>${esc(state.recipient.avatar)} ${esc(state.recipient.name)}</h3><p class="muted">${esc(state.recipient.bio||'They have not added a bio yet.')}</p><p><strong>Favourite things:</strong><br>${esc(state.recipient.favouriteThings||'Not shared yet.')}</p></div><div class="card span-6"><div class="eyebrow">Their wishlist</div>${wishlistDisplay(state.recipient.wishlist)}<button class="btn secondary" onclick="switchTab('messages')">Send an anonymous message</button></div></div>`}`}
function wishlistDisplay(w){if(!w)return '<p class="muted small">No wishlist yet.</p>';return `${w.ideas?.length?`<ul>${w.ideas.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'<p class="muted small">No specific gift ideas added yet.</p>'}<p class="small"><strong>Likes:</strong> ${esc(w.likes||'Not specified')}</p><p class="small"><strong>Please avoid:</strong> ${esc(w.dislikes||'Not specified')}</p><p class="small"><strong>Other notes:</strong> ${esc(w.notes||'None')}</p>`}
function renderWishlist(){const el=$('#wishlist');if(state.user.role==='admin'){el.innerHTML=`<div class="section-head"><div><div class="eyebrow">Wishlists</div><h2>Participant wishlists</h2><p class="muted">Participants manage their own wishlists from their accounts.</p></div></div><div class="empty">Sign in using a participant account to create and edit a wishlist.</div>`;return}const w=state.me.wishlist||{ideas:[],likes:'',dislikes:'',notes:''};el.innerHTML=`<div class="section-head"><div><div class="eyebrow">Your gift guide</div><h2>My wishlist</h2><p class="muted">Give your Secret Santa a few clues. You can update this anytime.</p></div></div><form id="wishlistForm" class="card"><div class="field"><label>Gift ideas (one per line, up to 10)</label><textarea name="ideas" placeholder="A book by my favourite author&#10;A desk accessory&#10;A board game">${esc((w.ideas||[]).join('\n'))}</textarea></div><div class="two-col"><div class="field"><label>Things I like</label><textarea name="likes" placeholder="Colours, hobbies, snacks, interests…">${esc(w.likes)}</textarea></div><div class="field"><label>Things to avoid</label><textarea name="dislikes" placeholder="Allergies, dislikes, things I already own…">${esc(w.dislikes)}</textarea></div></div><div class="field"><label>Other notes for my Santa</label><textarea name="notes" placeholder="Sizes, preferred styles, links or anything else…">${esc(w.notes)}</textarea></div><button class="btn">Save my wishlist</button></form>`;$('#wishlistForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);try{await api('/wishlist','PUT',{ideas:f.get('ideas').split('\n').map(x=>x.trim()).filter(Boolean),likes:f.get('likes'),dislikes:f.get('dislikes'),notes:f.get('notes')});toast('Wishlist saved.');await refresh()}catch(x){toast(x.message)}}}
async function pollMessages() {
  if (!state || state.user.role !== 'participant' || tab !== 'messages') {
    return;
  }

  try {
    const data = await api('/messages');

    state.messages = data.messages;

    document.querySelectorAll('[data-conversation-id]')
      .forEach(container => {
        const partnerId = container.dataset.conversationId;

        const conversation = state.messages.filter(
          m => m.partnerId === partnerId
        );

        container.innerHTML = conversation.length
          ? conversation.map(m => `
              <div class="message ${m.direction === 'sent' ? 'sent' : ''}">
                ${esc(m.text)}
                <small>
                  ${m.direction === 'sent' ? 'You' : 'Anonymous'}
                  · ${new Date(m.createdAt).toLocaleString()}
                </small>
              </div>
            `).join('')
          : `<div class="empty">No messages yet. Start the conversation!</div>`;
      });

  } catch (e) {
    console.error('Message polling failed:', e);
  }
}

function startMessagePolling() {
  stopMessagePolling();

  if (state?.user.role === 'participant' && tab === 'messages') {
    messagePollTimer = setInterval(pollMessages, 2000);
  }
}

function stopMessagePolling() {
  if (messagePollTimer) {
    clearInterval(messagePollTimer);
    messagePollTimer = null;
  }
}
function renderMessages() {
  const el = $('#messages');

  if (state.user.role === 'admin') {
    el.innerHTML = `
      <div class="section-head">
        <div>
          <div class="eyebrow">Santa's post</div>
          <h2>Messages</h2>
          <p class="muted">Private conversations between Secret Santa participants.</p>
        </div>
      </div>
      <div class="empty">
        The admin cannot read participant messages.
      </div>`;
    return;
  }

  const locked = !state.drawDone;

  el.innerHTML = `
    <div class="section-head">
      <div>
        <div class="eyebrow">Santa's inbox</div>
        <h2>Messages</h2>
        <p class="muted">
          Have a conversation with your gift recipient and your Secret Santa.
          All messages are anonymous.
        </p>
      </div>
    </div>

    ${locked
      ? `<div class="empty">Messages unlock after the Secret Santa draw.</div>`
      : (state.messageContacts || []).length
        ? `
          <div class="grid">
            ${state.messageContacts.map(contact => {
              const conversation = state.messages.filter(
                m => m.partnerId === contact.id
              );

              return `
                <div class="card span-6">
                  <div class="eyebrow">Private conversation</div>
                  <h3>${esc(contact.label)}</h3>

                  <div class="message-list" data-conversation-id="${esc(contact.id)}">
                    ${conversation.length
                      ? conversation.map(m => `
                        <div class="message ${m.direction === 'sent' ? 'sent' : ''}">
                          ${esc(m.text)}
                          <small>
                            ${m.direction === 'sent' ? 'You' : 'Anonymous'}
                            · ${new Date(m.createdAt).toLocaleString()}
                          </small>
                        </div>
                      `).join('')
                      : `<div class="empty">
                          No messages yet. Start the conversation!
                        </div>`
                    }
                  </div>

                  <form class="inline-form"
                        data-message-form
                        data-to-id="${esc(contact.id)}">
                    <input
                      class="inline-input"
                      name="text"
                      maxlength="500"
                      placeholder="Write a message..."
                      required>
                    <button class="btn">Send</button>
                  </form>

                  <p class="small muted">
                    Your identity is hidden from this person.
                  </p>
                </div>
              `;
            }).join('')}
          </div>
        `
        : `<div class="empty">
            Your conversations will appear here after the draw.
          </div>`
    }
  `;

  if (!locked) {
    el.querySelectorAll('[data-message-form]').forEach(form => {
      form.onsubmit = async e => {
        e.preventDefault();

        const text = new FormData(form).get('text');
        const toId = form.dataset.toId;

        try {
          await api('/messages', 'POST', { text, toId });
          toast('Message sent anonymously.');
          await refresh();
          tab = 'messages';
        } catch (x) {
          toast(x.message);
        }
      };
    });
  }
}
function renderGroup(){const el=$('#group');const admin=state.user.role==='admin';el.innerHTML=`<div class="section-head"><div><div class="eyebrow"></div><h2>The Group</h2><p class="muted">the ehhhhh gang</p></div><span class="pill">${state.participants.length} members</span></div><div class="profile-grid">${[...state.participants]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(p=>`<article class="profile-card"><div class="avatar">${esc(p.avatar||'🎄')}</div><strong>${esc(p.name)}</strong><p>${esc(p.bio||'Still writing their Christmas story…')}</p><div class="small muted">${esc(p.favouriteThings||'No favourites shared yet')}</div>${!admin&&state.me.id===p.id?'<span class="pill">Your profile</span>':''}</article>`).join('')||'<div class="empty">No participants have joined yet.</div>'}</div>${!admin?profileEditor():''}<div class="section-head"><div><div class="eyebrow">A little friendly competition</div><h2>Christmas challenges</h2></div></div><div class="grid">${state.challenges.filter(c=>c.active).map(c=>`<div class="card span-4"><div style="font-size:27px">⭐</div><h3>${esc(c.title)}</h3><p class="muted small">${esc(c.description)}</p></div>`).join('')||'<div class="empty span-12">No challenges added yet.</div>'}</div><div class="section-head"><div><div class="eyebrow">Make a group decision</div><h2>Group polls</h2><p class="muted">Vote on the details of your Christmas get-together.</p></div></div><div class="grid">${state.polls.map(p=>pollCard(p,admin)).join('')||'<div class="empty span-12">No polls yet. The admin can create one from the Home page.</div>'}</div>`;if(!admin)bindProfile();if(!admin)document.querySelectorAll('[data-vote]').forEach(b=>b.onclick=async()=>{try{await api('/polls/'+b.dataset.poll+'/vote','POST',{optionId:b.dataset.vote});toast('Your vote has been counted.');await refresh();tab='group'}catch(e){toast(e.message)}})}
function profileEditor(){const p=state.me;const emojis=['🎄','🎅','🦌','⛄','🍪','⭐','🎁','🧦','❄️','🕯️','🐻','🦊','🐧','🐸','🐱'];return `<div class="section-head"><div><div class="eyebrow">Make it yours</div><h2>Customise your profile</h2><p class="muted">Change your display name, avatar and a few details about yourself.</p></div></div><form id="profileForm" class="card"><div class="profile-edit"><div><div class="avatar" id="avatarPreview" style="width:72px;height:72px;font-size:36px">${esc(p.avatar)}</div><input type="hidden" name="avatar" id="avatarInput" value="${esc(p.avatar)}"><div class="emoji-picker" style="margin-top:10px">${emojis.map(e=>`<button type="button" class="${p.avatar===e?'selected':''}" data-emoji="${e}">${e}</button>`).join('')}</div></div><div><div class="field"><label>Display name</label><input name="name" value="${esc(p.name)}" required maxlength="50"></div><div class="field"><label>About me</label><textarea name="bio" maxlength="240" placeholder="A little about yourself…">${esc(p.bio)}</textarea></div><div class="field"><label>Favourite things</label><textarea name="favouriteThings" maxlength="240" placeholder="Hobbies, snacks, music, movies…">${esc(p.favouriteThings)}</textarea></div><button class="btn">Save profile</button></div></div></form>`}
function bindProfile(){document.querySelectorAll('[data-emoji]').forEach(b=>b.onclick=()=>{$('#avatarInput').value=b.dataset.emoji;$('#avatarPreview').textContent=b.dataset.emoji;document.querySelectorAll('[data-emoji]').forEach(x=>x.classList.toggle('selected',x===b))});$('#profileForm').onsubmit=async e=>{e.preventDefault();try{await api('/profile','POST',Object.fromEntries(new FormData(e.target)));toast('Profile updated.');await refresh();tab='group'}catch(x){toast(x.message)}}}
function pollCard(p,admin){const total=Object.keys(p.votes||{}).length;return `<div class="card span-6"><div class="eyebrow">Group poll · ${total} vote${total===1?'':'s'}</div><h3>${esc(p.question)}</h3>${p.options.map(o=>{const count=Object.values(p.votes||{}).filter(v=>v===o.id).length,percent=total?Math.round(count/total*100):0;return admin||p.myVote?`<div class="small" style="margin-top:12px">${esc(o.label)} <strong style="float:right">${percent}% (${count})</strong></div><div class="bar"><span style="width:${percent}%"></span></div>`:`<button class="poll-option" data-poll="${p.id}" data-vote="${o.id}"><span>◯</span>${esc(o.label)}</button>`}).join('')}${!admin&&p.myVote?`<p class="small muted">Your vote: ${esc(p.options.find(o=>o.id===p.myVote)?.label||'')}</p>`:''}</div>`}
async function refresh(){const oldTab=tab;state=await api('/app');appScreen();tab=oldTab;document.querySelectorAll('.nav button').forEach(x=>x.classList.toggle('active',x.dataset.tab===tab));document.querySelectorAll('.page').forEach(x=>x.classList.toggle('active',x.id===tab));}
function switchTab(t) {
  tab = t;

  document.querySelectorAll('.nav button').forEach(x =>
    x.classList.toggle('active', x.dataset.tab === t)
  );

  document.querySelectorAll('.page').forEach(x =>
    x.classList.toggle('active', x.id === t)
  );

  if (t === 'messages') {
    startMessagePolling();
    pollMessages();
  } else {
    stopMessagePolling();
  }
}
init();
