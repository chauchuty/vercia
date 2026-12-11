# Vercia

Comunicação escolar em React + TypeScript. Gestores administram pessoas, categorias e convites e publicam notificações com ciência opcional. Usuários acessam por e-mail e senha, abrem mensagens e confirmam ciência quando solicitado.

## Executar

```sh
npm install
npm run dev
```

Abra o endereço exibido pelo Vite. A base inicia somente com o usuário Administrador, sem instituições, vínculos, categorias, convites ou notificações. Entre com `administrador@vercia.local` e senha inicial `Administrador123!`. Após o login, o administrador cria e edita contas de gestor, pode redefinir suas senhas e acompanha as atividades registradas. Cada gestor pode cadastrar várias instituições, informando nome, sigla de exatamente 4 letras ou números, cor de referência, telefone e e-mail; o endereço é opcional. Ao entrar, seleciona a instituição que deseja administrar; esses dados podem ser alterados posteriormente. A sigla é convertida para maiúsculas e aparece com a cor escolhida na identificação da instituição. Altere a senha inicial em Minha conta. Requer navegador moderno e localhost ou HTTPS para a Web Crypto API.

```sh
npm run build
npm test
```

Para testar o PWA (service worker e instalação), rode `npm run build` e depois `npm run preview`. O service worker só é gerado no build de produção e exige HTTPS ou localhost.

## PWA

O build gera `manifest.webmanifest`, `sw.js` e ícones em `public/icons` (regerados por `node scripts/generate-icons.mjs`). O app pode ser instalado na tela inicial e abre offline com os dados salvos neste dispositivo, mostrando o estado “Sem conexão” e um botão para tentar novamente. Publicar, conversar, confirmar ciência e qualquer alteração no banco compartilhado dependem de conexão: sem ela, o app avisa e não grava, em vez de descartar a alteração ao reconectar.

## Fluxo de uso

1. Entre com a conta Administrador e crie uma conta de gestor. Entre com essa conta para criar, selecionar e configurar instituições.
2. O gestor cria categorias e gera convites de usuário pelo e-mail das pessoas, escolhendo categorias e, opcionalmente, a data final de acesso. O acesso é válido até o fim do dia selecionado no horário local do navegador; a validade do link de convite é independente.
3. Copie o link do convite e saia da conta gestora. Abra o link no **mesmo navegador e origem** para cadastrar o usuário ou entrar em uma conta existente. Não existe SMTP.
4. Entre novamente como gestor, ajuste categorias e validade na tela Pessoas se necessário e publique uma notificação para todos, para categorias ou para pessoas selecionadas individualmente.
5. Entre como destinatário. A caixa mostra somente o título e o ícone de prioridade. Abra para registrar acesso e confirme ciência, se solicitado.
6. Consulte as aberturas e confirmações na tela Notificações do gestor.

A aba Relatórios do administrador mostra os gestores, suas instituições, contagens por instituição e atividades registradas neste navegador. O painel do administrador registra alterações feitas por gestores em instituições, vínculos, categorias, convites e notificações a partir desta atualização. O histórico fica no mesmo armazenamento local e não recupera atividades anteriores.

O gestor pode buscar pessoas por nome ou e-mail ao selecionar destinatários individuais. Apenas usuários com acesso ativo à instituição podem ser selecionados para publicação. O gestor pode editar mensagens publicadas e seus destinatários; a versão anterior e seus registros são mantidos no histórico. Ao alterar conteúdo, prioridade ou exigência de confirmação, as leituras e confirmações da nova versão são reiniciadas. Uma pessoa em várias categorias recebe apenas uma entrega. Rascunhos podem ser editados e excluídos; publicações podem ser editadas, arquivadas e desarquivadas. Categorias e vínculos podem ser desativados. O último gestor ativo não pode ser removido. Uma conta pode aceitar convites de mais de uma instituição, com seleção de instituição na barra lateral.

A área do usuário é adaptada para celular: reúne as notificações em cartões, com filtros para mensagens não lidas e confirmações pendentes, acesso à conta e troca de instituição quando necessário.

## Organização

- `src/domain`: modelos e vocabulário do negócio.
- `src/application`: autenticação, publicação, autorização e registros de leitura/ciência.
- `src/data`: persistência versionada (LocalStorage/Firestore) e sessão por aba no SessionStorage.
- `src/ui`: interface responsiva e componentes compartilhados.

## Banco de dados compartilhado (Firebase)

O Vercia pode usar um banco no Firestore para compartilhar a mesma base entre dispositivos e navegadores. Configure as variáveis de ambiente a partir de `.env.example` (copie para `.env.local`) com os dados do projeto Web do Firebase. Sem essas variáveis o app continua funcionando apenas com o armazenamento local.

1. No Console do Firebase, ative **Authentication → Sign-in method → Anônimo**.
2. Ative o **Cloud Firestore** (Firebase Console → Firestore Database → criar banco em modo de produção).
3. Publique as regras de segurança com `npx firebase-tools deploy --only firestore:rules` (ou cole o conteúdo de `firestore.rules` no Console). Elas exigem uma sessão do Firebase e bloqueiam qualquer outra coleção.
4. Rode `npm run firebase:check` para confirmar login anônimo e acesso ao documento; depois `npm run dev`. A base inteira fica no documento `databases/vercia` (configurável por `VITE_FIREBASE_DATABASE_DOC`) e é sincronizada em tempo real entre as abas e dispositivos abertos.

A cópia local continua sendo gravada como cache/fallback: o app espera a leitura inicial do Firestore (tela “Conectando ao banco compartilhado…”) antes de liberar o uso; se essa leitura falhar, ele entra em modo local e **não envia** alterações ao Firestore, para não sobrescrever dados de outros usuários. Abra a URL com `?local=1` para forçar o modo somente-local (os testes E2E usam esse modo para não tocar no banco compartilhado).

Limitações atuais do modo compartilhado: a autenticação do Firebase é anônima, então as regras só garantem que há uma sessão — a separação entre administrador, gestores e usuários acontece na aplicação. A base é salva como um único documento, sujeito ao limite de 1 MiB do Firestore. Cada gravação leva um número de revisão: se outra pessoa gravar antes, a alteração é recusada e a versão mais recente é recarregada, em vez de sobrescrever o trabalho dela. As próximas etapas migram a autenticação para e-mail/senha do Firebase e dividem os dados em coleções com regras por perfil.

Senhas são derivadas com PBKDF2/SHA-256, salt individual e 210 mil iterações. A troca de senha exige a senha atual; o gestor pode redefinir a senha de uma conta vinculada, com aviso de que a conta é compartilhada entre instituições.

Usuários podem iniciar uma conversa privada por destinatário dentro de uma notificação, e o gestor pode responder no relatório da notificação. Sem o Firebase configurado, essas mensagens ficam apenas no armazenamento local deste navegador; com o banco compartilhado, acompanham a base sincronizada.

## Limites desta versão

Este é um frontend: sem o Firebase configurado, dados, convites e permissões podem ser alterados por quem controla o navegador. Mesmo com o banco compartilhado, a autorização ainda é aplicada no cliente e as regras do Firestore apenas exigem uma sessão anônima, então não há segurança de servidor e não se deve armazenar dados pessoais reais em produção. Não há envio de e-mails, recuperação automática de senha nem notificações push. Limpar os dados do site apaga o cache local (a base compartilhada permanece). Senhas alteradas não revogam sessões já abertas em outras abas.

A interface usa fontes do Google Fonts com fallback local; os fluxos e dados funcionam sem serviços de backend. A credencial inicial do Administrador é pública e serve apenas para este protótipo local; o armazenamento contém somente seu hash, não a senha em texto puro.

## Acessibilidade

As telas de entrada, administração, gestão e relatórios foram verificadas com o axe-core nos temas claro e escuro, sem violações das regras WCAG 2.1 A/AA: contraste de texto, rótulos acessíveis e nomes que correspondem ao conteúdo visível. O tema escuro usa cores de apoio próprias para manter a leitura confortável. A ferramenta fica em `devDependencies` (`axe-core`) para novas verificações.

## Validação no navegador

Com o servidor de desenvolvimento ativo em `http://localhost:5173`, execute:

```sh
npm run test:e2e
```

O teste usa Chromium em `/usr/bin/chromium`. Em outro ambiente, informe o caminho com `CHROMIUM_PATH=/caminho/para/chromium npm run test:e2e`. Ele utiliza um contexto isolado e descarta seus dados ao encerrar, sem preencher a base de uso da aplicação. Verifica login, abertura, confirmação de ciência, persistência, modo escuro e layout em celular com dados de teste isolados. Capturas ficam em `work/`, ignorada pelo Git.

O GitHub Actions valida TypeScript, build, testes de regras e formatação a cada push e pull request.

## Reinício da base nesta atualização

A versão 2 do armazenamento substitui a base local anterior uma única vez: remove a chave `vercia.database.v1`, encerra a sessão antiga e cria `vercia.database.v2` contendo apenas o Administrador. Os dados criados a partir desta versão são preservados nas próximas aberturas. Os testes de navegador usam dados isolados e não adicionam exemplos à aplicação.

Instituições cadastradas antes da inclusão de sigla e cor são preservadas: recebem uma sigla derivada do nome e a cor verde padrão. Nenhuma base é reiniciada por esta feature.

O tema claro é o padrão; as preferências de tema claro ou escuro são salvas neste navegador. Gestores podem escolher entre 12 temáticas visuais para cada instituição; o dashboard do usuário aplica a ilustração e a paleta da instituição selecionada. Administradores não participam de instituições; gestores podem criar e administrar várias instituições. Convites antigos de gestor não podem mais ser aceitos.
