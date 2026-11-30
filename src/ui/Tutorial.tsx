import { useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  ArrowRight,
  Bell,
  CheckCheck,
  Download,
  LayoutDashboard,
  MessageSquareText,
  Send,
  Sparkles,
  UserRound,
  Users,
} from 'lucide-react';
import { Modal } from './components';
import type { User } from '../domain/models';

interface Step {
  icon: LucideIcon;
  title: string;
  body: string;
}

function stepsFor(user: User, manager: boolean): Step[] {
  if (user.isAdministrator)
    return [
      {
        icon: Sparkles,
        title: 'Bem-vindo, administrador',
        body: 'Este é o painel central do Vercia. Aqui você gerencia gestores, acompanha atividades e mantém os dados seguros.',
      },
      {
        icon: LayoutDashboard,
        title: 'Visão geral',
        body: 'No Dashboard você acompanha instituições, gestores e as últimas movimentações.',
      },
      {
        icon: Users,
        title: 'Gestores',
        body: 'Crie e edite contas de gestor. Cada gestor administra a própria instituição.',
      },
      {
        icon: Download,
        title: 'Backup dos dados',
        body: 'Exporte uma cópia dos dados regularmente. A importação substitui os dados atuais e pode ser desfeita.',
      },
      {
        icon: UserRound,
        title: 'Sua conta',
        body: 'Em Minha conta você atualiza nome, e-mail, telefone e senha.',
      },
    ];
  if (manager)
    return [
      {
        icon: Sparkles,
        title: 'Bem-vindo à gestão',
        body: 'Você agora pode publicar notificações e acompanhar a participação da comunidade.',
      },
      {
        icon: Send,
        title: 'Publique notificações',
        body: 'Envie mensagens para toda a instituição, por categoria ou para pessoas específicas.',
      },
      {
        icon: LayoutDashboard,
        title: 'Acompanhe resultados',
        body: 'Veja aberturas, confirmações de ciência e conversas recebidas.',
      },
      {
        icon: Users,
        title: 'Organize a comunidade',
        body: 'Use Pessoas, Categorias e Convites para manter todos organizados.',
      },
      {
        icon: UserRound,
        title: 'Sua conta',
        body: 'Em Minha conta você atualiza seus dados e altera sua senha.',
      },
    ];
  return [
    {
      icon: Sparkles,
      title: 'Bem-vindo ao Vercia',
      body: 'Aqui você recebe as mensagens da sua instituição e acompanha tudo o que precisa.',
    },
    {
      icon: Bell,
      title: 'Suas notificações',
      body: 'As mensagens aparecem em Mensagens. Abra uma notificação para registrar a leitura.',
    },
    {
      icon: CheckCheck,
      title: 'Confirmação de ciência',
      body: 'Quando a instituição pedir confirmação, arraste a seta para a direita para registrar que você leu e está ciente.',
    },
    {
      icon: MessageSquareText,
      title: 'Converse com a instituição',
      body: 'Dentro da notificação você pode enviar dúvidas ou respostas para a equipe.',
    },
    {
      icon: UserRound,
      title: 'Mantenha seus dados atualizados',
      body: 'Acesse Minha conta para atualizar nome, e-mail, telefone e senha.',
    },
  ];
}

export default function Tutorial({
  user,
  manager,
  onFinish,
}: {
  user: User;
  manager: boolean;
  onFinish: () => void;
}) {
  const steps = stepsFor(user, manager);
  const [index, setIndex] = useState(0);
  const step = steps[index];
  const last = index === steps.length - 1;
  const Icon = step.icon;

  return (
    <Modal title="Conheça o Vercia" onClose={onFinish}>
      <div className="tutorial">
        <span className="tutorial-icon">
          <Icon size={28} />
        </span>
        <span className="eyebrow">
          PASSO {index + 1} DE {steps.length}
        </span>
        <h3>{step.title}</h3>
        <p>{step.body}</p>
        <div className="tutorial-dots" aria-hidden="true">
          {steps.map((_, dot) => (
            <span key={dot} className={dot === index ? 'active' : ''} />
          ))}
        </div>
        <div className="tutorial-actions">
          <button type="button" className="secondary" onClick={onFinish}>
            Pular tutorial
          </button>
          {index > 0 && (
            <button type="button" className="secondary" onClick={() => setIndex(index - 1)}>
              Voltar
            </button>
          )}
          <button
            type="button"
            className="primary"
            onClick={() => (last ? onFinish() : setIndex(index + 1))}
          >
            {last ? 'Começar a usar' : 'Próximo'}
            {!last && <ArrowRight size={16} />}
          </button>
        </div>
      </div>
    </Modal>
  );
}
