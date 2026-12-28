import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Modal } from './Modal';
import { categories } from '../data/initialData';

export function ItemForm({ item, onClose, onSave, nextTag, saving }) {
  const editing = Boolean(item);
  const [form, setForm] = useState({ name: item?.name || '', category: item?.category || 'Câmera', type: item?.type || 'Individual', detail: item?.detail || '', subitems: item?.subitems?.join('\n') || '' });
  const change = event => setForm({ ...form, [event.target.name]: event.target.value });
  return <Modal title={editing ? 'Editar equipamento' : 'Novo equipamento ou kit'} subtitle="Mantenha seu inventário sempre atualizado." onClose={onClose}>
    <form onSubmit={event => { event.preventDefault(); if (!form.name.trim()) return; onSave({ ...item, ...form, name: form.name.trim(), subitems: form.type === 'Kit' ? form.subitems.split('\n').map(value => value.trim()).filter(Boolean) : [], id: item?.id || nextTag, status: item?.status || 'Disponível', createdAt: item?.createdAt || new Date().toISOString() }); }}>
      <div className="tag-preview"><span>{editing ? 'TAG DO EQUIPAMENTO' : 'TAG PREVISTA'}</span><strong>{item?.id || nextTag}</strong></div>
      <label>Nome do equipamento <span className="required">*</span><input name="name" value={form.name} onChange={change} placeholder="Ex.: Câmera Blackmagic 4K" required maxLength="100" /></label>
      <div className="form-grid"><label>Categoria<select name="category" value={form.category} onChange={change}>{categories.map(category => <option key={category}>{category}</option>)}</select></label><label>Tipo<select name="type" value={form.type} onChange={change}><option>Individual</option><option>Kit</option></select></label></div>
      <label>Descrição <span className="optional">(opcional)</span><input name="detail" value={form.detail} onChange={change} placeholder="Marca, modelo ou detalhes" /></label>
      {form.type === 'Kit' && <label>Subitens do kit <span className="optional">(um por linha)</span><textarea name="subitems" value={form.subitems} onChange={change} placeholder={'Lente\nBaterias\nCarregador'} rows="4" /></label>}
      <div className="modal-actions"><button type="button" className="button secondary" onClick={onClose}>Cancelar</button><button className="button primary" disabled={saving}><Plus size={17} /> {saving ? 'Salvando...' : editing ? 'Salvar alterações' : 'Cadastrar item'}</button></div>
    </form>
  </Modal>;
}

export function MovementForm({ item, team, currentUser, onClose, onSave, saving }) {
  const returning = item.status === 'Em uso';
  const [form, setForm] = useState({ person: currentUser || '', destination: returning ? item.destination || '' : '', expectedReturn: returning ? item.expectedReturn || '' : '', notes: '', damaged: false, photo: '' });
  const people = [...new Set([currentUser, ...team, item.holder].filter(Boolean))];
  const [photoError, setPhotoError] = useState('');
  const [reading, setReading] = useState(false);
  const change = event => setForm({ ...form, [event.target.name]: event.target.type === 'checkbox' ? event.target.checked : event.target.value });
  function handlePhoto(event) {
    const file = event.target.files?.[0];
    setForm(previous => ({ ...previous, photo: '' }));
    setPhotoError('');
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type) || file.size > 500000) { setPhotoError('Use uma imagem JPEG, PNG, WebP ou GIF de até 500 KB.'); event.target.value = ''; return; }
    setReading(true);
    const reader = new FileReader();
    reader.onload = () => { setForm(previous => ({ ...previous, photo: reader.result })); setReading(false); };
    reader.onerror = () => { setPhotoError('Não foi possível ler a foto.'); setReading(false); };
    reader.readAsDataURL(file);
  }
  return <Modal title={returning ? 'Registrar devolução' : 'Registrar retirada'} subtitle={`${item.name} · ${item.id}`} onClose={onClose}>
    <form onSubmit={event => { event.preventDefault(); if (!photoError && !reading) onSave(form, returning); }}>
      <label>{returning ? 'Responsável pela devolução' : 'Quem está retirando?'} <span className="required">*</span><select name="person" value={form.person} onChange={change} required><option value="">Selecione um membro da equipe</option>{people.map(person => <option key={person} value={person}>{person}</option>)}</select></label>
      {!returning && <><label>Destino <span className="required">*</span><input name="destination" value={form.destination} onChange={change} placeholder="Ex.: Estúdio, Externa, Pouso Alegre" required /></label><label>Previsão de retorno <span className="required">*</span><input type="date" name="expectedReturn" value={form.expectedReturn} onChange={change} required /></label></>}
      <label>Observações <span className="optional">(opcional)</span><textarea name="notes" value={form.notes} onChange={change} placeholder="Alguma informação importante?" rows="3" /></label>
      {returning && <label className="checkbox-label"><input type="checkbox" name="damaged" checked={form.damaged} onChange={change} /> Registrar avaria e enviar para manutenção</label>}
      <label>Foto de avaria <span className="optional">(opcional, até 500 KB)</span><input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={handlePhoto} /></label>
      {form.photo && <img className="photo-preview" src={form.photo} alt="Prévia da foto de avaria" />}
      {photoError && <p className="form-message" role="alert">{photoError}</p>}
      <div className="modal-actions"><button type="button" className="button secondary" onClick={onClose}>Cancelar</button><button className="button primary" disabled={reading || saving}>{saving ? 'Salvando...' : `Confirmar ${returning ? 'devolução' : 'retirada'}`}</button></div>
    </form>
  </Modal>;
}

export function TeamForm({ team, onClose, onSave, saving }) {
  const [names, setNames] = useState(team.length ? team : ['']);
  const [error, setError] = useState('');
  return <Modal title="Editar equipe" subtitle="Cadastre até 10 pessoas na equipe." onClose={onClose}>
    <form onSubmit={event => { event.preventDefault(); const cleaned = names.map(name => name.trim()); if (cleaned.some(name => !name) || new Set(cleaned.map(name => name.toLocaleLowerCase('pt-BR'))).size !== cleaned.length) { setError('Preencha os nomes com valores diferentes.'); return; } onSave(cleaned); }}>
      <div className="team-form-grid">{names.map((name, index) => <label key={index}>Membro {String(index + 1).padStart(2, '0')}<input value={name} maxLength="80" required onChange={event => setNames(names.map((value, current) => current === index ? event.target.value : value))} /></label>)}</div>
      {names.length < 10 && <button type="button" className="button secondary" onClick={() => setNames([...names, ''])}><Plus size={16} /> Adicionar membro</button>}
      <p className="field-hint">Ao alterar um nome, os itens atualmente atribuídos acompanham a mudança. O histórico permanece inalterado.</p>
      {error && <p className="form-message" role="alert">{error}</p>}
      <div className="modal-actions"><button type="button" className="button secondary" onClick={onClose}>Cancelar</button><button className="button primary" disabled={saving}>{saving ? 'Salvando...' : 'Salvar equipe'}</button></div>
    </form>
  </Modal>;
}
