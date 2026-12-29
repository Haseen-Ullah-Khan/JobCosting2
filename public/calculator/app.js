(() => {
  'use strict';
  const STORE = 'jobcosting2.data.v1';
  const localISO = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const today = localISO(new Date());
  const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return localISO(d); };
  const demo = {
    currency: 'USD', demo: true,
    jobs: [
      {id:'job-1',name:'Oak Street Kitchen',customer:'The Parker Residence',status:'active',price:28400,budget:17200,startDate:day(-24),dueDate:day(12),notes:'Full kitchen renovation, cabinetry and island.'},
      {id:'job-2',name:'Riverside Office Fit-out',customer:'Riverside Dental Group',status:'active',price:41600,budget:26800,startDate:day(-17),dueDate:day(25),notes:'Reception desk, treatment rooms, flooring.'},
      {id:'job-3',name:'Maple Deck & Pergola',customer:'Jordan Lee',status:'active',price:12800,budget:7900,startDate:day(-10),dueDate:day(9),notes:'Composite deck and cedar pergola.'},
      {id:'job-4',name:'Cedar Lane Bathroom',customer:'The Howard Family',status:'completed',price:18600,budget:11200,startDate:day(-64),dueDate:day(-8),notes:'Primary bathroom remodel.'},
      {id:'job-5',name:'Workshop Electrical Upgrade',customer:'Morrow Fabrication',status:'quoted',price:9400,budget:5900,startDate:'',dueDate:day(40),notes:'Awaiting customer approval.'}
    ],
    costs: [
      {id:'cost-1',jobId:'job-1',category:'Materials',amount:4650,date:day(-19),description:'Cabinetry deposit',reference:'INV-1042'},
      {id:'cost-2',jobId:'job-1',category:'Labor',amount:2880,date:day(-13),description:'Carpentry crew · 48 hours',reference:'Week 1'},
      {id:'cost-3',jobId:'job-1',category:'Materials',amount:1240,date:day(-8),description:'Electrical and plumbing supplies',reference:'REC-551'},
      {id:'cost-4',jobId:'job-2',category:'Labor',amount:4200,date:day(-14),description:'Framing and drywall · 70 hours',reference:'Week 1'},
      {id:'cost-5',jobId:'job-2',category:'Materials',amount:3150,date:day(-9),description:'Framing lumber and board',reference:'INV-882'},
      {id:'cost-6',jobId:'job-2',category:'Subcontractor',amount:2600,date:day(-5),description:'HVAC rough-in',reference:'AC-211'},
      {id:'cost-7',jobId:'job-3',category:'Materials',amount:1980,date:day(-7),description:'Composite decking delivery',reference:'INV-122'},
      {id:'cost-8',jobId:'job-3',category:'Labor',amount:1120,date:day(-3),description:'Site preparation · 16 hours',reference:'Week 1'},
      {id:'cost-9',jobId:'job-4',category:'Materials',amount:5620,date:day(-42),description:'Tile, vanity and fixtures',reference:'INV-410'},
      {id:'cost-10',jobId:'job-4',category:'Labor',amount:4380,date:day(-31),description:'Installation crew · 73 hours',reference:'Final'}
    ]
  };
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let state;
  try { state = JSON.parse(localStorage.getItem(STORE)) || structuredClone(demo); } catch { state = structuredClone(demo); }
  if (!state.jobs || !state.costs) state = structuredClone(demo);
  state.currency ||= 'USD'; state.jobs ||= []; state.costs ||= [];
  const save = () => localStorage.setItem(STORE, JSON.stringify(state));
  if (!localStorage.getItem(STORE)) save();
  let view = 'overview', selectedJobId = null, searchText = '', statusFilter = 'all', jobSort = 'recent', entryReturnFocus = null;
  const formatMoney = value => new Intl.NumberFormat(undefined, {style:'currency',currency:state.currency,maximumFractionDigits:2}).format(Number(value)||0);
  const formatDate = value => value ? new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric'}).format(new Date(`${value}T12:00:00`)) : '—';
  const jobCosts = jobId => JobMath.totalCosts(state.costs, jobId);
  const jobById = id => state.jobs.find(j => j.id === id);
  const marginPct = job => JobMath.profitPercent(job, jobCosts(job.id));
  const statusLabel = status => ({active:'In progress',quoted:'Quote sent',completed:'Finished',archived:'Archived'}[status] || status);
  const pill = status => `<span class="status-pill status-${esc(status)}">${esc(statusLabel(status))}</span>`;
  const marginClass = job => { const profit = JobMath.estimatedProfit(job, jobCosts(job.id)); return profit < 0 ? 'margin-bad' : profit === 0 ? 'margin-warn' : 'margin-good'; };
  const categoryIcon = category => ({Labor:'◷',Materials:'▧',Subcontractor:'⌂',Equipment:'⚒',Travel:'↗',Other:'＋'}[category] || '＋');
  const empty = (title, description, action = '') => `<div class="empty-state"><strong>${title}</strong>${description}${action}</div>`;
  const pageHeading = (eyebrow,title,description,action='') => `<div class="page-heading"><div><span class="eyebrow">${eyebrow}</span><h1>${title}</h1><p>${description}</p></div>${action}</div>`;
  const stat = (label,value,caption,icon,extra='') => `<article class="stat-card"><div class="stat-top">${label}<span class="stat-icon">${icon}</span></div><div class="stat-value ${extra}">${value}</div><div class="stat-caption">${caption}</div></article>`;
  const sortedCosts = costs => [...costs].sort((a,b) => (b.date || '').localeCompare(a.date || ''));

  function renderOverview() {
    const active = state.jobs.filter(j => j.status === 'active');
    const activeCosts = active.reduce((sum,j) => sum + jobCosts(j.id),0);
    const activePrice = active.reduce((sum,j) => sum + Number(j.price||0),0);
    const activeBudget = active.reduce((sum,j) => sum + Number(j.budget||0),0);
    const activeMargin = active.reduce((sum, job) => sum + JobMath.estimatedProfit(job, jobCosts(job.id)), 0);
    const attention = active.map(j => ({job:j,spent:jobCosts(j.id),pct:Number(j.budget)>0?jobCosts(j.id)/Number(j.budget):0})).filter(x => x.pct >= .8 || (x.job.dueDate && x.job.dueDate < today)).sort((a,b)=>b.pct-a.pct).slice(0,4);
    const jobRows = active.slice().sort((a,b)=>(b.startDate||'').localeCompare(a.startDate||'')).slice(0,5).map(j=>`<tr><td><div class="job-name" data-detail="${esc(j.id)}">${esc(j.name)}</div><div class="job-customer">${esc(j.customer)}</div></td><td>${pill(j.status)}</td><td class="num">${formatMoney(j.budget)}</td><td class="num">${formatMoney(jobCosts(j.id))}</td><td class="num ${marginClass(j)}">${formatMoney(Number(j.price)-jobCosts(j.id))}</td></tr>`).join('');
    const attentionHtml = attention.length ? attention.map(x=>{const overdue=x.job.dueDate&&x.job.dueDate<today;return `<div class="attention-item"><div class="attention-dot ${x.pct>=1?'red':''}">${x.pct>=1?'!':'↗'}</div><div class="attention-copy"><strong>${esc(x.job.name)} ${x.pct>=1?'is over your limit':overdue?'is past its target date':`${Math.round(x.pct*100)}% of budget used`}</strong><small>${formatMoney(x.spent)} spent of ${formatMoney(x.job.budget)} budget${overdue?` · Due ${formatDate(x.job.dueDate)}`:''}</small></div><span class="attention-arrow">›</span></div>`;}).join('') : empty('All clear','No active jobs need attention right now.');
    const recent = sortedCosts(state.costs).slice(0,5);
    const activity = recent.length ? recent.map(c=>`<div class="activity-item"><div class="activity-icon">${categoryIcon(c.category)}</div><div class="activity-copy"><strong>${esc(c.description)}</strong> · ${esc((jobById(c.jobId)||{}).name||'Unknown job')}<br>${esc(c.category)} · ${formatDate(c.date)}</div><div class="activity-amount">${formatMoney(c.amount)}</div></div>`).join('') : empty('No costs recorded yet','Add your first job cost here.');
    return `${pageHeading('HOME','Keep your jobs on track','See what each job is bringing in and what it’s costing you.',`<button class="button button-primary" data-action="new-entry">＋ Add a job or cost</button>`)}
      ${state.demo?'<div class="demo-note">✳ &nbsp;Example jobs · Try adding a job or cost. Your changes save in this browser.</div>':''}
      <section class="stats-grid">${stat('Jobs in progress',active.length,'Work you’re doing now','▤')}${stat('Job prices',formatMoney(activePrice),'Total agreed price','◈')}${stat('Costs so far',formatMoney(activeCosts),`${formatMoney(activeBudget-activeCosts)} left in your cost limits`,'↗',activeCosts>activeBudget?'negative':'')}${stat('Estimated profit',formatMoney(activeMargin),'Before overhead and tax','⌁',activeMargin<0?'negative':'positive')}</section>
      <section class="content-grid"><div><article class="panel"><div class="panel-header"><div><div class="panel-title">Jobs in progress</div><div class="panel-subtitle">A live view of your work in progress</div></div><button class="text-button" data-view="jobs">See all jobs →</button></div><div class="table-wrap"><table class="data-table"><thead><tr><th>JOB / CUSTOMER</th><th>STATUS</th><th class="num">BUDGET</th><th class="num">COSTS SO FAR</th><th class="num">PROFIT</th></tr></thead><tbody>${jobRows || `<tr><td colspan="5">${empty('No active jobs','Create a job to see your work here.')}</td></tr>`}</tbody></table></div></article>
      <article class="panel activity-panel"><div class="panel-header"><div><div class="panel-title">Recent costs</div><div class="panel-subtitle">The latest costs logged across your jobs</div></div></div><div class="activity-list">${activity}</div></article></div>
      <article class="panel"><div class="panel-header"><div><div class="panel-title">Budget watch</div><div class="panel-subtitle">Jobs close to their planned cost limit</div></div><span class="stat-icon">⌁</span></div><div class="attention-list">${attentionHtml}</div></article></section>`;
  }

  function filteredJobs() {
    let jobs = state.jobs.filter(j => (statusFilter === 'all' || j.status === statusFilter) && (!searchText || `${j.name} ${j.customer}`.toLowerCase().includes(searchText.toLowerCase())));
    if (jobSort === 'recent') jobs.sort((a,b)=>(b.startDate||'').localeCompare(a.startDate||''));
    if (jobSort === 'name') jobs.sort((a,b)=>a.name.localeCompare(b.name));
    if (jobSort === 'budget') jobs.sort((a,b)=>Number(b.budget)-Number(a.budget));
    return jobs;
  }
  const downloadButtons=(scope,id='')=>`<div class="download-actions" aria-label="Download ${scope} receipt">${[['pdf','PDF'],['csv','CSV']].map(([format,label])=>`<button class="button button-download" data-action="download-receipt" data-format="${format}" ${id?`data-id="${esc(id)}"`:''} aria-label="Download ${scope} receipt as ${label}">↓ ${label}</button>`).join('')}</div>`;
  function renderJobs() {
    const jobs = filteredJobs();
    const cards = jobs.map(j=>{const profit=Number(j.price)-jobCosts(j.id);return `<article class="job-row-card"><div class="job-main"><h3 data-detail="${esc(j.id)}">${esc(j.name)}</h3><p>${esc(j.customer)} · ${pill(j.status)}</p></div><div class="job-metric"><span>JOB PRICE</span><strong>${formatMoney(j.price)}</strong></div><div class="job-metric"><span>COSTS SO FAR</span><strong>${formatMoney(jobCosts(j.id))}</strong></div><div class="job-metric"><span>${profit<0?'ESTIMATED LOSS':'ESTIMATED PROFIT'}</span><strong class="${marginClass(j)}">${formatMoney(profit)}</strong></div><div class="job-metric"><span>FINISH BY</span><strong>${formatDate(j.dueDate)}</strong></div><div class="job-actions"><button class="mini-icon" data-action="edit-job" data-id="${esc(j.id)}" aria-label="Edit ${esc(j.name)}" title="Edit job">✎</button>${j.status==='archived'?`<button class="mini-icon" data-action="restore-job" data-id="${esc(j.id)}" aria-label="Restore ${esc(j.name)}" title="Put job back">↶</button>`:`<button class="mini-icon" data-action="archive-job" data-id="${esc(j.id)}" aria-label="Archive ${esc(j.name)}" title="Archive job">▣</button>`}</div><div class="job-downloads">${[['pdf','PDF'],['csv','CSV']].map(([format,label])=>`<button class="button button-download" data-action="download-receipt" data-format="${format}" data-id="${esc(j.id)}" aria-label="Download ${esc(j.name)} receipt as ${label}">↓ ${label}</button>`).join('')}</div></article>`}).join('');
    return `${pageHeading('YOUR WORK','Jobs','Quotes, jobs in progress, and finished work.',`<div class="heading-actions">${downloadButtons('all jobs')}<button class="button button-primary" data-action="new-entry">＋ Add a job or cost</button></div>`)}<div class="toolbar"><div class="toolbar-left"><label class="search-field"><span>⌕</span><input class="control" id="job-search" placeholder="Find a job or customer" value="${esc(searchText)}" aria-label="Find a job or customer"></label></div><div class="toolbar-right"><div class="segmented" id="status-tabs">${[['all','All'],['active','In progress'],['quoted','Quotes'],['completed','Finished'],['archived','Archived']].map(([v,l])=>`<button data-status="${v}" class="${statusFilter===v?'active':''}">${l}</button>`).join('')}</div><select class="control" id="job-sort" aria-label="Sort jobs"><option value="recent" ${jobSort==='recent'?'selected':''}>Newest first</option><option value="name" ${jobSort==='name'?'selected':''}>Name</option><option value="budget" ${jobSort==='budget'?'selected':''}>Highest cost limit</option></select></div></div><div class="job-list">${cards || empty('No jobs found','Try a different search or use Add a job or cost above.')}</div>`;
  }

  function renderDetail() {
    const j=jobById(selectedJobId); if(!j){view='jobs';return renderJobs();}
    const costs=sortedCosts(state.costs.filter(c=>c.jobId===j.id)), spent=jobCosts(j.id), remaining=JobMath.remainingBudget(j,spent), gross=JobMath.estimatedProfit(j,spent), pct=Number(j.budget)?spent/Number(j.budget)*100:0;
    const categories=['Labor','Materials','Subcontractor','Equipment','Travel','Other'].map(cat=>({cat,total:costs.filter(c=>c.category===cat).reduce((s,c)=>s+Number(c.amount),0)})).filter(x=>x.total>0);
    const rows=costs.map(c=>`<tr><td><div class="cost-description">${esc(c.description)}</div><div class="cost-reference">${esc(c.reference||'')}</div></td><td>${esc(c.category)}</td><td>${formatDate(c.date)}</td><td class="num">${formatMoney(c.amount)}</td><td class="num"><button class="mini-icon" data-action="edit-cost" data-id="${esc(c.id)}" aria-label="Edit cost">✎</button> <button class="mini-icon" data-action="delete-cost" data-id="${esc(c.id)}" aria-label="Delete cost">×</button></td></tr>`).join('');
    return `<div class="detail-header"><button class="back-button" data-view="jobs" aria-label="Back to jobs">←</button><div class="detail-title"><h1>${esc(j.name)}</h1><p>${esc(j.customer)} &nbsp;·&nbsp; ${pill(j.status)} &nbsp;·&nbsp; Due ${formatDate(j.dueDate)}</p></div><div class="detail-actions"><button class="button button-secondary" data-action="edit-job" data-id="${esc(j.id)}"><span>✎ </span>Edit job</button><button class="button button-primary" data-action="add-cost" data-job="${esc(j.id)}"><span>＋ </span>Add job cost</button></div></div>
    <div class="receipt-toolbar"><div><strong>Job receipt</strong><span>Download a branded copy of this job and its costs.</span></div>${downloadButtons('this job',j.id)}</div>
    ${j.notes?`<p class="detail-note">${esc(j.notes)}</p>`:''}<section class="detail-stats">${stat('Price for the job',formatMoney(j.price),'Agreed price','◈')}${stat('Planned cost limit',formatMoney(j.budget),'What you plan to spend','▤')}${stat('Costs so far',formatMoney(spent),remaining>=0?`${formatMoney(remaining)} left in your cost limits`:`${formatMoney(Math.abs(remaining))} over your limit`,'↗',remaining<0?'negative':'')}${stat(gross<0?'Estimated loss':'Estimated profit',formatMoney(gross),marginPct(j)===null?'Add a job price to see this':'Before overhead and tax','⌁',gross<0?'negative':'positive')}</section>
    <section class="content-grid"><div><article class="panel"><div class="panel-header"><div><div class="panel-title">Costs for this job</div><div class="panel-subtitle">${costs.length} recorded ${costs.length===1?'entry':'entries'}</div></div></div><div class="table-wrap"><table class="data-table"><thead><tr><th>WHAT IT WAS FOR</th><th>TYPE</th><th>DATE</th><th class="num">COST</th><th></th></tr></thead><tbody>${rows||`<tr><td colspan="5">${empty('No costs recorded','Add labor, materials, or other direct costs.')}</td></tr>`}</tbody></table></div></article></div>
    <div><article class="panel"><div class="panel-header"><div><div class="panel-title">Cost limit</div><div class="panel-subtitle">Costs so far compared with cost budget</div></div></div><div class="progress-area"><div class="progress-head"><span>${formatMoney(spent)} spent</span><strong>${Math.round(pct)}%</strong></div><div class="progress-track"><div class="progress-fill ${pct>100?'over':''}" style="width:${Math.min(pct,100)}%"></div></div><div class="stat-caption">${remaining>=0?`${formatMoney(remaining)} remaining`:`${formatMoney(Math.abs(remaining))} over your limit`}</div></div></article>
    <article class="panel activity-panel"><div class="panel-header"><div><div class="panel-title">Cost breakdown</div><div class="panel-subtitle">Costs so far by category</div></div></div><div class="breakdown-list">${categories.length?categories.map(x=>`<div class="breakdown-row"><span>${esc(x.cat)}</span><span class="breakdown-bar"><i style="width:${spent?Math.max(2,x.total/spent*100):0}%"></i></span><strong>${formatMoney(x.total)}</strong></div>`).join(''):empty('No breakdown yet','Cost categories appear as you log entries.')}</div></article></div></section>`;
  }

  function renderReports() {
    const jobs=state.jobs.filter(j=>j.status!=='archived'), jobIds=new Set(jobs.map(job=>job.id)), costs=state.costs.filter(cost=>jobIds.has(cost.jobId)), actual=costs.reduce((sum,cost)=>sum+Number(cost.amount||0),0), quoted=jobs.reduce((sum,job)=>sum+Number(job.price||0),0);
    const cats=['Labor','Materials','Subcontractor','Equipment','Travel','Other'].map(cat=>({cat,total:costs.filter(cost=>cost.category===cat).reduce((sum,cost)=>sum+Number(cost.amount),0)})).filter(item=>item.total);
    const jobLines=jobs.slice().sort((a,b)=>jobCosts(b.id)-jobCosts(a.id)).map(j=>`<div class="report-line"><span>${esc(j.name)} <span class="job-customer">· ${esc(statusLabel(j.status))}</span></span><strong>${formatMoney(jobCosts(j.id))}</strong></div>`).join('');
    return `${pageHeading('PERFORMANCE','Reports','See what you spent and what each job brought in.',downloadButtons('all jobs'))}<section class="stats-grid">${stat('Job prices',formatMoney(quoted),'All non-archived jobs','◈')}${stat('Costs so far',formatMoney(actual),`${costs.length} cost entries`,'↗')}${stat('Estimated profit',formatMoney(quoted-actual),quoted?`${Math.round((quoted-actual)/quoted*100)}% across quoted jobs`:'No quoted value','⌁',quoted<actual?'negative':'positive')}${stat('Average job cost',formatMoney(jobs.length?actual/jobs.length:0),`${jobs.length} jobs included`,'▦')}</section><section class="report-grid"><article class="panel"><div class="panel-header"><div><div class="panel-title">Costs by category</div><div class="panel-subtitle">Costs for non-archived jobs · ${formatMoney(actual)} total</div></div></div><div class="report-list">${cats.length?cats.map(x=>`<div class="report-line"><span>${categoryIcon(x.cat)} &nbsp;${esc(x.cat)}</span><strong>${formatMoney(x.total)}</strong></div>`).join(''):empty('No cost data','Add costs to build your report.')}</div></article><article class="panel"><div class="panel-header"><div><div class="panel-title">Cost by job</div><div class="panel-subtitle">Highest actual cost first</div></div></div><div class="report-list">${jobLines||empty('No jobs yet','Create a job to get started.')}</div></article></section>`;
  }
  function renderSettings() {
    return `${pageHeading('PREFERENCES','Settings & backup','Choose your currency and manage your saved data.')}${state.demo?'<div class="demo-note">Example jobs are included. Clear them when you are ready to add your own.</div>':''}<section class="settings-grid"><article class="settings-card"><h2>Data backup</h2><p>Export a complete copy of your jobs and costs as a JSON file. Import a previous backup to restore it in this browser.</p><div class="settings-actions"><button class="button button-primary" data-action="export-json">↓ Export backup</button><button class="button button-secondary" data-action="import-json">↑ Import backup</button><input type="file" id="backup-file" accept="application/json,.json" hidden></div></article><article class="settings-card"><h2>Workspace preferences</h2><p>Choose the currency used to display all prices and costs. Changing currency updates formatting; it does not convert amounts.</p><div class="currency-row"><label for="currency-select">Display currency</label><select class="control" id="currency-select">${['USD','CAD','AUD','GBP','EUR','PKR'].map(c=>`<option value="${c}" ${state.currency===c?'selected':''}>${c}</option>`).join('')}</select></div></article><article class="settings-card"><h2>Example jobs</h2><p>Start fresh by removing the example jobs and costs. This cannot be undone, so export a backup first if you want to keep anything.</p><div class="settings-actions"><button class="button button-danger" data-action="clear-data">Clear all workspace data</button></div></article><article class="settings-card"><h2>About this version</h2><p>JobCosting2 MVP · Local-first single-user workspace. Your records stay in this browser and are not synced to a server or another device.</p><div class="settings-actions"><button class="button button-secondary" data-view="overview">Return to overview</button></div></article></section>`;
  }
  const viewTitles={overview:'Home',jobs:'Jobs',detail:'Job details',reports:'Reports',settings:'Settings & backup'};
  function render() {
    $('#page-content').innerHTML = view==='overview'?renderOverview():view==='jobs'?renderJobs():view==='detail'?renderDetail():view==='reports'?renderReports():renderSettings();
    $('#breadcrumb-current').textContent=view==='detail'?(jobById(selectedJobId)?.name||'Job details'):viewTitles[view];
    $$('.nav-link[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view||(view==='detail'&&b.dataset.view==='jobs')));
    $('#nav-job-count').textContent=state.jobs.filter(j=>j.status!=='archived').length;
    $('#today-label').textContent=new Intl.DateTimeFormat(undefined,{weekday:'short',month:'short',day:'numeric'}).format(new Date());
  }
  function go(next) { view=next; if(next!=='detail')selectedJobId=null; render(); setMobileNavigation(false); window.scrollTo(0,0); }
  function toast(message){const el=$('#toast');el.textContent=message;el.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('show'),2400);}
  function updateEntryForm() {
    const form=$('#entry-form'),mode=form.elements.entryMode.value,selected=form.elements.jobSelect.value;
    const isNew=selected==='new',editingJob=mode==='edit-job',showJobFields=isNew||editingJob;
    $('#job-fields').hidden=!showJobFields;
    $('#job-picker').hidden=editingJob;
    $$('[data-job-field]',form).forEach(field=>field.disabled=!showJobFields);
    const jobSelect=form.elements.jobSelect;
    jobSelect.disabled=editingJob;
    form.elements.jobId.value=editingJob?form.elements.editingJobId.value:(isNew?'':selected);
    $('#entry-dialog-title').textContent=mode==='edit-job'?'Edit job':mode==='edit-cost'?'Edit cost':isNew?'Add a job & cost':'Add a job cost';
    $('#job-picker-label').textContent='Choose a job or create one';
    $('#cost-step').textContent=showJobFields?'2':'1';
    $('#cost-section-title').innerHTML=mode==='edit-cost'?'Update this cost':!isNew&&!editingJob?'Add a cost to this job':'Add a cost now <span>(optional)</span>';
    $('#entry-submit').textContent=mode==='edit-job'?'Save changes':mode==='edit-cost'?'Save cost':isNew?'Save job & cost':'Save cost';
    refreshEstimate();
  }
  function refreshEstimate() {
    const form=$('#entry-form'),mode=form.elements.entryMode.value,selected=form.elements.jobSelect.value;
    const isNew=selected==='new',editingJob=mode==='edit-job';
    const jobId=editingJob?form.elements.editingJobId.value:(isNew?'':selected);
    const job=jobId?jobById(jobId):null;
    const price=Number(isNew||editingJob?form.elements.price.value:job?.price)||0;
    const previousCost=mode==='edit-cost'?Number(state.costs.find(c=>c.id===form.elements.editingCostId.value)?.amount)||0:0;
    const enteredCosts=$$('[data-cost-row]',form).reduce((sum,row)=>sum+Math.max(0,Number(row.querySelector('[data-cost-amount]').value)||0),0);
    const costs=Math.max(0,(job?jobCosts(job.id):0)-previousCost+enteredCosts);
    const profit=price-costs;
    $('#preview-costs').textContent=formatMoney(costs);
    $('#preview-label').textContent=profit<0?'Estimated loss':'Estimated profit';
    $('#preview-profit').textContent=formatMoney(profit);
    $('#live-estimate').classList.toggle('estimate-negative',profit<0);
    $('#live-estimate').classList.toggle('estimate-positive',profit>0);
    $('#preview-note').textContent=price?'Before overhead and tax':'Enter a job price to see your profit';
  }
  function appendCostRow(data={},editing=false) {
    const row=$('#cost-row-template').content.firstElementChild.cloneNode(true);
    row.dataset.costId=editing?(data.id||''):'';
    row.querySelector('[data-cost-category]').value=data.category||'Labor';
    row.querySelector('[data-cost-description]').value=data.description||'';
    row.querySelector('[data-cost-amount]').value=data.amount??'';
    row.querySelector('[data-cost-date]').value=data.date||today;
    row.querySelector('[data-cost-reference]').value=data.reference||'';
    if(editing)row.querySelector('[data-action="remove-cost-row"]').hidden=true;
    $('#cost-rows').append(row);
    return row;
  }
  function openEntry(mode='new-job',id=null,jobId=null) {
    entryReturnFocus=document.activeElement instanceof HTMLElement?document.activeElement:null;
    const form=$('#entry-form');form.reset();
    $('#cost-rows').innerHTML='';appendCostRow();
    const editingJob=mode==='edit-job'?jobById(id):null;
    const cost=mode==='edit-cost'?state.costs.find(c=>c.id===id):null;
    const targetJobId=editingJob?.id||cost?.jobId||jobId||null;
    const jobs=state.jobs.filter(job=>job.status!=='archived'||job.id===targetJobId);
    form.elements.entryMode.value=mode;
    form.elements.editingJobId.value=editingJob?.id||'';
    form.elements.editingCostId.value=cost?.id||'';
    form.elements.jobSelect.innerHTML=`<option value="new">＋ Create a new job</option>${jobs.map(job=>`<option value="${esc(job.id)}">${esc(job.name)} · ${esc(job.customer)}</option>`).join('')}`;
    if(targetJobId)form.elements.jobSelect.value=targetJobId;
    if(editingJob){
      for(const key of ['name','customer','status','price','budget','startDate','dueDate','notes'])form.elements[key].value=editingJob[key]??'';
    } else if(mode==='new-job'||(mode==='add-cost'&&!targetJobId)){
      form.elements.jobSelect.value='new';form.elements.status.value='active';form.elements.price.value='0';form.elements.budget.value='0';form.elements.startDate.value=today;
    }
    if(cost){$('#cost-rows').innerHTML='';appendCostRow(cost,true);}
    updateEntryForm();
    $('#entry-dialog').showModal();
    const firstField=$('#entry-dialog').querySelector('#job-picker select:not(:disabled), [data-job-field]:not(:disabled), [data-cost-category]:not(:disabled)');
    firstField?.focus();
  }
  const entryDialog=$('#entry-dialog');
  entryDialog.addEventListener('keydown',e=>{
    if(e.key!=='Tab')return;
    const focusable=[...entryDialog.querySelectorAll('button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(el=>!el.closest('[hidden]')&&el.getClientRects().length);
    if(!focusable.length)return;
    const first=focusable[0],last=focusable[focusable.length-1];
    if(!entryDialog.contains(document.activeElement)){e.preventDefault();first.focus();}
    else if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
  });
  entryDialog.addEventListener('close',()=>requestAnimationFrame(()=>{
    if(entryReturnFocus?.isConnected)entryReturnFocus.focus();
  }));
  document.addEventListener('click',e=>{
    const nav=e.target.closest('[data-view]');if(nav){go(nav.dataset.view);return;}
    const detail=e.target.closest('[data-detail]');if(detail){selectedJobId=detail.dataset.detail;view='detail';render();window.scrollTo(0,0);return;}
    const action=e.target.closest('[data-action]');if(!action)return;
    if(action.dataset.action==='add-cost-row'){appendCostRow();refreshEstimate();return;}
    if(action.dataset.action==='remove-cost-row'){
      const row=action.closest('[data-cost-row]'),rows=$$('[data-cost-row]',$('#cost-rows'));
      if(rows.length>1)row.remove();
      else {row.querySelector('[data-cost-category]').value='Labor';row.querySelector('[data-cost-description]').value='';row.querySelector('[data-cost-amount]').value='';row.querySelector('[data-cost-date]').value=today;row.querySelector('[data-cost-reference]').value='';}
      refreshEstimate();return;
    }
    const id=action.dataset.id;
    if(action.dataset.action==='new-entry'||action.dataset.action==='add-job')openEntry('new-job');
    if(action.dataset.action==='edit-job')openEntry('edit-job',id);
    if(action.dataset.action==='add-cost')openEntry('add-cost',null,action.dataset.job);
    if(action.dataset.action==='edit-cost')openEntry('edit-cost',id);
    if(action.dataset.action==='archive-job'&&confirm('Archive this job? You can restore it later.')){const job=jobById(id);if(job)job.status='archived';save();render();toast('Job archived.');}
    if(action.dataset.action==='restore-job'){const job=jobById(id);if(job)job.status='active';save();render();toast('Job restored to in progress.');}
    if(action.dataset.action==='delete-cost'&&confirm('Delete this cost entry?')){state.costs=state.costs.filter(c=>c.id!==id);save();render();toast('Cost entry deleted.');}
    if(action.dataset.action==='export-json')exportJson();
    if(action.dataset.action==='import-json')$('#backup-file').click();
    if(action.dataset.action==='clear-data'&&confirm('Permanently remove all jobs and costs from this browser?')){state={currency:state.currency,jobs:[],costs:[]};save();go('overview');toast('Workspace data cleared.');}
    if(action.dataset.action==='export-csv')exportCsv();
    if(action.dataset.action==='download-receipt'){
      const exporter=window.JobTrackExports?.[action.dataset.format];
      const ok=exporter?.(state.jobs,state.costs,state.currency,action.dataset.id||undefined);
      toast(ok?`${action.dataset.format.toUpperCase()} receipt downloaded.`:'Add a job before downloading a receipt.');
    }
  });
  $$('.nav-link[data-view]').forEach(b=>b.addEventListener('click',()=>go(b.dataset.view)));
  $$('[data-close]').forEach(b=>b.addEventListener('click',()=>$('#'+b.dataset.close).close()));
  $('#quick-cost-button').addEventListener('click',()=>openEntry('new-job'));
  const mobileMenu=$('#mobile-menu'),sidebar=$('#sidebar');
  const setMobileNavigation=open=>{sidebar.classList.toggle('open',open);mobileMenu.setAttribute('aria-expanded',String(open));mobileMenu.setAttribute('aria-label',open?'Close navigation':'Open navigation');};
  mobileMenu.addEventListener('click',()=>setMobileNavigation(!sidebar.classList.contains('open')));
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&sidebar.classList.contains('open')){setMobileNavigation(false);mobileMenu.focus();}});
  const entryForm=$('#entry-form');
  entryForm.addEventListener('input',refreshEstimate);
  entryForm.addEventListener('change',refreshEstimate);
  entryForm.elements.jobSelect.addEventListener('change',updateEntryForm);
  entryForm.addEventListener('submit',e=>{
    e.preventDefault();
    const d=Object.fromEntries(new FormData(entryForm)),mode=d.entryMode,editingJob=mode==='edit-job',editingCost=mode==='edit-cost';
    const isNew=!editingJob&&d.jobSelect==='new';
    const rows=$$('[data-cost-row]',entryForm).map(row=>({row,category:row.querySelector('[data-cost-category]').value,amountText:row.querySelector('[data-cost-amount]').value.trim(),description:row.querySelector('[data-cost-description]').value.trim(),date:row.querySelector('[data-cost-date]').value,reference:row.querySelector('[data-cost-reference]').value.trim()}));
    const costEntries=rows.filter(item=>item.amountText||item.description);
    if(costEntries.some(item=>Boolean(item.amountText)!==Boolean(item.description))){toast('Complete the type, description, and amount for each cost, or leave that row blank.');return;}
    const invalidAmount=costEntries.find(item=>!(Number(item.amountText)>0)||!Number.isFinite(Number(item.amountText)));
    if(invalidAmount){toast('Enter a cost amount greater than zero.');invalidAmount.row.querySelector('[data-cost-amount]').focus();return;}
    if((!isNew&&!editingJob||editingCost)&&costEntries.length===0){toast('Add at least one complete cost line.');return;}
    if(editingCost&&!costEntries.some(item=>item.row.dataset.costId)){toast('Complete the original cost line before saving.');return;}
    let targetJobId=editingJob?d.editingJobId:isNew?null:d.jobSelect;
    const jobData=isNew||editingJob?{name:d.name.trim(),customer:d.customer.trim(),status:d.status,price:Number(d.price)||0,budget:Number(d.budget)||0,startDate:d.startDate,dueDate:d.dueDate,notes:d.notes.trim()}:null;
    if(editingJob){Object.assign(jobById(targetJobId),jobData);}
    else if(isNew){targetJobId=crypto.randomUUID();state.jobs.push({id:targetJobId,...jobData});selectedJobId=targetJobId;view='detail';}
    for(const item of costEntries){
      const costData={jobId:targetJobId,category:item.category,amount:Number(item.amountText),date:item.date||today,description:item.description,reference:item.reference};
      if(item.row.dataset.costId)Object.assign(state.costs.find(cost=>cost.id===item.row.dataset.costId),costData);
      else state.costs.push({id:crypto.randomUUID(),...costData});
    }
    if(isNew||editingJob||costEntries.length)state.demo=false;
    save();$('#entry-dialog').close();render();
    toast(editingJob?'Job updated.':editingCost?`${costEntries.length} cost${costEntries.length===1?'':'s'} saved.`:isNew&&costEntries.length?`Job and ${costEntries.length} cost${costEntries.length===1?'':'s'} saved.`:isNew?'Job created.':`${costEntries.length} cost${costEntries.length===1?'':'s'} added to job.`);
  });
  $('#page-content').addEventListener('input',e=>{if(e.target.id==='job-search'){searchText=e.target.value;const pos=e.target.selectionStart;render();const next=$('#job-search');next.focus();next.setSelectionRange(pos,pos);}});
  $('#page-content').addEventListener('change',async e=>{
    if(e.target.id==='job-sort'){jobSort=e.target.value;render();}
    if(e.target.id==='currency-select'){state.currency=e.target.value;save();render();toast(`Currency display set to ${state.currency}.`);}
    if(e.target.id==='backup-file'){
      const file=e.target.files[0];e.target.value='';if(!file)return;
      try{const data=JSON.parse(await file.text());if(!Array.isArray(data.jobs)||!Array.isArray(data.costs)||!data.jobs.every(j=>j.id&&j.name)||!data.costs.every(c=>c.id&&c.jobId&&Number.isFinite(Number(c.amount))))throw new Error('The backup file does not contain valid jobs and costs.');if(!confirm(`Replace this workspace with ${data.jobs.length} jobs and ${data.costs.length} cost entries from the backup?`))return;state={currency:['USD','CAD','AUD','GBP','EUR','PKR'].includes(data.currency)?data.currency:'USD',jobs:data.jobs,costs:data.costs};save();go('overview');toast('Backup restored.');}catch(err){toast(err.message||'Could not read this backup file.');}
    }
  });
  $('#page-content').addEventListener('click',e=>{const tab=e.target.closest('[data-status]');if(tab){statusFilter=tab.dataset.status;render();}});
  function download(name,content,type){const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);}
  function exportJson(){download(`jobcosting2-backup-${today}.json`,JSON.stringify({...state,exportedAt:new Date().toISOString()},null,2),'application/json');toast('Backup downloaded.');}
  function exportCsv(){const rows=[['Job','Customer','Status','Price for the job','Budget','Costs so far','Estimated profit','Margin %','Start date','Due date']];state.jobs.forEach(j=>rows.push([j.name,j.customer,statusLabel(j.status),j.price,j.budget,jobCosts(j.id),Number(j.price)-jobCosts(j.id),marginPct(j)===null?'':Math.round(marginPct(j))+'%',j.startDate,j.dueDate]));const csv=rows.map(r=>r.map(v=>`"${String(v??'').replace(/"/g,'""')}"`).join(',')).join('\r\n');download(`jobcosting2-report-${today}.csv`,csv,'text/csv');toast('Report downloaded.');}
  render();
})();
