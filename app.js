const $ = (id)=>document.getElementById(id);
function esc(s){return String(s).replace(/[&<>\"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c]));}

// Stable display numbers. Folder names stay unchanged so existing links keep working.
const META = {
  'project-one':   { n: 1, title: 'Language of Love' },
  'project-two':   { n: 2, title: 'Code Sakura' },
  'project-three': { n: 3, title: 'Lily' },
  'project-four':  { n: 4, title: 'Love in 189 Languages' },
  'project-five':  { n: 5, title: 'Rose Bloom' }
};

async function init(){
  let data = { projects: [] };
  try { data = await (await fetch('./projects.json', { cache:'no-store' })).json(); } catch(e){}
  const projects = (data.projects || []).slice().sort((a,b) => {
    const na = (META[a.name] && META[a.name].n) || 99;
    const nb = (META[b.name] && META[b.name].n) || 99;
    return na - nb || a.name.localeCompare(b.name);
  });

  function number(p, i){ const m = META[p.name]; return String((m && m.n) || i + 1).padStart(2, '0'); }

  function render(q=''){
    const filtered = projects.filter(p => p.name.toLowerCase().includes(q.toLowerCase()));
    $('count').textContent = `${filtered.length} project(s)`;
    $('empty').style.display = filtered.length ? 'none' : 'block';
    $('list').innerHTML = filtered.map(p => {
      const n = number(p, projects.indexOf(p));
      const m = META[p.name];
      const title = (m && m.title) || p.name;
      const href = `./projects/${encodeURIComponent(p.name)}/${p.hasIndex ? 'index.html' : ''}`;
      const cover = p.cover
        ? `<img class="cover-img" src="./projects/${encodeURIComponent(p.name)}/${encodeURIComponent(p.cover)}" alt="${esc(title)} cover preview" loading="lazy" />`
        : `<span class="cover-num">✦</span>`;
      return `<a class="card" href="${href}"><div class="cover">${cover}<span class="cover-tag">${esc(title)}</span></div><div class="meta"><h2><span class="num-inline">${n}</span> ${esc(title)}</h2><p class="slug">${esc(p.name)}</p><p>${p.fileCount} file(s) · ${p.htmlCount} HTML</p><div class="tags"><span class="tag">${p.hasIndex?'index.html':'folder'}</span><span class="tag">GitHub Pages</span><span class="tag">zip / any file</span></div></div></a>`;
    }).join('');
  }

  $('search').addEventListener('input', e => render(e.target.value));
  render();

  try {
    const ref = document.referrer;
    const u = ref ? new URL(ref) : null;
    if (u && u.origin === location.origin && u.pathname.indexOf('/projects/') >= 0) {
      const back = $('backLink');
      back.href = ref;
      back.style.display = 'inline-block';
    }
  } catch(e){}
}
// Feedback form: opens a modal; sending opens a GitHub issue with the message prefilled.
const fbLink = $('fbLink');
const fbModal = $('fbModal');
function openFeedback(){ if (!fbModal) return; fbModal.style.display = 'flex'; const m = $('fbMsg'); if (m) { m.value = ''; m.focus(); } }
function closeFeedback(){ if (!fbModal) return; fbModal.style.display = 'none'; }
if (fbLink) fbLink.addEventListener('click', e => { e.preventDefault(); openFeedback(); });
if ($('fbCancel')) $('fbCancel').addEventListener('click', closeFeedback);
if ($('fbSend')) $('fbSend').addEventListener('click', () => {
  const msg = String($('fbMsg').value || '').trim();
  if (!msg) { alert('Please write a message first.'); return; }
  const name = String($('fbName').value || '').trim();
  const title = name ? 'Feedback: ' + name : 'Feedback';
  const body = (name ? name + ' — ' : '') + msg;
  const url = 'https://github.com/sb1446571-web/sb1446571-web.github.io/issues/new?title=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(body);
  window.open(url, '_blank');
  closeFeedback();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeFeedback(); });

init();
