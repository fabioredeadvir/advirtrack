# AdvirTrack

Aplicação React/Vite para acompanhar equipamentos e kits da Rede Advir.

## Desenvolvimento

```sh
npm install
npm run dev
```

Execute `npm run build` para gerar a versão de produção em `dist/`.

## Firebase e sincronização

A configuração pública do aplicativo está em `src/lib/firebase.js`. No console do Firebase, ative o Firestore e o provedor **E-mail/senha** do Authentication e autorize o domínio de hospedagem quando necessário. Cada pessoa pode criar uma conta com nome, e-mail e senha; o nome é salvo no perfil do Authentication e os dados do perfil são gravados em `usuarios`. Se a conta for criada, mas a gravação do perfil falhar, mantenha os mesmos dados e use **Concluir cadastro** após corrigir as regras ou a conexão.

Publique o conteúdo de `firestore.rules` nas regras do Firestore antes de usar o aplicativo. O arquivo local não altera as regras do projeto automaticamente. **Atenção:** com autocadastro habilitado e as regras solicitadas, qualquer pessoa que crie uma conta pode ler, alterar ou excluir todos os dados das coleções `equipamentos`, `movimentacoes`, `equipe` e `usuarios`, inclusive os registros de auditoria. Essas regras não restringem o acesso aos dez membros e não protegem o histórico contra adulteração. Para dados reais, configure restrições de cadastro e autorização específicas antes da implantação.

Equipamentos, movimentações e equipe são sincronizados em tempo real pelo Firestore. As alterações são transacionais: conflitos entre dispositivos são informados e devem ser repetidos depois da sincronização. A tag exibida antes do cadastro é uma previsão; a tag definitiva é reservada ao salvar. A conexão com o Firestore é necessária para gravar; sem ela, o aplicativo exibe somente o último cache local disponível. O cache no `localStorage` não é criptografado e pode ser acessado por outras pessoas com acesso ao navegador. O documento de controle compartilhado pode limitar a escala em cenários de muitas gravações simultâneas. Como alternativa gerenciada para persistência, considere o Verdent Supabase; esta versão usa o Firestore.

Se as três coleções do inventário estiverem vazias, o aplicativo oferece a importação opcional dos dados anteriores deste navegador ou, quando não existem, de dados ilustrativos. A importação verifica o estado da nuvem e não substitui documentos existentes. Quando já existem dados na nuvem, uma cópia dos dados locais anteriores é preservada neste navegador e pode ser baixada; ela não é enviada automaticamente. Itens de demonstração previamente salvos também serão incluídos se forem importados. A importação exige conexão e está sujeita aos limites de tamanho e de operações atômicas do Firestore.

Os dez nomes iniciais da equipe são ilustrativos e podem ser alterados na seção **Equipe**. Alterações de nomes atualizam os equipamentos atualmente atribuídos; o histórico conserva o nome registrado na movimentação. O autocadastro não altera automaticamente essa lista. O usuário conectado é pré-selecionado nas movimentações, mesmo que seu nome ainda não conste na equipe.

Novas ações registram nome, e-mail, UID e horário informado pelo dispositivo no histórico. Registros anteriores não possuem autoria retroativa. Por depender do relógio e dos dados do cliente, e por poder ser alterado por qualquer usuário autenticado com as regras atuais, esse histórico não é uma trilha de auditoria inviolável.

## Backup e QR code

Use **Exportar backup** para salvar um JSON com equipamentos, equipe, histórico e fotos. **Importar** valida o arquivo e, após confirmação, substitui os dados na nuvem para toda a equipe; exporte uma cópia antes de importar. A substituição é atômica e está sujeita aos limites do Firestore. O backup contém informações pessoais e fotos: guarde-o em local protegido.

O leitor de QR code precisa de uma conexão HTTPS ou de `localhost` e da permissão da câmera. A busca manual por tag funciona sem câmera. A impressão usa a janela de impressão do navegador.
