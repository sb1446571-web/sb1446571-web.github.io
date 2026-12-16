const $ = (id)=>document.getElementById(id);
function esc(s){return String(s).replace(/[&<>\"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c]));}
async function init(){
  let data = { projects: [] };
  try { data = await (await fetch('./projects.json', { cache:'no-store' })).json(); } catch(e){}
  const projects = data.projects || [];
  function render(q=''){
    const filtered = projects.filter(p => p.name.toLowerCase().includes(q.toLowerCase()));
    $('count').textContent = `${filtered.length} টি প্রজেক্ট`;
    $('empty').style.display = filtered.length ? 'none' : 'block';
    $('list').innerHTML = filtered.map(p => {
      const href = `./projects/${encodeURIComponent(p.name)}/${p.hasIndex ? 'index.html' : ''}`;
      return `<a class="card" href="${href}"><div class="cover">✦</div><div class="meta"><h2>${esc(p.name)}</h2><p>${p.fileCount} টি ফাইল · ${p.htmlCount} টি HTML</p><div class="tags"><span class="tag">${p.hasIndex?'index.html':'folder'}</span><span class="tag">GitHub Pages</span><span class="tag">zip/javascript file সহ</span></div></div></a>`;
    }).join('');
  }
  $('search').addEventListener('input', e => render(e.target.value));
  render();
}
init();
