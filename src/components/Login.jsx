import { useState } from 'react';
import { ArrowRight, Box, Eye, EyeOff, LockKeyhole, Mail, UserRound } from 'lucide-react';
import { resetPassword, signIn, signUp } from '../lib/firebase';

const TEAM_INVITE_CODE = 'MARANATA';

export default function Login() {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [resume, setResume] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [visible, setVisible] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage('');
    if (mode === 'register' && name.trim().length < 2) { setMessage('Informe seu nome completo.'); return; }
    if (mode === 'register' && inviteCode.trim().toUpperCase() !== TEAM_INVITE_CODE.trim().toUpperCase()) { setMessage('Código de convite inválido. Solicite o código à coordenação da Rede Advir.'); return; }
    setBusy(true);
    try {
      if (mode === 'register') await signUp(name.trim(), email.trim(), password, resume);
      else await signIn(email.trim(), password);
    } catch (error) {
      if (error.code === 'profile-incomplete') { setResume(true); setMessage(error.message); }
      else if (error.code === 'auth/email-already-in-use') setMessage('Este e-mail já está cadastrado. Entre com sua conta ou recupere a senha.');
      else if (error.code === 'auth/weak-password') setMessage('A senha não atende à política de segurança do Firebase.');
      else if (error.code === 'auth/network-request-failed') setMessage('Não foi possível conectar. Verifique sua internet e tente novamente.');
      else setMessage(mode === 'register' ? 'Não foi possível criar a conta. Verifique os dados e tente novamente.' : 'Não foi possível entrar. Confira seu e-mail e sua senha.');
    } finally {
      setBusy(false);
    }
  }

  async function handleReset() {
    if (!email.trim()) return setMessage('Informe seu e-mail para recuperar a senha.');
    try {
      await resetPassword(email);
      setMessage('Se o e-mail estiver cadastrado, você receberá as instruções de recuperação.');
    } catch {
      setMessage('Não foi possível enviar o e-mail de recuperação. Verifique o endereço informado.');
    }
  }

  return <div className="login-page">
    <div className="login-brand"><div className="brand-mark"><Box size={22} strokeWidth={2.2} /></div><span>Advir<span className="brand-light">Track</span><small>REDE ADVIR</small></span></div>
    <div className="login-layout">
      <section className="login-intro">
        <span className="eyebrow"><span className="eyebrow-dot" /> GESTÃO DE EQUIPAMENTOS</span>
        <h1>Seu equipamento.<br /><em>Sempre no lugar certo.</em></h1>
        <p>Mais organização para quem faz tudo acontecer. Acompanhe os equipamentos da Rede Advir em um só lugar.</p>
        <div className="login-visual"><div className="visual-top"><div className="visual-icon"><Box size={24} /></div><span>CONTROLE INTELIGENTE</span><i /></div><div className="visual-lines"><span /><span /><span /></div><div className="visual-bottom"><span><i /> Tudo organizado</span><strong>ADV-001</strong></div></div>
      </section>
      <section className="login-card">
        <div className="login-card-icon"><LockKeyhole size={20} /></div>
        <div className="auth-tabs" role="group" aria-label="Acesso à conta"><button type="button" className={mode === 'login' ? 'selected' : ''} disabled={busy} onClick={() => { setMode('login'); setMessage(''); }}>Entrar</button><button type="button" className={mode === 'register' ? 'selected' : ''} disabled={busy} onClick={() => { setMode('register'); setMessage(''); }}>Criar conta</button></div>
        <span className="overline">{mode === 'login' ? 'BEM-VINDO DE VOLTA' : 'FAÇA PARTE DA EQUIPE'}</span>
        <h2>{mode === 'login' ? 'Acesse sua conta' : 'Crie sua conta'}</h2>
        <p>{mode === 'login' ? 'Entre para acompanhar seu almoxarifado.' : 'Cadastre seus dados para acessar o almoxarifado.'}</p>
        <form onSubmit={handleSubmit}>
          {mode === 'register' && <label>Nome completo<div className="input-icon"><UserRound size={17} /><input type="text" placeholder="Seu nome completo" value={name} onChange={event => setName(event.target.value)} autoComplete="name" minLength="2" maxLength="100" required /></div></label>}
          {mode === 'register' && <label>Código de Convite da Equipe<div className="input-icon"><LockKeyhole size={17} /><input type="text" placeholder="Digite o código de convite" value={inviteCode} onChange={event => setInviteCode(event.target.value)} required /></div></label>}
          <label>E-mail<div className="input-icon"><Mail size={17} /><input type="email" placeholder="seuemail@redeadvir.com" value={email} onChange={event => setEmail(event.target.value)} autoComplete="email" required /></div></label>
          <label>Senha<div className="input-icon"><LockKeyhole size={17} /><input type={visible ? 'text' : 'password'} placeholder="Digite sua senha" value={password} onChange={event => setPassword(event.target.value)} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} minLength={mode === 'register' ? 6 : undefined} required /><button type="button" className="icon-button password-toggle" onClick={() => setVisible(!visible)} aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}>{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label>
          {mode === 'login' ? <div className="forgot"><button type="button" className="text-button" onClick={handleReset}>Esqueci minha senha</button></div> : <div className="forgot"><button type="button" className="text-button" disabled={busy} onClick={() => { setResume(!resume); setMessage(resume ? '' : 'Informe os dados da conta já criada para concluir o cadastro.'); }}>{resume ? 'Criar uma nova conta' : 'Concluir cadastro iniciado'}</button></div>}
          {message && <p className="form-message" role="status">{message}</p>}
          <button className="button primary login-submit" disabled={busy}>{busy ? 'Aguarde...' : mode === 'login' ? 'Entrar na plataforma' : resume ? 'Concluir cadastro' : 'Criar conta'} <ArrowRight size={17} /></button>
        </form>
      </section>
    </div>
    <footer className="login-footer"><span>© {new Date().getFullYear()} Rede Advir. Feito para sua equipe.</span><span>ORGANIZAÇÃO QUE CONECTA</span></footer>
  </div>;
}
