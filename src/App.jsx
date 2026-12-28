import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Activity, ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Box, Boxes, Camera, Check, CheckCircle2, ChevronRight, Clock3, Download, LayoutDashboard, LogOut, Menu, MessageCircle, Package, Pencil, Plus, Printer, QrCode, ScanLine, Search, Settings as SettingsIcon, SlidersHorizontal, Sparkles, Upload, Users, Wrench, X } from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';
import Login from './components/Login';
import Settings from './components/Settings';
import { Modal, Scanner } from './components/Modal';
import { ItemForm, MovementForm, TeamForm } from './components/Forms';
import { categories } from './data/initialData';
import { auth, resetPassword, signOutUser, waitForRegistration } from './lib/firebase';
import { loadData, STORAGE_KEY, validateBackup } from './lib/storage';
import { importLocal, releaseEquipment, removeExamples as removeCloudExamples, replaceFromBackup, saveEquipment, saveMovement as saveCloudMovement, saveSettings as saveCloudSettings, saveTeam as saveCloudTeam, subscribeCloud } from './lib/cloud';

const statusClass = { 'Disponível': 'available', 'Em uso': 'in-use', 'Manutenção': 'maintenance' };
const categoryIcons = { 'Câmera': Camera, 'Iluminação': Sparkles, 'Áudio': Activity, 'Transmissão/Rede': Boxes, 'Cabos/Acessórios': Box, 'Kit Completo': Package };
const dateLabel = value => value ? new Date(value.length === 10 ? `${value}T12:00:00` : value).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }).replaceAll('.', '') : '—';
const timeLabel = value => new Date(value).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const initials = name => (name || 'Equipe').split(' ').filter(Boolean).map(part => part[0]).slice(0, 2).join('').toUpperCase();

function Brand({ organization }) {
  return <div className="brand"><div className="brand-mark"><Box size={22} strokeWidth={2.2} /></div><span>Advir<span className="brand-light">Track</span><small>{organization}</small></span></div>;
}
function Status({ value }) { return <span className={`status ${statusClass[value] || ''}`}><i />{value === 'Manutenção' ? 'Manutenção' : value}</span>; }
function ItemIcon({ category }) { const Icon = categoryIcons[category] || Box; return <span className={`item-icon icon-${categories.indexOf(category)}`}><Icon size={22} strokeWidth={1.8} /></span>; }
function Empty({ text, action, label }) { return <div className="empty"><Box size={26} /><p>{text}</p>{action && <button className="button primary empty-action" onClick={action}><Plus size={16} /> {label}</button>}</div>; }
function whatsappUrl(movement, organization) {
  const text = [`*AdvirTrack · ${organization}*`, movement.kind ? `Comprovante de ${movement.kind.toLowerCase()}` : 'Informações do equipamento', '', `Equipamento: ${movement.itemName}`, `Tag: ${movement.itemId}`, movement.person && `Responsável: ${movement.person}`, movement.destination && `Destino: ${movement.destination}`, movement.expectedReturn && `Retorno previsto: ${dateLabel(movement.expectedReturn)}`, movement.date && `Data: ${dateLabel(movement.date)} às ${timeLabel(movement.date)}`, movement.status && `Status: ${movement.status}`, movement.notes && `Observações: ${movement.notes}`, movement.damaged && 'Situação: avaria / manutenção'].filter(Boolean).join('\n');
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
function LabelModal({ item, organization, onClose }) {
  return <Modal title="Etiqueta do equipamento" subtitle="Imprima ou salve em PDF e fixe no equipamento." onClose={onClose}><div className="print-label"><div className="label-brand"><Box size={20} /> AdvirTrack <span>• {organization}</span></div><QRCodeSVG value={item.id} size={168} level="M" /><strong>{item.name}</strong><span className="label-tag">{item.id}</span></div><div className="modal-actions"><button className="button secondary" onClick={onClose}>Fechar</button><button className="button primary" onClick={() => window.print()}><Printer size={17} /> Imprimir etiqueta</button></div></Modal>;
}

function App() {
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [data, setData] = useState(loadData);
  const [theme, setTheme] = useState(() => { try { return localStorage.getItem('advirtrack-theme') === 'dark' ? 'dark' : 'light'; } catch { return 'light'; } });
  const [cloudStatus, setCloudStatus] = useState('loading');
  const [cloudEmpty, setCloudEmpty] = useState(false);
  const [revision, setRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const [hasLegacy, setHasLegacy] = useState(false);
  const [canImportLegacy, setCanImportLegacy] = useState(false);
  const [page, setPage] = useState('Visão geral');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('Todos');
  const [category, setCategory] = useState('Todas');
  const [modal, setModal] = useState(null);
  const [selected, setSelected] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [notice, setNotice] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const importRef = useRef(null);
  const savingRef = useRef(false);
  const legacyDataRef = useRef(null);
  const legacyRawRef = useRef(null);
  const legacyCheckedRef = useRef(false);
  const legacyErrorRef = useRef(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('advirtrack-theme', theme); } catch { return; }
  }, [theme]);

  useEffect(() => onAuthStateChanged(auth, async user => {
    await waitForRegistration();
    if (auth.currentUser?.uid !== user?.uid) return;
    setCloudStatus('loading');
    setSession(user ? { uid: user.uid, email: user.email || '', name: user.displayName || user.email || 'Usuário' } : null);
    setAuthReady(true);
  }), []);
  useEffect(() => {
    if (!session) return;
    if (!legacyCheckedRef.current) {
      legacyCheckedRef.current = true;
      try {
        const saved = localStorage.getItem('advirtrack-local-before-cloud-v1');
        const previous = localStorage.getItem(STORAGE_KEY);
        const legacy = saved || (!localStorage.getItem('advirtrack-cloud-cache-v1') && previous);
        if (legacy) { legacyRawRef.current = legacy; legacyDataRef.current = validateBackup(JSON.parse(legacy)); }
      } catch { legacyErrorRef.current = true; }
    }
    return subscribeCloud(snapshot => {
      if (legacyErrorRef.current) { setNotice('Não foi possível ler os dados locais anteriores. Eles não serão apagados.'); legacyErrorRef.current = false; }
      setHasLegacy(Boolean(legacyRawRef.current));
      setCanImportLegacy(Boolean(legacyDataRef.current));
      if (snapshot.fromCache) return;
      setData(snapshot.data);
      setRevision(snapshot.revision);
      setCloudEmpty(snapshot.empty);
      if (!snapshot.empty || !legacyRawRef.current) {
        try {
          if (legacyRawRef.current && !localStorage.getItem('advirtrack-local-before-cloud-v1')) localStorage.setItem('advirtrack-local-before-cloud-v1', legacyRawRef.current);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot.data));
          localStorage.setItem('advirtrack-cloud-cache-v1', '1');
        } catch { setNotice('Dados sincronizados, mas não foi possível atualizar o cache local.'); }
      }
    }, (status, error) => {
      setCloudStatus(status);
      if (error) setNotice('Não foi possível acessar o Firestore. Verifique a conexão, a ativação do banco e as regras de acesso.');
    });
  }, [session]);
  async function logout() { await signOutUser(); setSession(null); }
  function auditInfo() {
    const user = auth.currentUser;
    if (!user || user.uid !== session?.uid) throw new Error('Sua sessão expirou. Entre novamente antes de salvar.');
    return { registradoPorNome: user.displayName || user.email || 'Usuário', registradoPorEmail: user.email || '', registradoPorUid: user.uid, dataHora: new Date().toISOString() };
  }
  async function runCloud(action) {
    if (savingRef.current) return false;
    if (cloudStatus !== 'online') { window.alert('Conecte-se ao Firestore e aguarde a sincronização antes de salvar.'); return false; }
    savingRef.current = true;
    setSaving(true);
    try { await action(); return true; }
    catch (error) {
      const message = error.code === 'permission-denied' ? 'Acesso ao Firestore negado. Verifique as regras e sua autenticação.' : error.code === 'unavailable' ? 'O Firestore está indisponível. Verifique a conexão e tente novamente.' : error.message || 'Não foi possível salvar no Firestore. Verifique sua conexão e tente novamente.';
      window.alert(message);
      return false;
    }
    finally { savingRef.current = false; setSaving(false); }
  }
  const nextTag = `${data.settings.prefix}-${String(data.nextSequence).padStart(3, '0')}`;
  const counts = { total: data.items.length, available: data.items.filter(item => item.status === 'Disponível').length, inUse: data.items.filter(item => item.status === 'Em uso').length, maintenance: data.items.filter(item => item.status === 'Manutenção').length };
  const filteredItems = useMemo(() => data.items.filter(item => `${item.name} ${item.id} ${item.category} ${item.holder || ''}`.toLowerCase().includes(query.toLowerCase().trim()) && (filter === 'Todos' || item.status === filter) && (category === 'Todas' || item.category === category)), [data.items, query, filter, category]);
  const sortedMovements = useMemo(() => [...data.movements].sort((first, second) => new Date(second.date) - new Date(first.date)), [data.movements]);
  const navigate = target => { setPage(target); setMenuOpen(false); };
  const scan = useCallback(tag => { const item = data.items.find(entry => entry.id.toUpperCase() === tag.toUpperCase()); if (item) { setSelected(item); setModal('detail'); } else { setModal(null); setNotice(`Nenhum equipamento encontrado com a tag ${tag}.`); } }, [data.items]);
  function openItem(item, action) { setSelected(item); setModal(action); }
  async function saveItem(item) {
    const original = modal === 'edit' ? selected : null;
    let savedTag;
    if (await runCloud(async () => { savedTag = await saveEquipment(item, original, data, revision, auditInfo()); })) { setModal(null); setNotice(`${savedTag} ${original ? 'atualizado' : 'cadastrado'} com sucesso.`); }
  }
  async function saveMovement(form, returning) {
    const movement = { itemId: selected.id, itemName: selected.name, kind: returning ? 'Devolução' : 'Retirada', person: form.person.trim(), destination: form.destination.trim(), expectedReturn: form.expectedReturn, notes: form.notes, damaged: form.damaged, photo: form.photo };
    if (!movement.person) return;
    let saved;
    if (await runCloud(async () => { const audit = auditInfo(); saved = await saveCloudMovement(selected, { ...movement, date: audit.dataHora }, revision, data.nextSequence, audit); })) { setSelected(saved.item); setReceipt(saved.movement); setModal('receipt'); }
  }
  async function saveTeam(team) {
    if (await runCloud(() => saveCloudTeam(team, data, revision, auditInfo()))) { setModal(null); setNotice('Equipe atualizada com sucesso.'); }
  }
  async function removeExamples() {
    if (!window.confirm('Remover os equipamentos de exemplo e todo o histórico associado a eles para toda a equipe? Esta ação não pode ser desfeita.')) return;
    if (await runCloud(() => removeCloudExamples(data, revision, auditInfo()))) setNotice('Dados de exemplo removidos.');
  }
  async function saveSettings(settings) {
    if (await runCloud(() => saveCloudSettings(settings, data, revision, auditInfo()))) setNotice('Preferências atualizadas para toda a equipe.');
  }
  function clearLocalCache() {
    if (!window.confirm('Limpar o cache local deste navegador? Os dados sincronizados e cópias locais anteriores não serão apagados.')) return;
    try {
      if (legacyRawRef.current) localStorage.setItem('advirtrack-local-before-cloud-v1', legacyRawRef.current);
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem('advirtrack-cloud-cache-v1');
      setNotice('Cache local limpo. Os dados da nuvem continuam disponíveis.');
    } catch { setNotice('Não foi possível limpar o cache local deste navegador.'); }
  }
  async function releaseMaintenance(item) { if (await runCloud(() => releaseEquipment(item, revision, data.nextSequence, auditInfo()))) { setModal(null); setNotice(`${item.id} está disponível novamente.`); } }
  async function importLegacy() {
    const source = legacyDataRef.current;
    if (!source) return;
    if (!window.confirm('Importar os dados locais para a nuvem? Os demais membros poderão acessá-los.')) return;
    if (await runCloud(() => importLocal(source, auditInfo()))) {
      legacyDataRef.current = null;
      legacyRawRef.current = null;
      setHasLegacy(false);
      setCanImportLegacy(false);
      try { localStorage.removeItem('advirtrack-local-before-cloud-v1'); setNotice('Dados locais importados para a nuvem.'); }
      catch { setNotice('Dados importados, mas não foi possível remover a cópia local anterior.'); }
    }
  }
  function downloadLegacy() {
    const url = URL.createObjectURL(new Blob([legacyRawRef.current], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url; link.download = 'advirtrack-dados-locais-anteriores.json'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function exportBackup() {
    const blob = new Blob([JSON.stringify({ format: 'advirtrack-backup', version: 1, exportedAt: new Date().toISOString(), data }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = `advirtrack-backup-${new Date().toISOString().slice(0, 10)}.json`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function importBackup(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) { setNotice('O backup deve ter no máximo 20 MB.'); return; }
    try {
      const imported = validateBackup(JSON.parse(await file.text()));
      if (!window.confirm(`Importar ${imported.items.length} equipamento(s), ${imported.movements.length} movimentação(ões) e a equipe? Os dados na nuvem serão substituídos para todas as pessoas. Exporte um backup antes de continuar.`)) return;
      if (await runCloud(() => replaceFromBackup(imported, data, revision, auditInfo()))) { setSelected(null); setModal(null); setNotice('Backup importado para a nuvem.'); }
    } catch (error) { setNotice(error instanceof SyntaxError ? 'O arquivo não é um JSON válido.' : error.message || 'Não foi possível importar o backup.'); }
  }
  if (!authReady) return <div className="login-page" role="status">Verificando sessão...</div>;
  if (!session) return <Login />;

  const nav = [{ name: 'Visão geral', short: 'Início', icon: LayoutDashboard }, { name: 'Equipamentos', short: 'Itens', icon: Boxes }, { name: 'Movimentações', short: 'Histórico', icon: ArrowLeftRight }, { name: 'Equipe', short: 'Equipe', icon: Users }, { name: 'Configurações', short: 'Ajustes', icon: SettingsIcon }];
  const titles = { 'Visão geral': ['Visão geral', 'Tudo o que você precisa para manter os equipamentos em movimento.'], 'Equipamentos': ['Equipamentos', 'Todos os equipamentos e kits em um só lugar.'], 'Movimentações': ['Movimentações', 'Acompanhe as retiradas e devoluções da equipe.'], 'Equipe': ['Nossa equipe', 'As pessoas que fazem tudo acontecer.'], 'Configurações': ['Configurações', 'Personalize sua experiência e gerencie sua conta.'] };
  const cardMovement = item => ({ itemId: item.id, itemName: item.name, status: item.status, person: item.holder, destination: item.destination, expectedReturn: item.expectedReturn });
  const itemCard = item => <article className="equipment-card" key={item.id}>
    <div className="equipment-top"><ItemIcon category={item.category} /><div className="equipment-badges">{item.type === 'Kit' && <span className="kit-badge">KIT</span>}<Status value={item.status} /></div></div>
    <div className="equipment-content"><span className="equipment-tag">{item.id}</span><h3>{item.name}</h3><p className="equipment-category">{item.category}{item.detail ? ` · ${item.detail}` : ''}</p><div className="equipment-detail">{item.status === 'Em uso' ? <><span className="detail-avatar">{initials(item.holder)}</span><span><strong>{item.holder || 'Não informado'}</strong><small>{item.destination || 'Destino não informado'}</small></span></> : item.type === 'Kit' && item.subitems?.length ? <><Package size={16} /><span className="subitem-summary">{item.subitems.join(' · ')}</span></> : <><span className={`detail-dot ${statusClass[item.status]}`} /><span>{item.status === 'Manutenção' ? 'Aguardando manutenção' : 'Pronto para uso'}</span></>}</div>{item.status === 'Em uso' && item.type === 'Kit' && item.subitems?.length > 0 && <p className="kit-summary"><Package size={13} /> {item.subitems.join(' · ')}</p>}</div>
    <div className="equipment-actions">{item.status === 'Manutenção' ? <button className="card-main-action" onClick={() => releaseMaintenance(item)}><Check size={15} /> Disponibilizar</button> : <button className={`card-main-action ${item.status === 'Disponível' ? 'withdraw' : ''}`} onClick={() => openItem(item, 'movement')}>{item.status === 'Em uso' ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}{item.status === 'Em uso' ? 'Devolver' : 'Retirar'}</button>}<button className="card-icon-action" title="Etiqueta QR" aria-label={`Etiqueta QR de ${item.name}`} onClick={() => openItem(item, 'label')}><QrCode size={17} /></button><button className="card-icon-action" title="Editar" aria-label={`Editar ${item.name}`} onClick={() => openItem(item, 'edit')}><Pencil size={16} /></button><a className="card-icon-action whatsapp" title="WhatsApp" aria-label={`Compartilhar ${item.name} pelo WhatsApp`} href={whatsappUrl(cardMovement(item), data.settings.organization)} target="_blank" rel="noreferrer"><MessageCircle size={17} /></a></div>
  </article>;
  const inventory = <section className="inventory-section" id="inventario"><div className="section-title inventory-title"><div><div className="section-kicker">SEU INVENTÁRIO</div><h2>Equipamentos e kits <span className="count-pill">{filteredItems.length}</span></h2><p>Encontre e gerencie seus equipamentos com facilidade.</p></div></div><div className="filter-panel"><div className="filters"><div className="search-box"><Search size={18} /><input aria-label="Buscar equipamento" placeholder="Buscar por nome, tag ou responsável..." value={query} onChange={event => setQuery(event.target.value)} /></div><div className="select-box"><SlidersHorizontal size={16} /><select value={filter} onChange={event => setFilter(event.target.value)} aria-label="Filtrar por status"><option>Todos</option><option>Disponível</option><option>Em uso</option><option>Manutenção</option></select></div></div><div className="category-filters"><span>CATEGORIAS</span>{['Todas', ...categories].map(entry => { const Icon = categoryIcons[entry] || Boxes; return <button key={entry} className={category === entry ? 'selected' : ''} onClick={() => setCategory(entry)}><Icon size={18} aria-hidden="true" />{entry}</button>; })}</div></div><div className="equipment-grid">{filteredItems.map(itemCard)}</div>{!filteredItems.length && <Empty text={data.items.length ? 'Nenhum equipamento encontrado para estes filtros.' : 'Seu inventário está vazio. Comece cadastrando um equipamento ou kit.'} action={!data.items.length ? () => setModal('add') : undefined} label="Cadastrar primeiro equipamento ou kit" />}</section>;
  const movementList = <div className="movement-list">{sortedMovements.map(movement => {
    const isMovement = movement.kind === 'Retirada' || movement.kind === 'Devolução';
    return <div className="movement" key={movement.id}><div className={`movement-icon ${movement.kind === 'Retirada' ? 'out' : movement.kind === 'Devolução' ? 'in' : 'audit'}`}>{movement.kind === 'Retirada' ? <ArrowUpRight size={19} /> : movement.kind === 'Devolução' ? <ArrowDownLeft size={19} /> : <Pencil size={17} />}</div><div className="movement-info"><strong>{movement.kind} · {movement.itemName}</strong><p>{isMovement && movement.person}{isMovement && movement.itemId && <span> · </span>}{movement.itemId}{movement.destination ? ` · ${movement.destination}` : ''}</p><small className="audit-author">{movement.registradoPorNome || movement.registradoPorEmail ? <>Registrado por {movement.registradoPorNome || 'Usuário'}{movement.registradoPorEmail ? ` · ${movement.registradoPorEmail}` : ''}</> : 'Autoria não informada no registro anterior'}</small>{movement.notes && <small>Obs.: {movement.notes}</small>}{movement.damaged && <small>Avaria registrada</small>}{movement.photo && <a className="photo-link" href={movement.photo} target="_blank" rel="noreferrer">Ver foto de avaria</a>}</div><div className="movement-meta"><span>{dateLabel(movement.dataHora || movement.date)}</span><small>{timeLabel(movement.dataHora || movement.date)}</small>{isMovement && <a href={whatsappUrl(movement, data.settings.organization)} target="_blank" rel="noreferrer">Comprovante ↗</a>}</div></div>;
  })}{!sortedMovements.length && <Empty text="Nenhuma movimentação registrada ainda." action={!data.items.length ? () => setModal('add') : undefined} label="Cadastrar primeiro equipamento ou kit" />}</div>;

  return <div className="app-shell">
    <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}><Brand organization={data.settings.organization} /><div className="workspace-label">ESPAÇO DE TRABALHO</div><nav>{nav.map(({ name, icon: Icon }) => <button key={name} className={`nav-item ${page === name ? 'active' : ''}`} onClick={() => navigate(name)}><Icon size={19} /><span>{name}</span>{page === name && <ChevronRight size={15} />}</button>)}</nav><div className="side-bottom"><div className="side-tip"><div className="side-tip-icon"><Sparkles size={18} /></div><strong>Juntos, vamos mais longe.</strong><p>Organização que conecta sua equipe a cada projeto.</p></div><button className="profile" onClick={logout} title="Sair"><span className="avatar">{initials(session.name)}</span><span><strong>{session.name}</strong><small>{session.email}</small></span><LogOut size={17} /></button></div></aside>
    {menuOpen && <button className="sidebar-overlay" aria-label="Fechar menu" onClick={() => setMenuOpen(false)} />}
    <main className="main"><header className="topbar"><button className="icon-button mobile-menu" onClick={() => setMenuOpen(true)} aria-label="Abrir menu"><Menu size={21} /></button><div className="breadcrumb"><span>{data.settings.organization}</span><ChevronRight size={14} /><strong>{page}</strong></div><div className="topbar-right"><span className={`local-indicator ${cloudStatus === 'online' ? '' : 'sync-offline'}`}><i /> {saving ? 'Salvando...' : cloudStatus === 'online' ? 'Sincronizado com a nuvem' : cloudStatus === 'loading' ? 'Conectando...' : 'Cache local'}</span><span className="top-avatar">{initials(session.name)}</span></div></header>
      <div className="content"><div className="page-heading"><div><div className="heading-kicker"><span /> ALMOXARIFADO {data.settings.organization.toUpperCase()}</div><h1>{titles[page][0]}<span className="heading-dot">.</span></h1><p>{titles[page][1]}</p></div><div className="heading-date"><span>CONTROLE DE EQUIPAMENTOS</span><strong>Feito para sua equipe <Sparkles size={15} /></strong></div></div>
      {notice && <div className="notice" role="status">{notice}<button className="icon-button" onClick={() => setNotice('')} aria-label="Fechar aviso"><X size={16} /></button></div>}
      {cloudStatus !== 'online' && <div className="notice" role="status">{cloudStatus === 'loading' ? 'Conectando ao Firestore...' : 'Sem sincronização com a nuvem. Exibindo o cache deste navegador; gravações exigem conexão.'}</div>}
      {cloudStatus === 'online' && cloudEmpty && canImportLegacy && <div className="notice"><span>A nuvem está vazia. Você pode importar os dados salvos neste navegador.</span><button className="button primary" disabled={saving} onClick={importLegacy}>Importar dados locais para a nuvem</button></div>}
      {hasLegacy && (!cloudEmpty || !canImportLegacy) && <div className="notice"><span>Dados locais anteriores foram preservados e não foram enviados à nuvem.</span><button className="button secondary" onClick={downloadLegacy}>Baixar dados locais anteriores</button></div>}
      {(page === 'Visão geral' || page === 'Equipamentos') && <>
        {page === 'Visão geral' && <><div className="welcome-banner"><div className="banner-copy"><span className="banner-eyebrow"><span /> CONTROLE SIMPLES. EQUIPE CONECTADA.</span><h2>Todo equipamento tem<br /><em>uma missão.</em></h2><p>Da retirada à devolução, acompanhe tudo em um só lugar.</p><span className="banner-caption">ADVIRTRACK <b>✳</b> {data.settings.organization.toUpperCase()}</span></div><div className="banner-art"><span className="art-ring ring-one" /><span className="art-ring ring-two" /><span className="art-box"><Box size={55} strokeWidth={1.2} /></span><span className="art-float float-one"><QrCode size={21} /></span><span className="art-float float-two"><CheckCircle2 size={19} /></span></div></div><div className="section-title"><div><div className="section-kicker">TUDO EM UM OLHAR</div><h2>Resumo do inventário</h2><p>Acompanhe a situação dos equipamentos em tempo real.</p></div><span className="live-label"><i /> {cloudStatus === 'online' ? 'DADOS SINCRONIZADOS' : 'CACHE DESTE DISPOSITIVO'}</span></div><div className="stats-grid">{[{ label: 'Total de itens', desc: 'Equipamentos e kits', value: counts.total, status: 'Todos', icon: Boxes, color: 'blue' }, { label: 'Disponíveis', desc: 'Prontos para uso', value: counts.available, status: 'Disponível', icon: CheckCircle2, color: 'mint' }, { label: 'Em uso', desc: 'Com a equipe', value: counts.inUse, status: 'Em uso', icon: ArrowUpRight, color: 'orange' }, { label: 'Em manutenção', desc: 'Precisam de atenção', value: counts.maintenance, status: 'Manutenção', icon: Wrench, color: 'red' }].map(stat => <button key={stat.label} className={`stat-card ${filter === stat.status ? 'stat-selected' : ''}`} onClick={() => { setFilter(stat.status); setCategory('Todas'); setQuery(''); document.getElementById('inventario')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}><div className="stat-top"><span className={`stat-icon ${stat.color}`}><stat.icon size={21} /></span><ArrowUpRight size={16} /></div><strong>{String(stat.value).padStart(2, '0')}</strong><span>{stat.label}</span><small>{stat.desc}</small></button>)}</div></>}
        <section className="quick-section"><div className="quick-heading"><div className="quick-icon"><Sparkles size={18} /></div><div><strong>Ações rápidas</strong><span>O que vamos fazer agora?</span></div></div><div className="quick-actions"><button className="button primary" onClick={() => setModal('add')}><Plus size={17} /> Novo equipamento / kit</button><button className="button orange-button" onClick={() => setModal('scan')}><ScanLine size={17} /> Ler QR code</button><button className="button secondary" onClick={() => setModal('withdraw-select')}><ArrowUpRight size={17} /> Nova retirada</button><button className="button secondary" onClick={exportBackup}><Download size={17} /> Exportar backup</button><button className="button secondary" onClick={() => importRef.current?.click()}><Upload size={17} /> Importar</button></div></section>
        {inventory}<div className="dashboard-foot"><span>Dados compartilhados pelo Firestore; cache neste navegador. {data.items.some(item => item.isExample) && <button className="remove-examples" onClick={removeExamples}>Remover dados de exemplo</button>}</span><span>ADVIRTRACK <i>•</i> {data.settings.organization.toUpperCase()}</span></div></>}
      {page === 'Movimentações' && <section className="panel listing-panel"><div className="panel-heading"><div><div className="section-kicker">TUDO REGISTRADO</div><h2>Histórico de movimentações <span className="count-pill">{data.movements.length}</span></h2><p>Retiradas, devoluções e alterações, da mais recente à mais antiga.</p></div><span className="subtle-icon"><Clock3 size={20} /></span></div>{movementList}</section>}
      {page === 'Equipe' && <section className="team-section"><div className="panel-heading team-heading"><div><div className="section-kicker">NOSSA FORÇA</div><h2>Equipe {data.settings.organization} <span className="count-pill">{data.team.length} {data.team.length === 1 ? 'pessoa' : 'pessoas'}</span></h2><p>Confira quem está com os equipamentos.</p></div><button className="button primary" onClick={() => setModal('team')}><Pencil size={16} /> {data.team.length ? 'Editar equipe' : 'Cadastrar membro'}</button></div><div className="team-grid">{data.team.map((person, index) => { const held = data.items.filter(item => item.status === 'Em uso' && item.holder === person); return <article className="team-card" key={`${person}-${index}`}><div className={`team-avatar avatar-${index % 4}`}>{initials(person)}</div><div><span className="team-number">MEMBRO {String(index + 1).padStart(2, '0')}</span><h3>{person}</h3><p>{held.length} {held.length === 1 ? 'item em uso' : 'itens em uso'}</p></div><span className="team-count">{String(held.length).padStart(2, '0')}</span>{held.length > 0 && <div className="team-items">{held.map(item => <span key={item.id}>{item.id} · {item.name}</span>)}</div>}</article>; })}</div>{!data.team.length && <Empty text="Sua equipe ainda não tem membros cadastrados." action={() => setModal('team')} label="Cadastrar primeiro membro" />}</section>}
      {page === 'Configurações' && <Settings key={`${data.settings.organization}-${data.settings.prefix}`} settings={data.settings} theme={theme} onTheme={setTheme} onSave={saveSettings} onClearCache={clearLocalCache} onResetPassword={resetPassword} onLogout={logout} onExport={exportBackup} onImport={() => importRef.current?.click()} session={session} saving={saving} />}
      </div></main>
    <nav className="mobile-nav" aria-label="Navegação principal">{nav.map(({ name, short, icon: Icon }) => <button key={name} className={page === name ? 'active' : ''} onClick={() => navigate(name)}><Icon size={20} /><span>{short}</span></button>)}</nav>
    <input ref={importRef} type="file" accept="application/json,.json" onChange={importBackup} hidden />
    {modal === 'add' && <ItemForm nextTag={nextTag} onClose={() => setModal(null)} onSave={saveItem} saving={saving} />}
    {modal === 'edit' && selected && <ItemForm item={selected} onClose={() => setModal(null)} onSave={saveItem} saving={saving} />}
    {modal === 'team' && <TeamForm team={data.team} onClose={() => setModal(null)} onSave={saveTeam} saving={saving} />}
    {modal === 'scan' && <Scanner onScan={scan} prefix={data.settings.prefix} onClose={() => setModal(null)} />}
    {modal === 'label' && selected && <LabelModal item={selected} organization={data.settings.organization} onClose={() => setModal(null)} />}
    {modal === 'movement' && selected && <MovementForm item={selected} team={data.team} currentUser={session.name} onClose={() => setModal(null)} onSave={saveMovement} saving={saving} />}
    {modal === 'withdraw-select' && <Modal title="Nova retirada" subtitle="Escolha um equipamento disponível para continuar." onClose={() => setModal(null)}><div className="withdraw-list">{data.items.filter(item => item.status === 'Disponível').map(item => <button key={item.id} onClick={() => openItem(item, 'movement')}><ItemIcon category={item.category} /><span><strong>{item.name}</strong><small>{item.id} · {item.category}</small></span><ChevronRight size={18} /></button>)}{!counts.available && <Empty text="Não há equipamentos disponíveis para retirada." />}</div></Modal>}
    {modal === 'detail' && selected && <Modal title="Detalhes do equipamento" subtitle="Informações e ações do item." onClose={() => setModal(null)}><div className="detail-header"><ItemIcon category={selected.category} /><div><h3>{selected.name}</h3><p>{selected.category} · {selected.type}</p></div><Status value={selected.status} /></div><div className="detail-grid"><div><small>TAG DO EQUIPAMENTO</small><strong>{selected.id}</strong></div><div><small>RESPONSÁVEL</small><strong>{selected.holder || 'Não atribuído'}</strong></div>{selected.destination && <div><small>DESTINO</small><strong>{selected.destination}</strong></div>}{selected.expectedReturn && <div><small>RETORNO PREVISTO</small><strong>{dateLabel(selected.expectedReturn)}</strong></div>}{selected.detail && <div><small>DESCRIÇÃO</small><strong>{selected.detail}</strong></div>}</div>{selected.subitems?.length > 0 && <div className="subitems"><small>ITENS DO KIT</small>{selected.subitems.map((subitem, index) => <span key={`${subitem}-${index}`}><Check size={14} />{subitem}</span>)}</div>}<div className="modal-actions detail-actions"><button className="button secondary" onClick={() => setModal('label')}><QrCode size={17} /> Ver etiqueta</button><button className="button secondary" onClick={() => setModal('edit')}><Pencil size={17} /> Editar</button>{selected.status === 'Manutenção' ? <button className="button primary" onClick={() => releaseMaintenance(selected)}><Check size={17} /> Marcar disponível</button> : <button className="button primary" onClick={() => setModal('movement')}>{selected.status === 'Em uso' ? 'Registrar devolução' : 'Registrar retirada'}</button>}</div></Modal>}
    {modal === 'receipt' && receipt && <Modal title="Movimentação registrada" subtitle="Tudo certo! O inventário foi atualizado." onClose={() => setModal(null)}><div className="receipt-success"><span><Check size={26} /></span><h3>{receipt.kind} confirmada</h3><p>{receipt.itemName} · {receipt.itemId}</p></div><div className="detail-grid"><div><small>RESPONSÁVEL</small><strong>{receipt.person}</strong></div><div><small>DATA</small><strong>{dateLabel(receipt.date)}</strong></div>{receipt.destination && <div><small>DESTINO</small><strong>{receipt.destination}</strong></div>}{receipt.expectedReturn && <div><small>RETORNO PREVISTO</small><strong>{dateLabel(receipt.expectedReturn)}</strong></div>}</div><div className="modal-actions"><button className="button secondary" onClick={() => setModal(null)}>Concluído</button><a className="button primary" href={whatsappUrl(receipt, data.settings.organization)} target="_blank" rel="noreferrer">Enviar pelo WhatsApp <ArrowUpRight size={16} /></a></div></Modal>}
  </div>;
}

export default App;
