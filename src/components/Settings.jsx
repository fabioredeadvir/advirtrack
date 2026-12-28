import { useState } from 'react';
import { Download, LogOut, Moon, Sun, Trash2, Upload } from 'lucide-react';

export default function Settings({ settings, theme, onTheme, onSave, onClearCache, onResetPassword, onLogout, onExport, onImport, session, saving }) {
  const [organization, setOrganization] = useState(settings.organization);
  const [prefix, setPrefix] = useState(settings.prefix);
  const [message, setMessage] = useState('');
  const [resetting, setResetting] = useState(false);

  async function resetPassword() {
    if (!session.email || resetting) return;
    setResetting(true);
    setMessage('');
    try {
      await onResetPassword(session.email);
      setMessage('Se o e-mail estiver cadastrado, você receberá as instruções para redefinir sua senha.');
    } catch {
      setMessage('Não foi possível enviar o e-mail. Verifique sua conexão e tente novamente.');
    } finally {
      setResetting(false);
    }
  }

  return <div className="settings-grid">
    <section className="settings-card"><div className="section-kicker">DO SEU JEITO</div><h2>Aparência</h2><p>Escolha o tema deste navegador.</p><div className="theme-options"><button type="button" className={`theme-option ${theme === 'light' ? 'selected' : ''}`} onClick={() => onTheme('light')} aria-pressed={theme === 'light'}><Sun size={18} /> Modo claro</button><button type="button" className={`theme-option ${theme === 'dark' ? 'selected' : ''}`} onClick={() => onTheme('dark')} aria-pressed={theme === 'dark'}><Moon size={18} /> Modo escuro</button></div></section>
    <section className="settings-card"><div className="section-kicker">PARA TODA A EQUIPE</div><h2>Preferências do sistema</h2><p>Essas preferências são compartilhadas na nuvem. As etiquetas existentes não são alteradas.</p><form onSubmit={event => { event.preventDefault(); onSave({ organization: organization.trim(), prefix: prefix.trim().toUpperCase() }); }}><label>Nome da organização<input value={organization} onChange={event => setOrganization(event.target.value)} maxLength="100" required /></label><label>Prefixo das etiquetas QR<input value={prefix} onChange={event => setPrefix(event.target.value.toUpperCase())} pattern="[A-Z][A-Z0-9]{0,11}" maxLength="12" required /><span className="field-hint">Comece com uma letra; use até 12 letras ou números.</span></label><button className="button primary" disabled={saving || !organization.trim()}>{saving ? 'Salvando...' : 'Salvar preferências'}</button></form><div className="settings-divider" /><button className="button secondary" onClick={onClearCache}><Trash2 size={16} /> Limpar cache local</button><p className="settings-hint">Não apaga os dados da nuvem nem as preferências deste navegador.</p></section>
    <section className="settings-card"><div className="section-kicker">SEU ACESSO</div><h2>Conta</h2><div className="settings-account"><strong>{session.name}</strong><span>{session.email}</span></div><div className="settings-actions"><button className="button secondary" disabled={!session.email || resetting} onClick={resetPassword}>{resetting ? 'Enviando...' : 'Redefinir senha por e-mail'}</button><button className="button secondary" onClick={onLogout}><LogOut size={16} /> Sair</button></div>{message && <p className="settings-feedback" role="status">{message}</p>}</section>
    <section className="settings-card"><div className="section-kicker">SEUS DADOS</div><h2>Backup</h2><p>Exporte uma cópia ou importe um backup JSON para toda a equipe.</p><div className="settings-actions"><button className="button primary" onClick={onExport}><Download size={16} /> Exportar JSON</button><button className="button secondary" onClick={onImport}><Upload size={16} /> Importar JSON</button></div></section>
  </div>;
}
