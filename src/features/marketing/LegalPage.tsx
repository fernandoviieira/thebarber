// /privacidade e /termos: Política de Privacidade e Termos de Uso (LGPD, Lei 13.709/2018).
import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Scissors } from 'lucide-react';
import { LEGAL } from '@/lib/legal';

type Kind = 'privacidade' | 'termos';

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="space-y-3">
    <h2 className="text-lg font-semibold tracking-tight text-white">{title}</h2>
    <div className="space-y-3 text-sm leading-relaxed text-zinc-300">{children}</div>
  </section>
);

const List: React.FC<{ items: React.ReactNode[] }> = ({ items }) => (
  <ul className="list-disc pl-5 space-y-1.5">
    {items.map((item, i) => <li key={i}>{item}</li>)}
  </ul>
);

const Email = () => (
  <a href={`mailto:${LEGAL.contactEmail}`} className="text-amber-400 hover:text-amber-300">{LEGAL.contactEmail}</a>
);

const Privacy: React.FC = () => (
  <>
    <Section title="1. Quem somos">
      <p>
        O {LEGAL.brand} é uma plataforma de agendamento e gestão para barbearias, operada por {LEGAL.operatorName}
        {' '}({LEGAL.operatorDocument}). Esta política explica quais dados pessoais tratamos, por que e quais são os seus direitos.
      </p>
      <p>
        Cada barbearia que usa o {LEGAL.brand} decide quais dados dos próprios clientes cadastra e como os usa: para esses
        dados, a barbearia é a <strong>controladora</strong> e o {LEGAL.brand} é o <strong>operador</strong>, que trata os dados
        em nome dela. Para os dados da sua conta na plataforma (login, perfil e segurança), o {LEGAL.brand} é o controlador.
      </p>
    </Section>

    <Section title="2. Dados que tratamos">
      <List items={[
        <><strong>Conta:</strong> nome, e-mail, senha (guardada de forma criptografada) e, se você entrar com o Google, o nome e a foto da sua conta Google.</>,
        <><strong>Contato:</strong> telefone/WhatsApp informado no agendamento ou na lista de espera.</>,
        <><strong>Agendamentos:</strong> serviço, profissional, data, horário, valor, forma de pagamento e status.</>,
        <><strong>Cadastro feito pela barbearia:</strong> nome, telefone, e-mail, data de nascimento, histórico de atendimentos, gastos e pacotes.</>,
        <><strong>Clube de assinatura e pagamentos:</strong> plano, status e datas da assinatura. Os dados do cartão são informados direto ao Stripe e nunca passam pelos nossos servidores.</>,
        <><strong>Dados técnicos:</strong> registros de erro do aplicativo (mensagem, página e navegador), mantidos por até 30 dias, e o endereço IP tratado pelos nossos provedores de infraestrutura e de verificação anti-robô.</>,
      ]} />
    </Section>

    <Section title="3. Para que usamos e com qual base legal">
      <List items={[
        <><strong>Criar sua conta, agendar, cancelar e lembrar do horário</strong> — execução de contrato (art. 7º, V, da LGPD).</>,
        <><strong>Permitir que a barbearia gerencie agenda, caixa, comissões e clientes</strong> — execução de contrato com a barbearia e legítimo interesse (art. 7º, V e IX).</>,
        <><strong>Segurança, prevenção a fraudes e abuso</strong> (como a verificação anti-robô e os limites de agendamento) — legítimo interesse (art. 7º, IX).</>,
        <><strong>Guardar registros de vendas e atendimentos realizados</strong> — cumprimento de obrigação legal e fiscal da barbearia (art. 7º, II).</>,
        <><strong>Corrigir erros e melhorar o aplicativo</strong> — legítimo interesse (art. 7º, IX).</>,
      ]} />
      <p>Não vendemos dados pessoais e não usamos seus dados para publicidade.</p>
    </Section>

    <Section title="4. Com quem compartilhamos">
      <p>Usamos fornecedores que tratam dados apenas para prestar o serviço ao {LEGAL.brand}:</p>
      <List items={[
        <><strong>Supabase</strong> — banco de dados e autenticação (servidores em São Paulo, Brasil).</>,
        <><strong>Vercel</strong> — hospedagem do site e do aplicativo.</>,
        <><strong>Stripe</strong> — processamento de pagamentos e assinaturas.</>,
        <><strong>Cloudflare</strong> — verificação anti-robô (Turnstile) no login e no cadastro.</>,
        <><strong>Google</strong> — login com Google (se você escolher) e geração das análises com IA do painel da barbearia. Para a análise, enviamos só totais de faturamento e o nome dos profissionais, nunca dados de clientes.</>,
        <><strong>Provedor de WhatsApp</strong> — envio de lembretes e avisos de vaga para o número informado.</>,
      ]} />
      <p>
        Alguns desses fornecedores ficam ou mantêm servidores fora do Brasil. Nesses casos, a transferência internacional segue
        o art. 33 da LGPD, com contratos e garantias de proteção de dados oferecidos por eles.
      </p>
      <p>Também podemos compartilhar dados quando a lei ou uma ordem judicial exigir.</p>
    </Section>

    <Section title="5. Por quanto tempo guardamos">
      <List items={[
        'Dados da conta: enquanto a conta existir.',
        'Ao excluir a conta: perfil, lista de espera e assinatura do clube são apagados; agendamentos futuros são cancelados e os que não aconteceram são anonimizados.',
        'Atendimentos já realizados continuam com a barbearia como registro de venda, sem vínculo com a sua conta, pelo prazo exigido pela legislação fiscal.',
        'Registros de erro: até 30 dias.',
      ]} />
    </Section>

    <Section title="6. Seus direitos">
      <p>
        Pela LGPD (art. 18), você pode pedir confirmação de que tratamos seus dados, acesso, correção, anonimização ou exclusão,
        portabilidade, informação sobre com quem compartilhamos e revisão de decisões automatizadas.
      </p>
      <List items={[
        <>No aplicativo, em <strong>Perfil → Privacidade e dados</strong>, você baixa uma cópia dos seus dados e exclui a sua conta.</>,
        <>Para os demais pedidos, escreva para <Email />. Respondemos em até 15 dias.</>,
        <>Para dados que uma barbearia cadastrou sobre você, fale com a própria barbearia ou conosco: encaminhamos o pedido a ela.</>,
      ]} />
      <p>Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).</p>
    </Section>

    <Section title="7. Segurança">
      <p>
        Os dados trafegam com criptografia (HTTPS), as senhas são guardadas com hash e cada barbearia só acessa os próprios dados,
        por regras aplicadas no banco de dados. Nenhum sistema é 100% seguro: se houver um incidente que possa trazer risco a você,
        avisaremos você e a ANPD, como manda a lei.
      </p>
    </Section>

    <Section title="8. Armazenamento no navegador">
      <p>
        Guardamos no seu navegador apenas o necessário para manter você conectado e lembrar a última barbearia visitada.
        Não usamos cookies de publicidade nem de rastreamento.
      </p>
    </Section>

    <Section title="9. Menores de idade">
      <p>A plataforma não é destinada a menores de 18 anos sem o acompanhamento de um responsável.</p>
    </Section>

    <Section title="10. Encarregado e contato">
      <p>Encarregado pelo tratamento de dados pessoais: {LEGAL.operatorName} — <Email />.</p>
    </Section>

    <Section title="11. Mudanças nesta política">
      <p>
        Podemos atualizar esta política. Quando a mudança for relevante, avisaremos no aplicativo. A data da última atualização
        fica no topo desta página.
      </p>
    </Section>
  </>
);

const Terms: React.FC = () => (
  <>
    <Section title="1. O serviço">
      <p>
        O {LEGAL.brand}, operado por {LEGAL.operatorName} ({LEGAL.operatorDocument}), é uma plataforma online que oferece às
        barbearias agenda, caixa, estoque, comissões, clube de assinatura e página de agendamento para os clientes delas.
        Ao criar uma conta ou usar a plataforma, você concorda com estes Termos e com a{' '}
        <Link to="/privacidade" className="text-amber-400 hover:text-amber-300">Política de Privacidade</Link>.
      </p>
    </Section>

    <Section title="2. Conta">
      <List items={[
        'Você precisa informar dados verdadeiros e manter sua senha em sigilo.',
        'Você é responsável pelo que for feito com a sua conta.',
        'Podemos suspender contas usadas para fraude, abuso ou violação destes Termos.',
      ]} />
    </Section>

    <Section title="3. Para barbearias">
      <List items={[
        'A barbearia é responsável pelos serviços que presta, pelos preços, pelo atendimento e pelas regras de cancelamento que configurar.',
        'A barbearia é a controladora dos dados dos próprios clientes e deve ter base legal para cadastrá-los e usá-los, conforme a LGPD.',
        'O teste grátis dura 20 dias. Depois, o uso depende da contratação de um plano, pago pelo Stripe. Sem plano ativo, o acesso ao painel pode ser bloqueado; os dados ficam guardados para você retomar.',
        'Para encerrar a barbearia e excluir a conta de dono, fale com o suporte. Antes da exclusão, você pode pedir uma cópia dos dados.',
        'As análises com IA são sugestões automáticas e não substituem a avaliação de um profissional.',
      ]} />
    </Section>

    <Section title="4. Para clientes das barbearias">
      <List items={[
        'O agendamento é um compromisso entre você e a barbearia. Se não puder ir, cancele pelo aplicativo dentro do prazo que a barbearia definir.',
        'Para evitar abuso, há limite de agendamentos em aberto por pessoa.',
        'O clube de assinatura é contratado com a barbearia e cobrado de forma recorrente pelo Stripe até ser cancelado. Ao excluir sua conta, a assinatura do clube é cancelada.',
      ]} />
    </Section>

    <Section title="5. Uso proibido">
      <List items={[
        'Usar a plataforma para enviar spam, se passar por outra pessoa ou cadastrar dados de terceiros sem autorização.',
        'Tentar acessar dados de outras barbearias ou contas, burlar limites ou atacar o sistema.',
        'Usar robôs ou automações para criar contas ou agendamentos.',
      ]} />
    </Section>

    <Section title="6. Disponibilidade e responsabilidade">
      <p>
        Trabalhamos para manter a plataforma no ar e os dados seguros, mas não garantimos funcionamento sem interrupções.
        Não respondemos por prejuízos indiretos, lucros cessantes ou por falhas de serviços de terceiros (como provedores de
        pagamento, WhatsApp ou internet). Nada nestes Termos limita direitos garantidos pelo Código de Defesa do Consumidor.
      </p>
    </Section>

    <Section title="7. Mudanças nos Termos">
      <p>
        Podemos atualizar estes Termos. Quando a mudança for relevante, avisaremos no aplicativo antes de ela valer.
      </p>
    </Section>

    <Section title="8. Lei e foro">
      <p>
        Estes Termos seguem a lei brasileira. Fica eleito o foro de {LEGAL.forumCity}, ressalvado o direito do consumidor de
        propor ação no foro do seu domicílio.
      </p>
    </Section>

    <Section title="9. Contato">
      <p>Dúvidas e pedidos: <Email />.</p>
    </Section>
  </>
);

const LegalPage: React.FC<{ kind: Kind }> = ({ kind }) => {
  const title = kind === 'privacidade' ? 'Política de Privacidade' : 'Termos de Uso';

  React.useEffect(() => {
    document.title = `${title} · ${LEGAL.brand}`;
    window.scrollTo(0, 0);
  }, [title]);

  return (
    <div className="min-h-screen bg-zinc-950 text-white">
      <div className="max-w-2xl mx-auto px-6 py-10">
        <div className="flex items-center justify-between mb-10">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-lg bg-amber-500 text-zinc-950 flex items-center justify-center">
              <Scissors size={18} />
            </span>
            <span className="font-semibold">{LEGAL.brand}</span>
          </Link>
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? window.history.back() : window.location.assign('/'))}
            className="flex items-center gap-1.5 text-sm text-zinc-400 hover:text-white transition-colors"
          >
            <ArrowLeft size={16} /> Voltar
          </button>
        </div>

        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-2 text-sm text-zinc-500">Última atualização: {LEGAL.updatedAt}</p>

        <div className="mt-10 space-y-10">
          {kind === 'privacidade' ? <Privacy /> : <Terms />}
        </div>

        <p className="mt-14 pt-6 border-t border-zinc-800 text-xs text-zinc-500">
          {kind === 'privacidade'
            ? <>Veja também os <Link to="/termos" className="text-zinc-300 hover:text-white">Termos de Uso</Link>.</>
            : <>Veja também a <Link to="/privacidade" className="text-zinc-300 hover:text-white">Política de Privacidade</Link>.</>}
        </p>
      </div>
    </div>
  );
};

export default LegalPage;
