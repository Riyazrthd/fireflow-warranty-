// Shared FireFlow identity, customer entry and staff access.
function FireFlowBrand() {
    return <span className="ff-brand">
        <svg viewBox="0 0 38 44" width="32" height="38" fill="none" aria-hidden="true">
            <path fill="#ff602f" d="M22 1c3 11-8 14-4 23 3-2 7-7 8-12 17 16 8 30-7 31C4 43-4 27 9 14c-1 5 0 8 2 9C9 13 20 10 22 1Z"/>
            <path fill="#ffb245" d="M21 23c-1 6-10 7-9 14 1 8 14 8 15 0 1-5-2-10-6-14Z"/>
        </svg>FireFlow
    </span>;
}

function SupportForm({ tracker = false, query, change, submit, error }) {
    const [busy, setBusy] = useState(false);
    return <form className="ff-form" onSubmit={async event => {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        try { await submit(); } finally { setBusy(false); }
    }}>
        <label htmlFor="support-query">{tracker ? 'Ticket ID' : 'PO number or pump serial number'}</label>
        <div className="ff-control">
            <Icon name={tracker ? 'ticket' : 'search'} size={19}/>
            <input id="support-query" value={query} placeholder={tracker ? 'e.g. 2908-IW-1234' : 'Enter PO or serial number'}
                onChange={e => change(e.target.value)} required autoCapitalize="characters" spellCheck="false" enterKeyHint="search"/>
        </div>
        {error && <p className="ff-error" role="alert">{error}</p>}
        <button type="submit" className="ff-primary" disabled={busy}>
            {busy ? 'Searching…' : tracker ? 'Track ticket' : 'Find vehicle'} <Icon name="arrow-right" size={18}/>
        </button>
    </form>;
}

function StaffAccess({ onClose, onUnlocked }) {
    const [value, setValue] = useState('');
    const [reveal, setReveal] = useState(false);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const dialog = useRef(null);
    const attempt = useRef(0);
    useEffect(() => {
        const el = dialog.current;
        el.showModal();
        el.querySelector('input').focus();
        return () => { attempt.current++; el.close(); };
    }, []);
    async function check(code, explicit) {
        const current = ++attempt.current;
        if (!window.crypto?.subtle) {
            setError('Use the HTTPS portal or localhost to sign in on this device.');
            return;
        }
        setBusy(true);
        const role = await verifyPasswordLevel(code.trim());
        if (current !== attempt.current) return;
        setBusy(false);
        if (role) onUnlocked(role);
        else if (explicit) setError('That passcode didn’t match. Please try again.');
    }
    return ReactDOM.createPortal(
        <dialog className="ff-dialog" ref={dialog} aria-labelledby="staff-title" onCancel={onClose}
            onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="ff-dialog-body">
                <button aria-label="Close staff login" className="ff-icon ff-close" onClick={onClose}><Icon name="x"/></button>
                <div className="ff-lock"><Icon name="lock-keyhole" size={24}/></div>
                <h2 id="staff-title">Staff login</h2>
                <p>Use your FireFlow passcode to open your workspace.</p>
                <form className="ff-form" onSubmit={e => { e.preventDefault(); check(value, true); }}>
                    <label htmlFor="staff-code">Passcode</label>
                    <div className="ff-control">
                        <input id="staff-code" name="passcode" type={reveal ? 'text' : 'password'} autoComplete="current-password"
                            required inputMode="numeric" placeholder="Enter passcode" value={value} onChange={e => {
                                const next = e.target.value;
                                attempt.current++;
                                setValue(next); setError(''); setBusy(false);
                                if (next.trim().length >= 4) check(next, false);
                            }}/>
                        <button type="button" aria-label={reveal ? 'Hide passcode' : 'Show passcode'} className="ff-icon" onClick={() => setReveal(!reveal)}>
                            <Icon name={reveal ? 'eye-off' : 'eye'} size={19}/>
                        </button>
                    </div>
                    {error && <p className="ff-error" role="alert">{error}</p>}
                    <button className="ff-primary" type="submit" disabled={busy}>{busy ? 'Checking…' : 'Sign in'} <Icon name="arrow-right" size={18}/></button>
                </form>
            </div>
        </dialog>, document.body
    );
}



function isOverdue(c) {
    return c.status === 'Open' && (calculateLifeCount(c.dateReceived)>15 || !!c.delayReason);
}
function matchesCoverage(t, value) {
    if (value === 'All') return true;
    const group = warrantyGroup(t);
    return value === 'Active' ? group === 'Covered' || group === 'Expiring' : group === value;
}
function CrmCoverageSelect({filter,change}) {
    return <select className="ff-filter" aria-label="Warranty coverage" value={filter} onChange={e => change(e.target.value)}>
        {Object.entries({All:'All warranties', Active:'All active warranties',Covered:'Active over 60 days',Expiring:'Expiring in 60 days',Expired:'Expired',Unknown:'Dates missing'})
            .map(([id,label]) => <option key={id} value={id}>{label}</option>)}
    </select>;
}
function CrmPeriod({range,setRange}) {
    return <div className="ff-period"><span>Ticket reporting period</span>
        <select className="ff-filter" value={range} aria-label="Reporting period" onChange={e=>setRange(Number(e.target.value))}>
            {[3,6,12].map(n=><option key={n} value={n}>Last {n} months</option>)}
        </select>
    </div>;
}


// CRM navigation is shared by the administrator and management views.
// Data and actions are supplied by the existing role-specific screens.
const crmText = v => String(v ?? '').trim();
const crmNum = n => n.toLocaleString('en-IN');
const crmGroup = (a, key) => new Map(a.map(x => [x[key], x]));
function warrantyGroup(t) {
    if (!t.deliveryDate || !Number.isFinite(Date.parse(t.deliveryDate)) || !Number.isFinite(parseInt(t.warrantyMonths))) return 'Unknown';
    const days = calculateDaysRemaining(calculateWarrantyExpiry(t.deliveryDate, t.warrantyMonths));
    return days > 60 ? 'Covered' : days > 0 ? 'Expiring' : 'Expired';
}
function crmMetrics(trucks, customers, complaints, deliveries, capas) {
    const orgs = crmGroup(customers, 'id');
    const fleet = crmGroup(trucks, 'id');
    const warranty = {Covered: [], Expiring: [], Expired: [], Unknown: []};
    trucks.forEach(t => warranty[warrantyGroup(t)].push(t));
    const open = complaints.filter(c => c.status === 'Open');
    const resolved = complaints.filter(c => c.status === 'Resolved');
    const overdue = open.filter(isOverdue);
    const pending = deliveries.filter(d => d.status === 'Pending Approval');
    const actions = capas.filter(c => c.status !== 'Closed');
    return {orgs, fleet, warranty, open, resolved, overdue, pending, actions, trucks, customers, complaints};
}

function CrmSearch({data, go, close}) {
    const [query, setQuery] = useState('');
    const input = useRef(null);
    const dialog = useRef(null);
    useEffect(() => {
        const el = dialog.current;
        el.showModal(); input.current.focus();
        return () => el.close();
    }, []);
    const key = query.toLowerCase().trim();
    const matches = (...fields) => fields.some(v => crmText(v).toLowerCase().includes(key));
    const groups = [
        ['Customers', 'customers', 'users', data.customers.filter(c => matches(c.name,c.contactPerson,c.phone,c.address,c.email))
            .slice(0,5).map(c => [c.name, c.address || c.contactPerson, c.name || c.phone, c])],
        ['Fleet', 'trucks','truck', data.trucks.filter(t => matches(t.poNo,t.pumpSrNo,t.chassisNo,t.ocNo,t.costCenterNo,t.tenderType,data.orgs.get(t.customerId)?.name))
            .slice(0,5).map(t => [t.poNo || t.pumpSrNo || t.tenderType, [data.orgs.get(t.customerId)?.name,t.tenderType].filter(Boolean).join(' · '), t.poNo || t.pumpSrNo || t.tenderType,t])],
        ['Tickets', 'complaints','ticket', data.complaints.filter(c => matches(c.complaintId,c.category,c.description,data.orgs.get(data.fleet.get(c.truckId)?.customerId)?.name))
            .slice(0,5).map(c => [c.complaintId, [c.status,c.category,c.description].filter(Boolean).join(' · '), c.complaintId,c])]
    ];
    const pick = (group, item) => { close(); go(group[1], {q:item[2], record:item[3]}); };
    const first = groups.find(g => g[3].length);
    return <dialog className="ff-dialog ff-search-dialog" aria-label="Search FireFlow" ref={dialog} onCancel={close}
        onClick={e => { if (e.target === e.currentTarget) close(); }}>
        <div>
            <div className="ff-search-field"><Icon name="search"/><input type="search" ref={input} placeholder="Search customers, fleet and tickets" aria-label="Search records"
                value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && first) pick(first, first[3][0]); }}/>
                <button className="ff-icon" onClick={close} aria-label="Close search"><Icon name="x" size={18}/></button>
            </div>
            <div className="ff-results">
                {!first && <p className="ff-empty">No matching records</p>}
                {groups.map(g => g[3].length ? <section key={g[1]}><h3>{g[0]}</h3>
                    {g[3].map((r,i) => <button key={i} onClick={() => pick(g,r)}><Icon name={g[2]} size={17}/>
                        <span><b>{r[0] || 'Unnamed record'}</b><small>{r[1]}</small></span><Icon name="arrow-up-right" size={15}/></button>)}
                </section> : null)}
            </div>
        </div>
    </dialog>;
}

function CrmShell({children, tab, navigate, trucks, customers, complaints, deliveries, capas, feedbacks, sync, settings, exit,
    collapsed, toggle, drawer, setDrawer, create, pdf, setRange, range, manager = false, showTicket}) {
    const [menu, setMenu] = useState('');
    const main = useRef(null);
    const side = useRef(null);
    const toggleButton = useRef(null);
    const data = useMemo(() => crmMetrics(trucks, customers, complaints, deliveries, capas || []), [trucks,customers,complaints,deliveries,capas]);
    const go = (page, filter = {}) => {
        setDrawer(false); setMenu('');
        navigate(page,filter);
        main.current?.scrollTo(0,0);
    };
    const choose = name => setMenu(menu === name ? '' : name);
    const links = [
        ['Workspace', [
            ['dashboard','layout-dashboard','Dashboard'],
            ['customers','users','Customers & Assets'],
            ['trucks','truck','Fleet Inventory'],
            ['qr-requests','qr-code','QR Code Requests',data.pending.length],
            !manager && ['po-glance','files','PO at a Glance']
        ]],
        ['Service', [
            ['complaints','ticket','Complaints Desk',data.open.length],
            !manager && ['capa','clipboard-check','CAPA Quality Hub',data.actions.length],
            !manager && ['feedback','messages-square','Reviews & Feedback']
        ]],
        ['Reports', [
            ['analytics','chart-no-axes-combined','Analytics'],
            !manager && ['360','file-chart-column','360° Reports']
        ]]
    ];
    const title = links.flatMap(group => group[1]).find(v => v && v[0] === tab)?.[2] || 'Dashboard';
    const attention = [
        ['clock-3','Overdue tickets',data.overdue.length,'complaints',{status:'Overdue'},'coral'],
        ['calendar-clock','Expiring in 60 days',data.warranty.Expiring.length,'trucks',{warranty:'Expiring'},'amber'],
        ['qr-code','QR approvals',data.pending.length,'qr-requests',{pending:true},'blue'],
        !manager && ['clipboard-check','Open CAPAs',data.actions.length,'capa',{open:true},'teal']
    ].filter(Boolean);
    const role = manager ? 'Management' : 'Master admin';
    const status = sync.busy ? 'Syncing…' : sync.online && sync.time ? 'Synced' : 'Local data';
    useEffect(() => {
        main.current?.scrollTo(0,0);
        main.current?.focus({preventScroll:true});
    },[tab]);
    useEffect(() => {
        const keyDown = e => {
            if (document.querySelector('dialog[open], .modal-animate')) return;
            if (e.key === 'Escape') { setMenu(''); setDrawer(false); if (drawer) toggleButton.current?.focus(); }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setDrawer(false); setMenu('search'); }
        };
        const close = e => { if (!e.target.closest('.ff-popup, .ff-trigger, dialog') && menu !== 'search') setMenu(''); };
        document.addEventListener('keydown',keyDown);
        document.addEventListener('pointerdown',close);
        return () => { document.removeEventListener('keydown',keyDown); document.removeEventListener('pointerdown',close); };
    },[menu, drawer]);
    useEffect(() => {
        if (drawer) side.current?.querySelector('.ff-dismiss')?.focus();
        const desktop = matchMedia('(min-width: 1001px)');
        const hide = () => { if (desktop.matches) setDrawer(false); };
        desktop.addEventListener('change',hide);
        return () => desktop.removeEventListener('change',hide);
    },[drawer]);
    const account = <div className="ff-account">
        <img src="./logo.png" alt=""/><span><b>Indus Fire Safety</b><small>{role}</small></span>
    </div>;
    const action = (icon, label, handler) => <button key={label} title={label} aria-label={label} onClick={() => {setDrawer(false);setMenu('');handler();}}><Icon name={icon} size={18}/><span>{label}</span></button>;
    return <div className={'ff-workspace' + (collapsed ? ' ff-mini' : '') + (drawer ? ' ff-open' : '')}>
        {drawer && <button className="ff-scrim" aria-label="Dismiss navigation" onClick={() => setDrawer(false)}/>}
        <aside className="ff-side" ref={side}>
            <div className="ff-side-logo"><FireFlowBrand/><button className="ff-icon ff-dismiss" aria-label="Close navigation" onClick={() => setDrawer(false)}><Icon name="x"/></button></div>
            <nav aria-label="Workspace navigation">
                {links.map(([group, items]) => <div className="ff-group" key={group}><h3>{group}</h3>
                    {items.filter(Boolean).map(([id,icon,label,count]) => <button key={id} title={label} aria-label={label}
                        aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)}>
                        <Icon name={icon} size={18}/><span>{label}</span>
                        {count > 0 && <small>{crmNum(count)}</small>}
                    </button>)}
                </div>)}
            </nav>
            <div className="ff-bottom-links">
                {settings && action('settings-2','Master settings',settings)}
                {action('external-link','Customer portal',exit)}
                {action('log-out','Sign out',exit)}
            </div>
            {account}
        </aside>
        <div className="ff-stage" {...(drawer ? {inert:''} : {})}>
            <header className="ff-top">
                <button className="ff-icon ff-collapse" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={toggle}><Icon name={collapsed ? 'panel-left-open' : 'panel-left-close'} size={19}/></button>
                <button ref={toggleButton} className="ff-icon ff-menu" aria-label="Open navigation menu" onClick={() => setDrawer(true)}><Icon name="menu" size={21}/></button>
                <div className="ff-mobile-logo"><FireFlowBrand/></div>
                <button className="ff-search" aria-label="Search records" onClick={() => choose('search')}><Icon name="search" size={18}/><span>Search customers, fleet, tickets…</span><kbd>Ctrl K</kbd></button>
                <div className="ff-tools">
                    <button className="ff-sync" disabled={sync.busy} onClick={() => sync.refresh()} title={sync.time ? 'Last sync ' + sync.time.toLocaleString() + '. Refresh data' : 'Refresh cloud data'} aria-label={status + '. Refresh data'}>
                        <i className={status === 'Synced' ? 'ok' : ''}/><span>{status}</span><Icon name="refresh-cw" size={15} className={sync.busy ? 'animate-spin' : ''}/>
                    </button>
                    <button className="ff-icon ff-trigger ff-bell" aria-label="View alerts" aria-expanded={menu==='alerts'} onClick={() => choose('alerts')}><Icon name="bell" size={19}/>{attention.some(a=>a[2]) && <i/>}</button>
                    <button className="ff-profile ff-trigger" aria-label="Account menu" aria-expanded={menu==='account'} onClick={() => choose('account')}>
                        <span>{manager ? 'AG' : 'MA'}</span><b>{role}</b><Icon name="chevron-down" size={15}/>
                    </button>
                </div>
                {menu === 'account' && <div className="ff-popup ff-account-menu">{account}
                    {settings && action('settings-2','Master settings',settings)}
                    {action('log-out','Sign out',exit)}
                </div>}
                {menu === 'alerts' && <div className="ff-popup ff-alerts"><h3>Needs attention</h3><CrmAttention items={attention} go={go}/></div>}
            </header>
            <main className="ff-main" ref={main} tabIndex={-1}>
                <div key={tab} className="ff-content">
                    <div className="ff-heading">
                        <div className="ff-page-name"><h1>{title}</h1>{tab === 'dashboard' &&
                            <time><Icon name="calendar-days" size={14}/>{new Date().toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'})}</time>}</div>
                        <div className="ff-actions">
                            {pdf && tab !== '360' && <button className="ff-outline" onClick={pdf} aria-label="Download 360° PDF report" title="Download 360° PDF report for the last three completed months"><Icon name="download" size={16}/><span>360°</span> Report</button>}
                            {create && <button className="ff-primary ff-trigger" aria-expanded={menu==='create'} onClick={() => choose('create')}><Icon name="plus" size={17}/>New<Icon name="chevron-down" size={14}/></button>}
                            {menu === 'create' && <div className="ff-popup">
                                {action('ticket-plus','Service ticket',() => create('ticket'))}
                                {action('user-plus','Customer',() => create('customer'))}
                                {action('truck','Vehicle',() => create('truck'))}
                            </div>}
                        </div>
                    </div>
                    {tab === 'dashboard' && <CrmOverview {...{data,go,range,setRange,attention,showTicket,manager}}/>}
                    <div className={'ff-modules ff-module-'+tab}>{children}</div>
                </div>
            </main>
        </div>
        {menu === 'search' && <CrmSearch data={data} go={go} close={() => setMenu('')}/>}
    </div>;
}



function CrmAttention({items, go}) {
    return <div className="ff-attention">{items.map(([icon,label,n,tab,filter,tone]) =>
        <button key={label} onClick={() => go(tab,filter)}>
            <span className={'ff-tile '+tone}><Icon name={icon} size={16}/></span>
            <span>{label}</span><b className={n ? tone : ''}>{crmNum(n)}</b><Icon name="chevron-right" size={14}/>
        </button>)}</div>;
}

function CrmChart({complaints, range, setRange}) {
    const months = useCumulativeComplaintData(complaints,range);
    const lines = [['received','Received','#3568e9'],['closed','Resolved','#0aa98b']];
    const [hidden,setHidden] = useState('');
    const plot = useRef(null);
    const [{width:size,height},setSize] = useState({width:520,height:166});
    const [cursor,setCursor] = useState(null);
    const [mode,setMode] = useState('line');
    useEffect(() => {
        const resize = new ResizeObserver(([{contentRect}]) => setSize({
            width:Math.max(contentRect.width,160),height:Math.max(contentRect.height,125)
        }));
        resize.observe(plot.current);
        return () => resize.disconnect();
    },[]);
    const active = lines.filter(([k]) => k !== hidden);
    const max = Math.max(1,...months.flatMap(m => active.map(([k]) => m[k])));
    const step = Math.ceil(max/4);
    const top = step*4;
    const left = Math.max(34, String(top).length*7 + 17);
    const bottom = height-25;
    const pad = mode==='bar' ? Math.min(38,(size-left-18)/(2*months.length)) : 0;
    const space = (size-left-18-2*pad)/(months.length-1);
    const x = i => left + pad + i*space;
    const y = v => bottom - v / top * (bottom - 10);
    const path = k => months.map((m,i) => {
        const ctrl = x(i)-space*.5;
        return i ? ['C',ctrl,y(months[i-1][k]),ctrl,y(m[k]),x(i),y(m[k])].join(' ') : 'M '+x(i)+' '+y(m[k]);
    }).join(' ');
    const hover = months[cursor];
    return <section className="ff-panel ff-chart">
        <div className="ff-panel-head">
            <h2>Ticket activity</h2>
            <div className="ff-chart-options">
                <div className="ff-modes" role="group" aria-label="Chart type">
                    {['line','bar'].map(v => <button key={v} aria-pressed={mode===v} aria-label={'Show '+v+' chart'} onClick={() => { setCursor(null);setMode(v); }}>
                        <Icon name={v==='line' ? 'chart-line' : 'chart-column'} size={15}/>
                    </button>)}
                </div>
                <span className="ff-select-wrap"><select value={range} aria-label="Ticket activity period" onChange={e => { setCursor(null);setRange(Number(e.target.value)); }}>
                    {[3,6,12].map(n => <option value={n} key={n}>Last {n} months</option>)}
                </select><Icon name="chevron-down" size={13}/></span>
            </div>
        </div>
        <div className="ff-legend">{lines.map(([k,label,color]) => <button key={k} aria-pressed={hidden!==k}
            onClick={() => setHidden(hidden===k ? '' : k)}><i style={{background:color}}/>{label}
            <b>{crmNum(months.reduce((acc,m) => acc+m[k],0))}</b></button>)}
        </div>
        <div className="ff-plot" ref={plot} onPointerLeave={() => setCursor(null)} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setCursor(null); }}>
            <svg viewBox={'0 0 '+size+' '+height} width="100%" height="100%" key={mode+'-'+range} role="group" aria-label="Monthly ticket counts">
                {[0,1,2,3,4].map(j => <g key={j}>
                    <line x1={left - 4} y1={y(step*j)} x2={size - 10} y2={y(step*j)} stroke="#e2e8f1" strokeDasharray={j?'3 4':'0'}/>
                    <text x={left-13} y={y(step*j)+4} textAnchor="end">{step*j}</text></g>)}
                {hover && <line x1={x(cursor)} y1="10" x2={x(cursor)} y2={bottom} stroke="#8ea4c4" strokeDasharray="3 3"/>}
                {active.map(([k,label,color],index) => <g key={k}>
                    <defs><linearGradient id={'ff-area-'+k} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={color} stopOpacity={index ? .07 : .15}/><stop offset="100%" stopColor={color} stopOpacity=".008"/>
                    </linearGradient></defs>
                    {mode === 'line' ? <>
                        <path d={path(k)+' L '+x(range-1)+' '+bottom+' L '+left+' '+bottom+' Z'} fill={'url(#ff-area-'+k+')'} className="ff-area"/>
                        <path d={path(k)} fill="none" stroke={color} strokeWidth="2.1" strokeLinecap="round" pathLength="1" className="ff-curve"/>
                        {months.map((m,i) => <circle key={i} cx={x(i)} cy={y(m[k])} fill="white" stroke={color} strokeWidth="1.8" r={cursor===i ? 4.5 : 2.8}/>)}
                    </> : months.map((m,i) => {
                        const w = Math.min(space*.33,13);
                        return <rect key={i} x={x(i)+(index-active.length/2)*(w+2)+1} width={w} rx="3" y={y(m[k])} height={bottom-y(m[k])} fill={color} className="ff-bar"/>;
                    })}
                </g>)}
                {months.map((m,i) => <g key={m.month}>
                    {(space>32 || i%2===0) && <text x={x(i)} y={height-4} textAnchor="middle">{m.display.slice(0,3)}</text>}
                    <rect x={x(i)-space/2} y={0} width={space} height={height} tabIndex={0} fill="transparent"
                        aria-label={m.display+', '+m.received+' received, '+m.closed+' resolved'}
                        onFocus={() => setCursor(i)} onPointerEnter={() => setCursor(i)} onClick={() => setCursor(i)}/>
                </g>)}
            </svg>
            {hover && <div className="ff-tip" style={{left:Math.min(size-125,Math.max(0,x(cursor)-61))}}>
                <b>{hover.display}</b>{lines.map(([k,label]) => <div key={k}>{label}<b>{hover[k]}</b></div>)}
            </div>}
        </div>
    </section>;
}

function CrmDonut({data,go}) {
    const n = data.trucks.length;
    const parts = [['Covered','Over 60 days left','#436fed'],['Expiring','Expiring in 60 days','#f5ab38'],['Expired','Expired','#ec696a'],['Unknown','Dates missing','#aeb9cb']]
        .filter(([k]) => k !== 'Unknown' || data.warranty.Unknown.length)
        .map(([k,label,color]) => ({k,label,color,count:data.warranty[k].length}));
    const [selected, select] = useState('');
    const shown = parts.find(p => p.k===selected);
    let angle = 0;
    return <section className="ff-panel ff-coverage">
        <div className="ff-panel-head"><h2>Warranty status</h2><button className="ff-link" aria-label="View fleet" onClick={() => go('trucks')}>View fleet<Icon name="arrow-up-right" size={14}/></button></div>
        <div className="ff-breakdown">
            <div className="ff-donut">
                <svg viewBox="0 0 134 134" aria-hidden="true">
                    <circle cx="67" cy="67" r="55" fill="none" stroke="#edf0f4" strokeWidth="13"/>
                    {parts.map(({k,color,count}) => {
                        const share = n ? count/n*100 : 0;
                        const start = angle;
                        angle += share;
                        const gap = share === 100 ? 0 : Math.min(.8,share/4);
                        return share ? <circle key={k} cx="67" cy="67" r="55" fill="none" stroke={color} strokeWidth={selected===k ? 16 : 13} pathLength="100"
                            strokeDasharray={(share-gap)+' '+(100-share+gap)} strokeDashoffset={-start} transform="rotate(-90 67 67)"
                            onPointerEnter={() => select(k)} onPointerLeave={() => select('')} onClick={() => go('trucks',{warranty:k})}/> : null;
                    })}
                </svg>
                <div><b>{crmNum(shown ? shown.count : n)}</b><small>{shown ? shown.k : 'Vehicles'}</small></div>
            </div>
            <div className="ff-segments">{parts.map(({k,label,color,count}) =>
                <button key={k} onPointerEnter={() => select(k)} onPointerLeave={() => select('')} onFocus={() => select(k)} onBlur={() => select('')}
                    onClick={() => go('trucks',{warranty:k})}>
                    <i style={{background:color}}/><span>{label}</span><strong>{crmNum(count)}</strong>
                    <small>{n ? Math.round(count/n*100)+'%' : '—'}</small>
                </button>)}</div>
        </div>
    </section>;
}

function CrmTickets({items, data, open, compact=false}) {
    if (!items.length) return <div className="ff-empty"><Icon name="inbox"/>No tickets to show</div>;
    return <div className={'ff-ticket-list'+(compact ? ' ff-ticket-compact' : '')}>
        <div className="ff-ticket-row ff-labels"><span>Customer</span><span>Ticket ID</span><span>Received</span><span>Status</span>{compact && <span className="ff-category">Category</span>}<span/></div>
        {items.map((c,index) => {
            const truck = data.fleet.get(c.truckId);
            const name = data.orgs.get(truck?.customerId)?.name || c.reportedBy || 'Unlinked ticket';
            const initials = name.split(/\s+/).filter(Boolean).slice(0,2).map(s=>s[0]).join('').toUpperCase();
            return <button className="ff-ticket-row" key={c.id || index} onClick={() => open(c)}>
                <span className="ff-who"><span className={'ff-initials '+['blue','amber','teal','lilac','coral'][index%5]}>{initials}</span>
                    <span><b title={name}>{name}</b><small>{c.category || c.description}</small></span></span>
                <span title={c.complaintId}>{c.complaintId}</span><span>{formatDate(c.dateReceived)}</span>
                <span><em className={c.status === 'Resolved' ? 'teal' : 'coral'}><i/>{c.status}</em></span>
                {compact && <span className="ff-category" title={c.category || c.description}>{c.category || c.description || '—'}</span>}
                <Icon name="chevron-right" size={15}/>
            </button>;
        })}
    </div>;
}

function CrmOverview({data, go, range, setRange, attention,showTicket,manager}) {
    const {warranty,open,resolved,complaints,trucks,customers} = data;
    const active = warranty.Covered.length + warranty.Expiring.length;
    const coveredCustomers = new Set([...warranty.Covered,...warranty.Expiring].filter(t=>data.orgs.has(t.customerId)).map(t=>t.customerId));
    const cards = [
        {
            label:'Customers', value:customers.length, icon:'users', tone:'blue', tab:'customers',
            part:coveredCustomers.size, total:customers.length, detail:'customers with a vehicle under warranty',
            sub:customers.length ? Math.round(coveredCustomers.size/customers.length*100)+'% covered' : 'No customers yet'
        },
        {
            label:'Total fleet', value:trucks.length, icon:'truck', tone:'lilac', tab:'trucks',
            part:active, total:trucks.length, detail:'vehicles under warranty', sub:crmNum(active)+' under warranty'
        },
        {
            label:'Open tickets', value:open.length, icon:'ticket', tone:'amber', tab:'complaints', opts:{status:'Open'},
            part:data.overdue.length, total:open.length, detail:'open tickets overdue', sub:crmNum(data.overdue.length)+' overdue'
        },
        {
            label:'Resolved tickets', value:resolved.length, icon:'circle-check-big', tone:'teal', tab:'complaints', opts:{status:'Resolved'},
            part:resolved.length, total:complaints.length, detail:'tickets resolved',
            sub:complaints.length ? Math.round(resolved.length/complaints.length*100)+'% of tickets' : 'No tickets yet'
        }
    ];
    const [status,setStatus] = useState('All');
    const latest = useMemo(() => complaints.filter(c => status==='All' || c.status===status)
        .sort((a,b) => (Date.parse(b.dateReceived)||0)-(Date.parse(a.dateReceived)||0)).slice(0,5), [complaints,status]);
    const expiry = t => calculateWarrantyExpiry(t.deliveryDate,t.warrantyMonths);
    const next = [...warranty.Expiring,...warranty.Covered].sort((a,b) => expiry(a).localeCompare(expiry(b))).slice(0,5);
    return <div className="ff-dashboard">
        <div className="ff-metrics">{cards.map(({label,value,icon,tone,sub,tab,opts,part,total,detail}) =>
            <button className={'ff-panel ff-metric '+tone} key={label} onClick={() => go(tab,opts)}
                title={total ? crmNum(part)+' of '+crmNum(total)+' '+detail : label}>
                <span className="ff-metric-name"><span className="ff-tile"><Icon name={icon} size={15}/></span>
                    {label}<Icon name="arrow-up-right" size={14} className="ff-corner"/></span>
                <span className="ff-reading"><b>{crmNum(value)}</b><small>{sub}</small></span>
                <span className="ff-track" aria-hidden="true"><span style={{width:(total ? part/total*100 : 0)+'%'}}/></span>
            </button>)}</div>
        <div className="ff-grid">
            <CrmChart complaints={complaints} range={range} setRange={setRange}/>
            <CrmDonut data={data} go={go}/>
        </div>
        <div className="ff-grid ff-lower">
            <section className="ff-panel ff-recent">
                <div className="ff-panel-head">
                    <h2>Recent tickets</h2>
                    <div className="ff-modes" role="group" aria-label="Recent ticket status">
                        {['All','Open','Resolved'].map(s => <button key={s} aria-pressed={s===status} onClick={() => setStatus(s)}>{s}</button>)}
                    </div>
                    <button className="ff-link" onClick={() => go('complaints',status==='All' ? {} : {status})}>View all <Icon name="arrow-right" size={14}/></button>
                </div>
                <CrmTickets items={latest} data={data} open={showTicket} compact/>
            </section>
            <div className="ff-stack">
                <section className="ff-panel ff-priority"><div className="ff-panel-head"><h2>Needs attention</h2><Icon name="bell-ring" size={16}/></div><CrmAttention items={attention} go={go}/></section>
                <section className="ff-panel ff-more" aria-label="Service reports">
                    <button onClick={() => go('analytics')}><Icon name="chart-column" size={16}/>View analytics<Icon name="arrow-up-right" size={14}/></button>
                    {!manager && <button onClick={() => go('feedback')}><Icon name="messages-square" size={16}/>Customer feedback<Icon name="arrow-up-right" size={14}/></button>}
                </section>
            </div>
        </div>
        <section className="ff-panel ff-expiries"><div className="ff-panel-head"><h2>Next warranty expiries</h2><button className="ff-link" onClick={() => go('trucks',{warranty:'Active'})}>View fleet <Icon name="arrow-right" size={15}/></button></div>
            {next.length ? <><div className="ff-expiry-head"><span>Customer</span><span>Purchase order</span><span>Expiry date</span><span>Remaining</span></div>{next.map(t => <button key={t.id} onClick={() => go('trucks',{q:t.poNo || t.pumpSrNo,record:t})}>
                <span>{data.orgs.get(t.customerId)?.name || t.tenderType}</span><span>{t.poNo}</span>
                <span>{formatDate(expiry(t))}</span><em>{calculateDaysRemaining(expiry(t))}d left</em>
            </button>)}</> : <p className="ff-empty">No upcoming expiries</p>}
        </section>
    </div>;
}


// Use the same local calendar dates and record selection on screen and in both exports.
function crmDate(date) {
    return [date.getFullYear(), ...[date.getMonth()+1,date.getDate()].map(n => String(n).padStart(2,'0'))].join('-');
}
function reportWindow() {
    const d = new Date();
    return {start:crmDate(new Date(d.getFullYear(),d.getMonth()-3,1)),end:crmDate(new Date(d.getFullYear(),d.getMonth(),0)),client:'',category:''};
}
function serviceReport(source, filter) {
    const {start,end,client,category} = filter;
    const orgs = source.customers.filter(c => !client || String(c.id) === client);
    const trucks = source.trucks.filter(t => !client || String(t.customerId) === client);
    const fleet = crmGroup(trucks,'id');
    const companies = crmGroup(orgs,'id');
    const recordDate = c => crmText(c.dateReceived || c.timestamp || c.createdAt).slice(0,10);
    const tickets = source.complaints.filter(c => (!client || String(fleet.get(c.truckId)?.customerId ?? c.customerId) === client) &&
        (!category || c.category === category) && recordDate(c) >= start && recordDate(c) <= end)
        .sort((a,b)=>recordDate(b).localeCompare(recordDate(a)));
    const delivered = source.deliverySubmissions.filter(r => !client || trucks.some(t => t.poNo && t.poNo === r.poNo));
    const data = crmMetrics(trucks,orgs,tickets,delivered,source.capas || []);
    const w = data.warranty;
    const scope = [start+' to '+end, orgs[0]?.name && client ? orgs[0].name : 'All customers',category || 'All categories'].join('  /  ');
    const days = c => {
        const finish = c.resolvedAt || c.closedDate;
        const diff = Date.parse(finish)-Date.parse(recordDate(c));
        return c.status === 'Resolved' && diff>=0 ? Math.ceil(diff/86400000) : null;
    };
    const values = data.resolved.map(days).filter(d => d!==null);
    const mean = values.length ? (values.reduce((a,b)=>a+b,0)/values.length).toFixed(1)+' days' : 'No data';
    const totals = (items, key) => {
        const counts = new Map();
        for(const item of items){const label = key(item) || 'Unspecified'; counts.set(label,1+(counts.get(label)||0));}
        return [...counts].sort((a,b)=>b[1]-a[1]);
    };
    const clientName = c => companies.get(fleet.get(c.truckId)?.customerId ?? c.customerId)?.name || c.customerName || 'Unlinked';
    const coverage = {Covered:'Active over 60 days',Expiring:'Expiring in 60 days',Expired:'Expired',Unknown:'Dates missing'};
    const certificates = new Set(source.commCerts.filter(c => c.isFinalized || ['Completed','Finalized'].includes(c.status)).map(c => c.truckId));
    const summary = [
        ['Service tickets', [['Received',tickets.length],['Currently open',data.open.length],['Overdue or delayed',data.overdue.length],['Resolved',data.resolved.length],['Average resolution time',mean]]],
        ['Current fleet', [['Vehicles',trucks.length],...Object.keys(coverage).map(k=>[coverage[k],w[k].length])]],
        ['Operations', [['Customers',orgs.length],['QR approvals pending',data.pending.length],['Commissioned vehicles',trucks.filter(t=>certificates.has(t.id)).length],['Cost centers created',trucks.filter(t=>t.costCenterStatus==='Cost Center Created').length],['Submitted to accounts',trucks.filter(t=>t.costCenterStatus==='Submitted to Accounts').length]]],
        ['Issues by category',totals(tickets,c=>c.category)],
        ['Tickets by customer',totals(tickets,clientName)],
        ['Fleet by type',totals(trucks,t=>t.tenderType)]
    ];
    const ticketRows = tickets.map(c=>[c.complaintId,recordDate(c),clientName(c),fleet.get(c.truckId)?.poNo || c.poNo,c.category,c.description,c.status,c.diagnosis || c.delayReason || c.remarks,days(c)]);
    const fleetRows = trucks.map(t => [t.poNo,companies.get(t.customerId)?.name,t.plantLocation || t.address,t.tenderType,t.chassisNo || t.chassisSrNo,t.pumpSrNo,t.deliveryDate,calculateWarrantyExpiry(t.deliveryDate,t.warrantyMonths),coverage[warrantyGroup(t)],t.insuranceExpiryDate,t.costCenterStatus]);
    return {scope,summary,tickets,trucks,orgs,data,ticketRows,fleetRows,days,recordDate,filter};
}
function exportServicePdf(report) {
    if(!window.jspdf?.jsPDF) { alert('The PDF library is still loading. Try again in a moment.'); return; }
    const doc = new window.jspdf.jsPDF({orientation:'landscape',unit:'mm',format:'a4'});
    const navy = [16,28,42], orange=[211,66,24];
    const header = (title) => {
        doc.setFillColor(...navy); doc.rect(0,0,297,24,'F');
        doc.setFillColor(...orange); doc.rect(0,24,297,1,'F');
        doc.setFont('helvetica','bold'); doc.setTextColor(255);doc.setFontSize(17);
        doc.text('FireFlow   /   '+title,12,15);
        doc.setFontSize(10);doc.text('INDUS FIRE SAFETY',285,15,{align:'right'});
        doc.setTextColor(63,79,94);doc.setFont('helvetica','normal');doc.setFontSize(9);
        doc.text(doc.splitTextToSize(report.scope,269).slice(0,2),12,32);
    };
    const table = (title,head,rows,opts={}) => {
        header(title); doc.autoTable({startY:42,margin:{top:42,bottom:17,left:12,right:12},head:[head],
            body:rows.length ? rows.map(row=>row.map(v=>v===null || v===undefined || v==='' ? '-' : String(v))) : [['No matching records']],
            styles:{fontSize:8,cellPadding:2.5,textColor:navy,overflow:'linebreak'},headStyles:{fillColor:navy,textColor:255},
            alternateRowStyles:{fillColor:[244,247,249]},rowPageBreak:'avoid',didDrawPage:info=>{ if (info.pageNumber>1) header(title); },...opts});
    };
    header('360 service report');
    report.summary.slice(0,3).forEach(([title,rows],i) => {
        const x=12+i*93;
        doc.setFillColor(245,247,250);doc.roundedRect(x,44,87,72,3,3,'F');
        doc.setTextColor(...orange);doc.setFont('helvetica','bold');doc.setFontSize(12);doc.text(title,x+5,55);
        rows.forEach(([label,n],j) => {
            doc.setTextColor(...navy);doc.setFontSize(9);doc.setFont('helvetica','normal');doc.text(label,x+5,67+j*10);
            doc.setFont('helvetica','bold');doc.text(String(n),x+82,67+j*10,{align:'right'});
        });
    });
    doc.setFontSize(12);doc.text('Most reported categories',12,130);
    const categories = report.summary[3][1];
    if (!categories.length) doc.text('No tickets in this period',12,143);
    categories.slice(0,5).forEach(([name,count],i)=>{
        const y=142+i*10;
        doc.setTextColor(...navy);doc.setFontSize(9);doc.text(doc.splitTextToSize(name,92)[0],12,y);
        doc.setFillColor(19,152,137);doc.roundedRect(110,y-3.5,145*count/categories[0][1],4,1,1,'F');
        doc.text(String(count),280,y,{align:'right'});
    });
    doc.addPage(); table('Tickets received',['ID','Received','Customer','PO','Category','Issue','Status','Resolution or notes','Days'],report.ticketRows);
    doc.addPage(); table('Current fleet and warranties',['PO','Customer','Site','Type','Chassis','Pump','Delivery','Expiry','Warranty','Insurance expiry','Cost center'],report.fleetRows);
    doc.addPage(); table('Service and fleet breakdown',['Measure','Group','Count'],report.summary.slice(3).flatMap(([title,rows])=>rows.map(row=>[title,...row])));
    const pages=doc.getNumberOfPages();
    for(let i=1;i<=pages;i++){
        doc.setPage(i);doc.setTextColor(87,104,122);doc.setFont('helvetica','normal');doc.setFontSize(8);
        doc.text('Generated '+crmDate(new Date())+'    /    Ticket dates refer to receipt. Fleet and status figures reflect the current records.',12,203);
        doc.text(i+' / '+pages,285,203,{align:'right'});
    }
    doc.save('FireFlow_360_'+report.filter.start+'_'+report.filter.end+'.pdf');
}
function Full360ReportView(props) {
    const [filter,setFilter] = useState(reportWindow);
    const report = useMemo(()=>serviceReport(props,filter),[filter,props.trucks,props.customers,props.complaints,props.deliverySubmissions,props.commCerts]);
    const field = k => ({value:filter[k],onChange:e=>setFilter({...filter,[k]:e.target.value})});
    const valid = filter.start && filter.end && filter.start<=filter.end;
    return <div className="ff-reports">
        <section className="ff-panel">
            <div className="ff-panel-head"><h2>Fleet and service report</h2><button className="ff-link" onClick={()=>setFilter(reportWindow())}>Reset filters</button></div>
            <p>Dates and category filter tickets by date received. Fleet and operations show current records.</p>
            <div className="ff-report-fields">
                <label>From<input type="date" {...field('start')}/></label>
                <label>To<input type="date" {...field('end')}/></label>
                <label>Customer<select {...field('client')}><option value="">All customers</option>
                    {props.customers.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</select></label>
                <label>Category<select {...field('category')}><option value="">All categories</option>
                    {[...new Set(props.complaints.map(c=>c.category).filter(Boolean))].sort().map(v=><option key={v}>{v}</option>)}</select></label>
            </div>
            {!valid && <p role="alert" className="ff-error">Choose a start date on or before the end date.</p>}
            <div className="ff-actions"><button disabled={!valid} className="ff-primary" onClick={()=>exportServicePdf(report)}><Icon name="download" size={16}/>Download PDF</button>
                <button disabled={!valid} className="ff-outline" onClick={()=>props.onDownloadExcel(report)}><Icon name="file-spreadsheet" size={16}/>Export Excel</button>
            </div>
        </section>
        {valid && <><div className="ff-report-grid">{report.summary.map(([title,rows])=>
            <section key={title} className="ff-panel"><div className="ff-panel-head"><h2>{title}</h2></div>
                <div className="ff-stats">{rows.map(([label,value])=><div key={label}><span>{label}</span><b>{value}</b></div>)}
                {!rows.length && <p>No matching records</p>}</div>
            </section>)}</div>
            <section className="ff-panel"><div className="ff-panel-head"><h2>Tickets received</h2><b>{report.tickets.length}</b></div>
                <CrmTickets items={report.tickets} data={report.data} open={props.showTicket}/>
            </section></>}
    </div>;
}
