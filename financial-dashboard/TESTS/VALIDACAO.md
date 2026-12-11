# Validação e manutenção do dashboard financeiro

Este roteiro distingue verificações automáticas offline de testes manuais em um
ambiente Supabase de teste, isolado dos dados pessoais. Não é uma autorização
para implantar, alterar permissões ou executar SQL em produção.

## 1. Testes automáticos

Requisito: Node.js 22 (não há dependências npm para instalar).
Na pasta `financial-dashboard`, execute:

```sh
node --test TESTS/regression.test.mjs
```

O teste cria uma cópia temporária dos módulos JavaScript e substitui o
cliente externo do Supabase por um objeto simulado. Não solicita tokens, não
consulta a rede e não grava dados no banco. O teste estrutural lê o código
original e verifica sintaxe JS, referências locais, versões de importação,
IDs, labels e rotas HTML. O teste de movimentações usa a interface real com
DOM simulado, sem navegador: registra uma despesa de janeiro com a lista em
fevereiro, perde a resposta após gravar, verifica janeiro e Todos, mantém o
bloqueio durante duas falhas de recarga e libera após uma recarga bem-sucedida.
Confere a presença do registro, uma única escrita simulada e que a ação rápida
não reabre o formulário automaticamente. Não substitui um teste de navegador.

O workflow `.github/workflows/financial-dashboard-checks.yml` executa
os mesmos testes quando alterações do dashboard forem enviadas às branches
`main` ou `financial-dashboard` ou a um pull request. Não usa secrets, não
faz deploy e tem permissões de leitura. Depende de GitHub Actions habilitado e
dos limites do plano; não habilitar faturamento para fazê-lo funcionar.
Após aprovação e publicação, conferir o resultado na aba Actions. O workflow
não torna automaticamente a verificação obrigatória para merges: isso depende
de configuração separada do repositório, que não faz parte deste patch.

Validação local relatada pela usuária em 10/12/2026: 15/15 testes aprovados
com Node.js 24 na revisão a5c5950 (14/14 na versão anterior, Node.js 22.16.0).
Em uma cópia de teste, remover a correção da Parte 4 fez o novo teste falhar,
confirmando que detecta a regressão. A alteração experimental não integra
o código publicado.

Evidência de 10/12/2026: [execução 48632751941](https://github.com/AlanaRib/PROJECTS/actions/runs/48632751941),
commit `a5c5950`, branch `financial-dashboard`, job `regression` e etapa
`Offline regression checks` concluídos com sucesso. Não comprova RLS, SQL,
carregamento normal no navegador nem validação visual.

Evidência de 11/12/2026: [execução 48777785460](https://github.com/AlanaRib/PROJECTS/actions/runs/48777785460),
commit `dff827a`, branch `main`, após o merge do PR #5, concluída com
sucesso. O resultado não comprova a aplicação das migrações nem RLS real.

## 2. Checklist de ambiente (todos pendentes até execução registrada)

Use contas e dados sintéticos em um ambiente descartável. Não copie registros,
chaves privadas, e-mails pessoais ou capturas contendo dados financeiros para
logs, GitHub ou arquivos de testes. Nunca use `service_role` no navegador.
Antes de testar migrações ou alterar dados existentes, faça backup privado e
confirme que a restauração é possível em ambiente separado.

| Caso | Resultado esperado |
| --- | --- |
| Conferir migrações 01, 02, 02a, 03 e 04 já aplicadas | Aplicar somente as faltantes, em ordem; não repetir migrações por tentativa |
| Executar DATABASE/TESTS/04_integrity_checks.sql como administrador | Nenhuma exceção; verificação estrutural e de saldos concluída |
| Conferir migração 05_income.sql | Aplicar somente se faltante, após verificar 04, em ambiente isolado; validar tabelas, permissões e RPCs |
| Cadastro público no Auth | Desabilitado |
| Abrir index sem sessão | Interface financeira oculta; encaminhamento para login |
| Login de usuário autorizado | Interface disponível e dados apenas do próprio usuário |
| Login de usuário não autorizado | Acesso negado, inclusive após recarregar; sem dados financeiros |
| Consultar e gravar pela API como anônimo/não autorizado | Sem leitura ou alteração de registros; erro ou zero linhas segundo operação |
| Isolamento entre usuários autorizados de teste | Cada usuário lê/altera apenas os próprios registros; FK cruzada rejeitada |
| Revogar autorização durante sessão | Consultas/escritas posteriores bloqueadas por RLS; nova abertura bloqueada |
| Metadados no INSERT/UPDATE direto | Campos protegidos rejeitados; defaults legítimos continuam funcionando |
| CRUD de contas e categorias | Cadastro, edição, ativação e exclusão sem vínculos funcionam |
| Conta/categoria vinculada | Exclusão rejeitada; desativação mantém histórico |
| Data de abertura futura/infinita e saldo NaN via API | Rejeitados pelo banco |
| Movimentações com valor/data/categoria/vínculo inválido | Rejeitadas inclusive por requisição direta |
| Editar movimentação com vínculo inativo existente | Vínculo preservado na mesma função; novo vínculo inativo rejeitado |
| Receitas, despesas e transferências | Valores e saldos conferem com cenário da seção 3 |
| Falha de gravação e recargas consecutivas | Mês do lançamento e Todos; novas gravações só após recarga bem-sucedida |
| Rendimentos: geração mensal, semanal, a cada 14 dias, anual e única | Datas corretas, meses curtos ajustados; gerar novamente não duplica e editar origem preserva snapshots |
| Rendimentos: confirmação, resposta perdida e concorrência | Uma única receita vinculada; valor efetivo afeta saldo uma vez; reconsulta restaura estado |
| Rendimentos: categoria prevista arquivada após geração | Se houver outra categoria de receita ativa, exigir escolha explícita, manter categoria prevista original e registrar a escolhida apenas na receita efetiva; rejeitar categoria inativa, de despesa, inexistente ou de outro proprietário também via RPC; sem categorias de receita ativas, orientar cadastro/reativação |
| Rendimentos: RLS e RPCs | Anônimo, não autorizado e IDs de outro proprietário rejeitados; escrita direta de previsões bloqueada |
| Rendimentos: correção e exclusão | Desfazer restaura previsão e recalcula saldo; exclusão direta da receita vinculada bloqueada; origem com histórico preservada |
| Falha de consulta e mudança rápida de mês | Dados indisponíveis em vez de zero falso; resposta antiga não sobrescreve visão geral |
| Ação rápida após gravação incerta | Lista disponível para conferência; sem abrir formulário automaticamente |
| Login/logout e falhas de rede | Mensagens corretas, sem liberar interface por falha de autorização |
| Navegação, teclado e telas de 320, 390, 768 e 1280 px | Rotas, foco, filtros e diálogos utilizáveis; sem rolagem horizontal da página |
| Arredondamento visual | Estado integrado: token de 24 px; botões, inputs exceto os de cor e selects têm regra de 999 px em base.css; paleta de categorias com 12 px. Conferir cards compactos, foco e ausência de cortes. Uniformização visual definitiva pendente |
| Carregamento normal do navegador | Módulos ES, fonte Nunito, CSS e CDN disponíveis; sem erros de console |

Testar o fluxo de falha de rede no navegador com dados descartáveis. O bloqueio
local após gravação incerta não garante idempotência nem protege contra repetir
uma operação depois de recarregar completamente a página.
A consulta SQL administrativa não substitui RLS testada com sessões reais.

## 3. Cenário financeiro reproduzível

Escolher o mesmo mês e datas válidas, a partir da abertura das duas contas.
Criar A com R$ 100 e B com R$ 50, ambas ativas. Inserir receita de R$ 30 em A,
despesa de R$ 10 em A e transferência de R$ 20 de A para B.

| Verificação | Esperado |
| --- | --- |
| Saldo atual A | R$ 100,00 |
| Saldo atual B | R$ 70,00 |
| Saldo real das contas ativas | R$ 170,00 |
| Receitas realizadas do mês | R$ 30,00 |
| Despesas realizadas do mês | R$ 10,00 |
| Editar despesa de R$ 10 para R$ 15 | A = R$ 95; B = R$ 70; total = R$ 165 |
| Excluir a transferência após a edição | A = R$ 115; B = R$ 50; total = R$ 165 |
| Mudar o filtro para um mês sem movimentações | Totais do mês = R$ 0; saldo atual continua R$ 165 |
| Desativar B | Total ativo = R$ 115; B mantém saldo individual R$ 50 |

Registrar resultados antes de excluir dados de teste; excluir primeiro as
movimentações criadas para este cenário, depois categorias e contas de teste
sem vínculos. Não executar limpeza global nem excluir registros reais.

## 4. Procedimento de manutenção

1. Conferir o commit base e o estado das branches antes de preparar mudanças.
2. Preservar requisitos aprovados. Separar correções, migrações e novos módulos.
3. Atualizar DOCUMENTACAO.txt e README quando escopo/status mudar; atualizar
   testes e checklist conforme o comportamento novo.
4. Executar testes offline, `git diff --check` e `git apply --check` em uma
   cópia limpa da base. Guardar o diff completo e os hashes dos arquivos.
5. Apresentar repositório, branch, arquivos, diff, riscos e testes pendentes.
   Aguardar aprovação explícita antes de commit, push, merge ou outra escrita.
6. Após o commit aprovado, conferir hashes publicados e resultado do workflow.
   Merge somente se autorizado; comparar as mudanças reais entre branches.
7. Realizar validação de ambiente, registrar resultados e só então considerar
   a versão pronta para uso real. Migrações e produção têm aprovação própria.

Para recuperar código após regressão, preservar o histórico e preparar um
`git revert` do commit relevante (merge requer escolha explícita do parent).
Não usar reset/force push em branches compartilhadas. Reverter código não
reverte migrações nem dados; preparar migração corretiva específica, com
backup e validação antes de qualquer execução. Nenhum mecanismo de backup
ou recuperação automática está implementado nesta etapa.

## 5. Registro de execução

Manter o registro em local privado, sem credenciais ou dados pessoais.

| Campo | Preenchimento |
| --- | --- |
| Data e versão/commit | |
| Ambiente (local, teste, produção) | |
| Teste executado | |
| Resultado (passou, falhou, não executado) | |
| Evidência sanitizada | |
| Pendência e próxima ação | |

A aprovação de um patch, um merge e uma execução do workflow são evidências
separadas. Nenhuma delas comprova isoladamente que o Supabase ativo está
seguro ou que a aplicação está pronta para dados reais.
