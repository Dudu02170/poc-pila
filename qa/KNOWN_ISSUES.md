# QA-PILA-001 — Edição perdida ao sair ou recarregar durante o debounce

## Reconfirmação
Em 02caa5c, salvar agenda 120 ms e só depois consulta S/USUARIO. Sair limpa ambos imediatamente. Uma edição seguida de saída no mesmo intervalo deixa a lista antiga na chave do usuário e permite ao callback gravar cesta vazia em pila.estado, sem identificador. Uma recarga antes do callback também perde a edição.
Execução isolada da função salvar real confirmou gravação em estado com cesta vazia depois de limpar usuário/estado. O agendador e o armazenamento dessa reprodução são adaptadores mínimos; isso não é evidência de navegador real. Os novos Selenium exercitam o fluxo corrigido no Chrome/Actions.

## Entrega e aceitação
- salvarAgora cancela e zera o timer e grava o estado atual na chave do usuário atual, mantendo a exclusão original do campo busca.
- Salvar normal continua usando debounce de 120 ms. Sair confirma uma gravação pendente antes de limpar sessão/estado, cancelando o callback que gravaria com outro contexto.
- pagehide confirma somente uma gravação pendente ao trocar documento, incluindo recarga normal no Chrome. Não adiciona serviço, esquema, autenticação real ou envio externo.
- Preserva itens/atributos/quantidades editadas e orçamento; visitante e conta continuam isolados por chave. Reentrada restaura os valores. Não cria pila.estado depois da saída.

## Regressão
14 cenários Selenium: 11 anteriores intactos e três novos. Visitante edita/sai e reentra com lista preservada, conta edita/sai/reautentica sem modificar lista do visitante, e recarga imediata mantém a edição. Conferem todos os atributos da cesta, itens/valores visíveis e ausência da chave anônima após o prazo do callback antigo.
Para entrar deterministicamente no intervalo de 120 ms, os testes disparam dois cliques DOM reais (editar e sair) na mesma tarefa, ou clique e location.reload. Executam handlers reais; não chamam salvar/S/USUARIO, não substituem timers/storage e não aguardam persistência entre edição e saída. Após sair aguardam 250 ms de tempo real para detectar callback indevido. A recarga aguarda documento anterior ficar obsoleto. Não mede velocidade de dois cliques físicos.
Executar cd qa && npm install && npm test (Node 22 e Chrome). Resultado final e artefato JUnit/evidências no PR da correção. Não declarar validado antes do Actions.

## Limites e continuidade
O estado anterior de Armazem não sinalizava falhas de quota/permissão; o tratamento da lista foi entregue em QA-PILA-002 abaixo. Continua sem garantia de gravação com storage indisponível. pagehide depende do ciclo de vida do navegador: não garante persistência em encerramento forçado/crash, nem foi validado em dispositivos móveis/outros navegadores. Sem concorrência entre abas ou backend Java. Referência consultada: https://developer.mozilla.org/en-US/docs/Web/API/Window/pagehide_event.
Reutilização da cesta entregue abaixo. Falha de persistência da lista tratada em QA-PILA-002 abaixo. Próxima pendência: avaliar conflito entre abas antes de ampliar a garantia de preservação entre sessões.
Dependência: branch fix/persistencia-ao-sair parte de qa/test-automation, PR #1 ainda aberto. Revisar/integrar #1 antes de retargetar a correção para main; sem duplicar suíte, merge automático ou force-push. Nenhum AGENTS.md no checkout/ancestrais consultados.

## Ajuste das regressões após a primeira execução
A primeira execução em 55d0eaa passou 11/14 (os 11 anteriores passaram), com três falhas nos testes novos. Duas expectativas da nova automação estavam incorretas: incrementar quantidade também atualiza qtdPlena pela regra existente do catálogo; após cadastro/saída, a aba Criar conta permanece selecionada até tocar Entrar. As regressões agora esperam qtd/qtdPlena incrementadas e selecionam a aba de login como os testes anteriores. Mantêm deepEqual de todos os atributos/itens, verificação de chave e isolamento; código da aplicação não foi alterado para satisfazer esses testes. Execução inicial: https://github.com/Dudu02170/poc-pila/actions/runs/45381081137. Resultado final no PR #2.

## Reutilizar a cesta para outra compra
Entrega: botão Reutilizar esta lista na tela Pagamento, separado de Começar nova compra. Confirma antes de limpar marcações pego/faltou e código. Mantém itens e todos os demais atributos (incluindo qtd/qtdPlena/eco), ordem, perfil/pessoas/dias/restrições/extras, orçamento, filtro de marcas, ajuste e preferência de canal. Limpa corredor/painéis/buscas da compra e abre o modo casa na aba Na cesta. Não remonta a cesta nem faz ajuste automático de preços/quantidades. Executa salvarAgora antes de navegar; reaproveita a correção de QA-PILA-001.

Aceitação: cancelar não altera código, marcações, rota ou armazenamento. Confirmar mantém valores/itens editados após refresh; nova ida ao mercado começa sem itens pegos ou faltantes e sem código anterior. Pagamento sem item marcado continua sem QR; marcar um item permite gerar código pela regra local existente. Não garante unicidade do código aleatório, confirmação de pagamento, histórico ou preço de outra versão do catálogo. Conta mantém sua sessão/chave e não modifica lista do visitante. Começar nova compra preserva o fluxo original de apagar a cesta com confirmação.

Regressão: quatro novos Selenium, total 18 (14 anteriores intactos). Reutilização com perfil não padrão, restrição, quantidade editada, marca barata, pego/faltou, painéis/busca e canal totem; comparação de todos os campos/atributos esperados, nomes/preços/quantidades/total visíveis e recarga. Também cobre novo ciclo de marcação/código, cancelamento sem mudanças, ação antiga de nova compra e conta reutilizando sem itens marcados e sem alterar visitante. Usa UI, confirm e localStorage reais no Chrome/loopback, sem invocar funções internas ou simular pagamento/PDV.

Como testar: cd qa && npm install && npm test (Node 22 e Chrome). Evidência final no PR #2/Actions. Reutiliza fix/persistencia-ao-sair e depende do PR #1 de testes; não duplica mudanças. Limites de quota/permissão, ciclo de vida, concorrência entre abas e outros navegadores continuam os descritos acima. Sem backend Java, dependências novas, dados ou serviços reais.

### Preparação da UI nos testes de reutilização
A primeira execução da reutilização em 9ec8b60 passou 15/18. Três casos pararam no helper de preparação com ElementClickIntercepted: o scroll automático do WebDriver colocou o summary dos painéis sob o rodapé fixo (antes de clicar Reutilizar). A preparação agora rola os dois summary ao centro e executa o clique nativo, mantendo interceptação real, todos os estados e asserções. Não usa clique JavaScript, não oculta/remove o rodapé nem muda código da aplicação. Execução: https://github.com/Dudu02170/poc-pila/actions/runs/45399956798. Resultado final no PR #2.

## QA-PILA-002 — Falha silenciosa de persistência da lista
Reconfirmado em 4b371cd: Armazem.grava ignora exceções e retorna undefined em sucesso/falha. salvarAgora limpa o timer sem manter pendência; Sair limpa usuário/estado mesmo após falha de escrita. A sonda inicial também bloqueava leituras/nova escrita quando seu teste setItem falhava, embora leitura pudesse funcionar.

Entrega: operações de armazenamento usam try/catch por chamada. grava/apaga retornam booleano; ler continua com fallback, mas não depende da sonda de escrita. Remove a sonda em _t e o bloqueio permanente ok, permitindo nova tentativa. salvar marca pendência; salvarAgora só a limpa após sucesso. Falha mostra alerta no cabeçalho com texto simples, dados apenas na memória e Tentar salvar lista. O botão tenta o estado atual na mesma chave; o aviso desaparece após gravação sem erro. Não promete durabilidade ou testa quota real.

Aceitação: escrita falha mantém armazenamento antigo e edição em memória. Retry enquanto bloqueado mantém aviso/pendência; após restaurar acesso grava valores editados e permite refresh. Sair tenta pendência; se falha, mantém sessão, rota e lista para retry. Se remover a sessão falhar, mantém usuário/estado e orienta tocar Sair novamente; não apresenta o botão de salvar como solução dessa remoção. pagehide também tenta uma pendência de escrita anterior, sem garantia em descarte forçado. Reutilizar pode ocorrer em memória quando storage falha: alerta permanece, registro armazenado antigo continua intacto e retry grava a lista reutilizada.

carregarEstado inicia o contexto de usuário sem timer/pendência/aviso antigos. O tratamento novo é da lista e da saída: cadastro/login/sessão lembrada continuam protótipo local e não ganharam garantia de sucesso de gravação de credenciais/sessão. Leitura inacessível/JSON corrompido foi tratada em QA-PILA-003 abaixo. Sem coordenação de concorrência entre abas.

Regressão: cinco novos Selenium, total 23 (18 anteriores intactos): falha de lista, retry falhando/recuperado e refresh; edição/saída no mesmo intervalo com sessão preservada até gravar; conta sem modificar visitante/cadastro; reutilização em memória e retry com todos os campos; remoção de sessão falha/recuperada. Falhas QuotaExceededError/SecurityError são injetadas temporariamente em Storage.prototype somente para a chave alvo; os demais acessos e o armazenamento são reais. Não preenche quota real nem altera permissões do navegador. Usa controles/avisos reais e asserções completas de estado; não chama funções internas. O caso de corrida mantém os dois cliques DOM na mesma tarefa, documentados em QA-PILA-001.

Como testar: cd qa && npm install && npm test (Node 22/Chrome). Sintaxe do script real extraído e dos testes, git diff --check locais; resultado final deve ser conferido no PR #2/Actions. Dependência e branch anteriores mantidas. Sem backend Java, serviços ou dependências novos, dados/credenciais reais ou envios externos.

## QA-PILA-003 — Fallback de leitura podia sobrescrever dados antigos
Reconfirmado em 9debced por inspeção: carregarEstado usava Armazem.ler(..., null), indistinguindo lista ausente de JSON inválido/acesso negado. O estado vazio era editável e salvarAgora podia gravar sobre o conteúdo antigo; formatos JSON válidos com tipos incompatíveis também podiam quebrar a tela.

Entrega: leitura de estado retorna sucesso/valor ou falha, distinguindo chave ausente de conteúdo inválido. Valida contêiner, tipos dos campos conhecidos, números básicos/perfil, arrays/restrições/extras, itens únicos do catálogo com quantidade positiva/atributos opcionais tipados, referências e ajuste ativo. Campos ausentes recebem defaults; metadados desconhecidos são preservados, exceto chaves reservadas de protótipo recusadas. Ajuste inativo legado com quantidades serializadas como objeto vazio continua aceito. Não é migração nem validação exaustiva de todas as regras/preferências.

Falha inicia lista temporária e mostra alerta/Tentar ler lista; todas as escritas de estado ficam bloqueadas para esse contexto. Salvar/reutilizar/saída/pagehide não substituem os bytes antigos. Edições temporárias ficam em memória e Sair não as descarta silenciosamente. Releitura mantém a edição se falhar novamente; quando funcionar, substitui a edição temporária somente após confirmação. Cancelar mantém campos/armazenamento. Releitura válida aplica os dados e abre cesta ou planejamento, sem gravar uma normalização automática.

Regressão: oito novos Selenium, total 31 (23 anteriores intactos). JSON quebrado com montagem temporária, retry ainda inválido e saída bloqueada; quatro estruturas inválidas (contêiner array, quantidade textual, restrições com tipo errado, ajuste ativo incompleto) sem sobrescrita; correção externa fictícia com cancelamento/aceite e restauração de todos os campos/valores; getItem negado para a chave alvo, dados subjacentes preservados e recuperação após restaurar acesso; estado parcial válido com defaults e metadado preservado na próxima gravação. Corrupção usa localStorage real isolado e dados fictícios; somente erro de acesso é injetado no método da chave alvo. Não chama funções internas nem usa permissões reais.

Como testar: cd qa && npm install && npm test (Node 22 e Chrome). Sintaxe do script/testes e git diff --check locais; evidência final no PR #2/Actions. Reutiliza a branch atual e a dependência do PR #1, sem merge automático ou force-push. Sem backend Java, serviços/dependências novos ou dados reais.

Limite da etapa de leitura: não havia cópia/substituição pela interface; recuperação explícita foi entregue abaixo. Lista temporária se perde se fechar/recarregar com leitura ainda bloqueada. Cadastro/sessão não recebem validação nova; outros navegadores e concorrência entre abas continuam pendentes. Cópia/substituição explícita entregues abaixo. Coordenação completa entre abas continua pendente.

## Cópia local e substituição explícita da lista inválida
Entrega: quando a leitura obteve texto inválido (JSON/estrutura), o alerta oferece Baixar cópia local e Usar lista temporária. Não oferece essas ações quando getItem falhou ou não há conteúdo inválido conhecido. Cópia lê somente pila.estado.<usuário atual> no clique e solicita pila-lista-local.json com o conteúdo textual UTF-8 atual, sem parse/reparo/upload/importação. A UI informa solicitação, sem garantir conclusão; usuário deve conferir o arquivo antes de descartar dados.

Usar lista temporária confirma o descarte do conteúdo inválido e preservação dos campos/itens atuais. Após confirmar, relê a chave e compara com o texto inválido observado. Mudança já existente recusa substituição e orienta Tentar ler lista; não troca os campos temporários automaticamente. Falha de leitura/escrita mantém bloqueio, estado antigo e trabalho temporário para nova tentativa. Sucesso grava somente o estado temporário atual na mesma chave, excluindo busca como antes; limpa timer/pendência/bloqueio, sem remontar a cesta ou alterar a sessão/cadastro/outras chaves. Se a lista temporária estiver vazia, a substituição explícita também poderá gravá-la vazia. Cancelar não altera dados.

Uma releitura que continue inválida atualiza a observação de conteúdo para a próxima decisão explícita de recuperação, mantendo a lista temporária. Comparação é sequencial, sem lock/protocolo de escrita entre abas: detecta alterações anteriores à conferência, mas não garante exclusão mútua com escritores simultâneos ou externos. Não é reparo/merge, arquivamento de compra nem garantia de unicidade ou durabilidade.

Regressão: cinco novos Selenium, total 36 (31 anteriores intactos). Arquivo realmente baixado pelo Chrome e conteúdo igual ao texto inválido; cancelamento/aceite mantendo trabalho e outra chave, refresh e sessão; ausência de descarte em leitura negada; falha de escrita/retry; duas abas reais, com uma corrigindo e a outra recusando substituição antiga antes de reler; conta exportando/substituindo somente sua lista, sem alterar visitante/cadastro. Download em diretório isolado por cenário, aguardando arquivo concluído e lendo pelo Node; sem mock de Blob/URL/clique. Falhas getItem/setItem são injetadas somente para a chave alvo; demais acessos e localStorage reais. Arquivos/dados são fictícios no loopback, sem envio externo.

Como testar: cd qa && npm install && npm test (Node 22/Chrome). JUnit, downloads fictícios e evidências em qa/reports/ no artefato do Actions/PR #2. Sintaxe do script, suporte/testes e git diff --check locais; resultado final deve ser conferido no Actions. Branch/dependência anteriores preservadas, sem merge automático ou force-push. Outros navegadores, leitura de todas as versões antigas, coordenação entre abas, importação e backend Java continuam fora desta entrega.

### Sincronização dos testes da recuperação
Primeira execução em 0203859: 34/36, com StaleElementReference em um caso anterior de reutilização e clique no tomate interceptado pelo rodapé no novo caso de duas abas. A localização agora reconsulta elemento/visibilidade quando a referência fica obsoleta e waitText repete somente a leitura nesse caso; nenhuma ação de edição é repetida automaticamente. O tomate é rolado ao centro antes de um único clique nativo. Todas as asserções foram mantidas, sem alteração da aplicação/remoção de overlays ou clique JS para contornar interceptação. Execução: https://github.com/Dudu02170/poc-pila/actions/runs/45466674682. Resultado final no PR #2. Foi necessário um oitavo commit no dia para concluir esta validação; qualidade teve prioridade sobre a meta de sete, sem iniciar outra funcionalidade.

## QA-PILA-004 — Aba desatualizada sobrescrevia lista de outra aba
Reconfirmado em 215c31c por inspeção: salvarAgora escreve S inteiro sem reler a chave do usuário. Apenas a recuperação de texto inválido tinha uma conferência própria. Uma aba com cópia antiga podia sobrescrever edições novas, inclusive por alteração de modo/reutilização que chamasse salvar.

Entrega desta etapa: leitura guarda também o texto bruto conhecido (ou null para chave ausente). Cada gravação da lista do usuário compara a chave atual com esse texto antes de escrever. Diferença bloqueia escrita, conserva S em memória e mostra Recarregar lista salva; não mescla, recarrega ou sobrescreve automaticamente. Sair também mantém o contexto enquanto conflito estiver pendente. Confirmar recarga substitui o trabalho temporário pelos dados atuais; cancelar conserva ambos. Após recarga válida, uma nova edição explícita pode ser gravada. Escrita bem-sucedida e substituição explícita de conteúdo inválido atualizam a referência bruta, sem falso conflito na próxima gravação.

Falha do getItem durante a conferência não escreve e oferece nova tentativa. Se o conteúdo mudou durante a falha, retry detecta conflito. Releitura de conteúdo inválido passa ao bloqueio de leitura/recuperação já existente, mantendo as edições em memória. JSON válido com formatação antiga é comparado sem normalização prévia; campos/defaults continuam como antes.

Cinco novos Selenium, total 41 (36 anteriores intactos): duas abas reais com edição externa, tentativa antiga/saída/cancelamento/recarga e reaplicação explícita; reutilização antiga conservando dados atuais; conteúdo externo inválido preservado e recuperação seguida de outra edição; formatação legada e gravações sucessivas sem falso conflito; getItem negado antes da escrita, mudança externa e retry/recarga. Storage/abas/UI reais no Chrome/loopback; erro getItem é injetado somente na chave alvo e alterações externas inválidas usam fixtures fictícias no storage real. Nenhuma função interna chamada ou cenário anterior removido.

Limites: detecção sequencial de cópia desatualizada, não exclusão mútua. Outra escrita pode ocorrer entre comparação e setItem; não há Web Locks/transação/merge nem protocolo entre versões. Não valida escritores simultâneos, dispositivos ou outros navegadores. Aba ociosa não recebe refresh passivo. O tratamento é da lista de USUARIO (incluindo visitante); cadastro/sessão e estado legado pré-login não ganharam protocolo. Próxima etapa útil: serializar conferência/escrita das versões cooperantes sem perder estado durante espera. Sem backend Java, serviços/dependências novos ou dados reais.

Como testar: cd qa && npm install && npm test (Node 22/Chrome). Sintaxe do script real extraído, testes e git diff --check locais; resultado final no Actions/PR #2. Continua em fix/persistencia-ao-sair, dependente do PR #1, sem merge automático ou force-push.

## Guardar o trabalho pendente antes de recarregar
A detecção de conflito conserva edições só em memória. Confirmar a recarga as substitui, e a cópia de conteúdo inválido existente baixa o armazenamento, não o trabalho desta aba. Entrega: **Baixar lista desta aba** aparece no aviso quando há usuário e edição pendente. Solicita `pila-lista-desta-aba.json`, JSON UTF-8 legível dos campos atuais de S, excluindo busca como na persistência. Não consulta Storage, inclui cadastro/sessão nem faz gravação, reparo, merge ou importação. Os demais campos/metadados da lista são mantidos. O nome difere da cópia do conteúdo salvo inválido.

Aceitação: em conflito, o arquivo guarda a edição local anterior à recarga, enquanto a lista externa permanece intacta. Download não limpa a pendência/bloqueio, não libera Sair e não substitui a necessidade de confirmar recarga. Funciona também com setItem ou getItem negado; após salvar/reler com sucesso, o aviso e a ação desaparecem. Texto orienta conferir o arquivo antes de fechar/recarregar e informa ausência de importação automática. Falha ao criar/solicitar a cópia conserva dados/edições e permite tentar novamente. Não afirma que download solicitado já terminou. Sem edição pendente, a ação não é oferecida.

Cinco novos Selenium, total 46: duas abas com cópia local diferente da escrita externa e recarga confirmada sem mudar arquivo; erro de gravação com metadado, cópia e retry; leitura negada e lista temporária exportada sem acesso à chave; conta sem exportar cadastro/sessão ou alterar visitante; falha de URL com aviso e novo download real. Conferem arquivo concluído por Chrome e conteúdo completo pelo Node, sem mock de Blob/URL nos caminhos de sucesso. Erros de acesso e criação de URL são injetados somente nos caminhos negativos. Dados/arquivos fictícios, Chrome/loopback reais e sem envio externo.

Como testar: cd qa && npm install && npm test (Node 22/Chrome). Resultado e JUnit/arquivos no Actions/PR #2. Mesma branch/dependência do PR #1, sem merge/force-push. Continua sem backend Java, importação/restauração do arquivo, lock entre escritores simultâneos ou garantia em crash/encerramento forçado. Próximos passos: serializar conferência/escrita e avaliar importação validada; esta cópia auxilia a consulta/reaplicação manual e não substitui backup verificado.

### Comparação dos arquivos baixados
Primeira execução da cópia pendente em 13d0b6c: 41/46; os 41 anteriores passaram. Os cinco arquivos novos foram realmente baixados e estão no artefato, mas o helper exigia o mesmo texto JSON criado no Node. O WebDriver devolve as propriedades de objetos em outra ordem que o estado da aplicação; a ordem de propriedades não faz parte do contrato do arquivo JSON da lista. O helper agora espera o arquivo concluído e compara o objeto JSON inteiro com deepEqual, preservando verificação de todos os campos, tipos, valores, ordem/atributos dos itens e metadados. Diferenças reais falham diretamente com diagnóstico, em vez de virar timeout. A cópia de conteúdo inválido mantém igualdade textual exata, inclusive UTF-8/quebras de linha. Não altera código da aplicação ou dados para satisfazer os testes. Execução inicial: https://github.com/Dudu02170/poc-pila/actions/runs/45620502435. Resultado final no PR #2.

## Restaurar uma cópia como nova compra
Continuidade da cópia do trabalho pendente: o JSON baixado podia ser consultado, mas ainda exigia reaplicar edições manualmente. Agora Orçamento oferece **Restaurar uma cópia de lista** com input file e prévia. Lê somente o arquivo escolhido localmente, até 1 MiB; não envia conteúdo a servidor. Reutiliza a validação estrutural de estado e exige cesta, pessoas, dias e orçamento presentes, além de filtro/canal conhecidos. Recusa JSON quebrado, grupos desconhecidos/repetidos, tipos incompatíveis e chaves de protótipo na raiz. Não é migração/reparo exaustivo de versões antigas ou validação de todas as regras semânticas do catálogo.

Aceitação: seleção válida mostra quantidade de produtos, pessoas/dias/orçamento e nomes/quantidades dos itens, por textContent. Não altera S/Storage antes da confirmação. Cancelar seleção, cancelar confirmação ou escolher arquivo inválido mantém a compra e a sessão. Confirmar informa substituição da lista/edições atuais e início de nova compra: mantém produtos/atributos/quantidades, perfil/restrições/extras, orçamento, marcas, canal e metadados; limpa pego/faltou, código/receita/ajuste/corredor e buscas/painéis, abre cesta em casa (ou orçamento para lista vazia). Preços e nomes usam o catálogo atual fictício; não importa cadastro, sessão, autenticação ou pagamento.

Usa salvarAgora e as proteções já existentes. Bloqueio conhecido de leitura/conflito recusa aplicar, mantendo a lista desta aba. Se outra aba mudar o armazenamento após a prévia, a gravação detecta a diferença e conserva a cópia confirmada apenas em memória, sem sobrescrever a escrita externa. Falha de quota/acesso mantém a cópia confirmada em memória e oferece retry/cópia pelo aviso; Sair continua bloqueado até resolver a pendência. Não garante exclusão mútua entre comparação/setItem, durabilidade em crash/fechamento forçado ou compatibilidade universal. Selecionar/cancelar de novo invalida leituras pendentes; mudar o contexto de usuário também limpa a seleção. Resultado atrasado não pode substituir a prévia atual.

Quinze novos Selenium, total 61: restaura arquivo realmente baixado com comparação integral e refresh; dois cancelamentos; seis arquivos inválidos (JSON, objeto vazio, grupo desconhecido, quantidade textual, grupo repetido, __proto__); limite de tamanho; gravação negada/retry; duas abas com escrita externa após a prévia; conta sem alterar visitante/cadastro/sessão e sem reaproveitar código/marcações; bloqueio de leitura; falha na leitura do arquivo/retry; arquivo antigo concluindo depois de cancelar. Testes usam input file, download, Chrome, storage e confirmações reais em loopback com dados fictícios. Somente erros de Storage/File.text e atraso controlado são injetados nos cenários negativos. Não chama funções internas da aplicação nem simula integração externa.

Como testar: cd qa && npm install && npm test (Node 22/Chrome). Sintaxe do script real extraído e dos testes, git diff --check locais; resultado final e artefatos de arquivos/relatórios no Actions/PR #2. Mesma branch fix/persistencia-ao-sair e dependência do PR #1 de testes, sem merge automático, force-push ou suíte duplicada. Próxima pendência: serializar conferência/escrita das versões cooperantes. Não há backend Java, serviço/dependência nova, produção ou dados reais.

## Guardar a lista atual durante uso normal
Lacuna reconfirmada em 0832cf1: havia restauração, mas o download da lista em memória só aparecia com estadoPendente e aviso de erro. Para guardar uma lista saudável o usuário não tinha ação disponível. Agora Orçamento oferece **Guardar ou restaurar uma lista**, com **Baixar lista atual** e feedback próprio. Reutiliza o mesmo exportador de S do aviso de falha, sem mudar o nome/formato do arquivo (`pila-lista-desta-aba.json`, UTF-8/JSON legível, sem busca como na persistência). O botão do aviso continua exigindo pendência; a nova ação exige usuário no fluxo autenticado local.

Aceitação: cópia solicitada mesmo sem erro e sem gravar/ler Storage; preserva todos os campos/atributos/metadados da lista e não inclui cadastro/sessão da aplicação. Lista vazia é permitida e exportá-la não cria uma chave de estado. Não altera S, pendência, sessão, lista de outra conta ou prévia candidata de restauração; sempre copia o trabalho atual, não o arquivo selecionado na prévia. Mensagem informa solicitação e necessidade de conferir o arquivo antes de fechar/recarregar; restauração permanece explícita com confirmação e catálogo fictício atual. Falha de URL/download informa erro local, mantém dados/prévia e permite repetir, sem criar pendência falsa ou bloquear Sair por causa da cópia. Contexto de usuário limpo também limpa o feedback de cópia normal. Não garante download concluído, importação automática, sincronização ou exclusão mútua de escritas simultâneas.

Cinco novos Selenium, total 66: download normal e restauração real depois de outra edição, com arquivo original/refresh; cópia vazia sem escrita e restauração; prévia diferente preservada enquanto se copia a lista atual; isolamento conta/visitante/cadastro/sessão; falha de URL/retry seguida de saída sem bloqueio falso. Arquivos concluídos realmente baixados por Chrome e JSON integral comparado pelo Node. Nenhum erro de armazenamento é necessário nos caminhos de sucesso; somente falha de URL é injetada no negativo. Os 61 anteriores permanecem, incluindo falhas reais simuladas de APIs e proteção dos dados antigos. Dados fictícios/loopback; sem integração de autenticação/pagamento ou backend Java.

Como testar: cd qa && npm install && npm test (Node 22/Chrome). Sintaxe do script real extraído/testes e git diff --check locais; resultado e JUnit/arquivos no Actions/PR #2. Mesma branch/dependência do PR #1, sem merge automático ou force-push. Próxima pendência funcional: serializar conferência/escrita entre versões cooperantes; continuam limites de crash, quota/permissão real, outros navegadores e versões antigas.

## QA-PILA-005 — Código salvo era interpretado como HTML no bilhete
Reconfirmado por inspeção em 50deeb9: estadoLegivel aceita codigo string, mas desenharPagamento interpolava S.codigo diretamente no innerHTML de #bilhete. Uma string persistida contendo marcação criava elementos no documento, em vez de aparecer literalmente. A restauração de arquivo como nova compra já limpa o código; o defeito afetava a leitura da lista persistida existente. Os 66 cenários anteriores não verificavam esse ponto.

Entrega: a interpolação do código usa o escape de texto existente antes de montar o bilhete. Mantém o valor original de S/Storage, o formato normal PLA, a geração do QR e as demais regras da compra; não apaga/normaliza dados legados para esconder o problema. Não altera funções da aplicação por meio da suíte.

Aceitação/regressão: três novos Selenium, total 69. Código de visitante com SVG/evento benigno e tag b deve aparecer como texto literal, com zero elementos filhos e sem ativar o marcador de QA, após recarga e mudança de canal; os bytes salvos permanecem até edição explícita. Código legado da conta preserva &, <, >, aspas e acento, mantendo lista completa, visitante/cadastro/sessão. Código gerado normalmente conserva texto, QR SVG e estado completo após recarga. Fixtures gravadas apenas no localStorage isolado do Chrome/loopback; o evento benigno só definiria um booleano na própria página, sem rede, envio ou dados reais. Sem mock do renderizador ou chamada de funções internas.

Como testar: cd qa && npm install && npm test (Node 22/Chrome). Sintaxe do script real extraído/testes e git diff --check locais; evidência final no Actions/PR #2. Mesma branch/dependência do PR #1, sem merge/force-push. Correção limitada ao texto do código no bilhete; não é auditoria completa de segurança, autenticação/pagamento real, validação de códigos externos ou teste de n8n/Firebase. Sem backend Java/serviços novos. Coordenação de escritores simultâneos segue pendente.


## Lista de compras em texto por corredor

Entrega: em Orçamento > Guardar ou restaurar uma lista, Baixar lista de compras (.txt) solicita `pila-lista-de-compras.txt` em UTF-8. Mostra produtos/quantidades/unidades/marcas/subtotais, agrupados por corredor crescente, orçamento e total estimados do catálogo fictício atual. Respeita marca econômica por item e filtro atual; mantém ordem da cesta em memória. Não inclui conta/sessão, não confirma preço/pagamento e não substitui o JSON de restauração.

Critérios: não consultar/gravar Storage nem alterar lista, pendência de salvamento ou prévia de restauração. Pode copiar edições só em memória; isso não libera saída pendente. Lista vazia informa motivo sem criar arquivo. Falha de download mantém tudo e permite nova tentativa. Mensagem afirma somente solicitação; usuário confere o arquivo. Ao mudar contexto, limpa o feedback próprio.

Quatro regressões Selenium novas (73 no total): TXT real com conteúdo completo e referências independentes para três produtos, fração/marca econômica/corredores; lista vazia sem arquivo/estado; falha de URL e retry com edição pendente/saída ainda bloqueada; conta sem cadastro/sessão ou alteração do visitante e com prévia preservada. Os 69 anteriores permanecem, com servidor/dependências inalterados. Downloads/Storage são reais no Chrome isolado; somente falhas de URL/Storage nos negativos são injetadas. Verificação local do gerador real e catálogo aprovou valores, ordem e imutabilidade; sintaxe/diff aprovados. Evidência final deve ser conferida no PR #2/Actions.

Limites: texto para consulta humana, não importável como cópia de restauração. Valores estimados do protótipo, sem pagamento/PDV, backend Java, serviços novos ou dados reais. Coordenação de escritores simultâneos continua pendente; não foi alterada nesta entrega. Executar cd qa && npm install && npm test.

## QA-PILA-006 — Busca sem acento não encontra produtos acentuados
Reconfirmado em 1cec56a: as duas buscas usavam somente trim/toLowerCase; cafe não corresponde a Café torrado, feijao a Feijão preto, e uniao à marca União refinado no catálogo. Corrigido com normalização NFD/remoção de diacríticos somente na comparação, compartilhada pelas duas buscas. Preserva nomes, marcas, preços e os dados de lista; não muda as opções pesquisáveis (catálogo por nome/marca selecionada, mercado por nome).

Aceitação: nome sem acento/maiúsculas/espaços e Unicode decomposto encontram o mesmo produto; marca sem acento funciona no catálogo; filtros de corredor/cesta/restrições continuam combinados; termos sem resultado são texto literal e limpar recupera catálogo. Mercado mantém mínimo de dois caracteres após normalização, teto de oito e exclusão de itens na cesta; consultar não grava, adicionar mantém item anterior e acrescenta somente uma vez.

Três cenários Selenium novos, total 76, com os 73 anteriores mantidos. Exercitam UI/Storage reais com catálogo fictício e duas fixtures de lista declaradas nos testes, sem substituir renderização ou chamar funções internas. Verificação local do normalizador e dados reais do catálogo, sintaxe e diff; resultado integral/logs no Actions/PR #2. Não há backend Java existente. Sem serviço, dependência, credencial ou dado real, pagamento/PDV/autenticação reais ou garantia de outros navegadores. Coordenação de escritores simultâneos continua pendente; mesma branch fix/persistencia-ao-sair, PR #1 ainda aberto, sem merge/force-push.

### Sincronização da limpeza no novo cenário
Primeiro CI de QA-PILA-006: 75/76, com os 73 anteriores e os dois demais novos passando. O novo passo usava p.fill com string vazia, cujo clear() não dispara input; o campo ficava vazio sem executar o handler. O teste agora digita um caractere e o apaga com Backspace real do WebDriver, verifica o campo vazio e mantém a asserção de recuperação dos resultados e da lista intacta. Aplicação, suporte geral e asserções anteriores não alterados. Nova execução integral no PR #2.

## Mostrar somente pendentes no corredor
Na rota de mercado, o checkbox **Somente pendentes neste corredor** oculta visualmente itens pegos ou marcados como não encontrados no corredor atual. Mantém a rota, totais, contadores e a lista inteira sem filtro, para permitir rever/desfazer marcações. Nenhum produto é removido ou alterado pelo filtro. Mensagem de status mostra contagem de pendências ou explica como rever uma lista sem pendências.

Critérios: padrão desligado; teclado preserva foco; alternar não chama persistência nem muda a lista/resumo; marcar o último pendente deixa mensagem vazia útil e mantém navegação; desfazer pela lista inteira faz o item reaparecer; preferência acompanha redesenho/navegação desta aba, mas não entra no JSON e volta a desligado na recarga ou leitura de outro contexto. A preferência não é sincronizada entre abas.

Três cenários Selenium novos, 79 no total, mantendo os 76 anteriores. Quatro produtos fictícios declarados no teste, sem substituir renderizador ou chamar funções internas. Alternância mede zero chamadas setItem na chave da lista, usando wrapper que encaminha ao Storage real; marcações usam controles reais e são persistidas normalmente. Sintaxe e diff locais; resultado/logs integrais no Actions/PR #2. Não valida outros navegadores ou integração de autenticação/PDV/pagamento; sem backend Java existente, serviços/dependências novos ou dados reais. Coordenação de escritores simultâneos e instabilidade de clique anterior continuam pendentes. PR #1 ainda aberto; mesma branch fix/persistencia-ao-sair, sem merge/force-push.

## QA-PILA-007 — Corredor com produtos não encontrados informa tudo pego
Reconfirmado em 2510955: desenharRota usa apenas a contagem de abertos; quando ela é zero, mostra tudo pego mesmo com faltou=true. O estadoItem existente já distingue pego, aberto e faltou.

Entrega: resumo mostra separadamente as três contagens por produto do corredor, com singular/plural e status acessível. Deriva da lista inteira do corredor, independentemente do filtro visual. Não altera critérios de corredor resolvido, navegação, marcações, valores, persistência ou esquema. Zero pendências não afirma que todos foram pegos.

Aceitação: lista mista 1/1/1; marcar os três como não encontrados informa 0/0/3, inclusive com filtro sem linhas e recarga. Marcar todos como pegos informa 3/0/0; navegar não mistura o café de outro corredor; desfazer restaura 2/1/0 e persiste somente as marcações esperadas. Dois Selenium novos (81 no total), mantendo os 79 anteriores, dados fictícios explícitos, Chrome/Storage reais no Actions, sem chamar funções internas ou substituir renderizador. Sintaxe e verificação isolada locais; conferir resultado/logs no PR #2 antes de declarar aprovado.

Limites: resumo por produto, sem somar quantidades de unidades diferentes. Sem backend Java existente, integração de caixa/pagamento/autenticação, serviço/dependência nova ou dados reais. Outros navegadores e coordenação de escritores simultâneos seguem pendentes. Mesma branch e dependência do PR #1 aberto, sem merge/force-push.

### Expectativa de preservação do cenário novo
Primeiro Actions de QA-PILA-007: 80/81 aprovados (79 anteriores e o outro novo passaram), execução 46948442235. A expectativa do novo teste acrescentava pego=false à batata já marcada como faltante, apesar de nenhuma ação editar esse item. Corrigida somente a construção do esperado: aplica mudanças à banana/tomate clicados e conserva integralmente batata/café. Mantém deepEqual da cesta completa e todas as demais asserções. Aplicação/fixture/suporte não alterados; não normaliza dados antigos para satisfazer teste. Nova execução integral pendente no PR #2.

## QA-PILA-008 — Marcações sobrepostas duplicam progresso e não encontrados
Reconfirmado em 08ff434: leitura aceita pego=true/faltou=true e estadoItem dá prioridade a pego. A rota mostra o produto pego, mas atualizarMerc soma também faltou, podendo atingir 200%; pagamento inclui o mesmo produto entre não encontrados. Os botões também consultavam flags cruas, contrariando o estado/ação exibidos.

Entrega: resumos de não encontrados usam estadoItem como a rota; cada produto participa de um único estado. Ações explícitas de pegar/desmarcar e marcar não encontrado definem ambas as flags conforme o estado exibido. Listas antigas continuam legíveis; consultar/ir ao pagamento não normaliza nem grava flags automaticamente. Só o produto clicado é alterado.

Aceitação: quatro produtos com flags sobrepostas exibem 100%, todos pegos e nenhum não encontrado no pagamento; mistura de dois pegos, um faltante e um aberto mostra 75% e somente Banana como não encontrada. Desmarcar pego abre o item; marcar não encontrado em item exibido pego realmente o torna faltante. Cesta completa, código e metadados preservados; recarga confirma ações.

Três Selenium novos, 84 no total, com os 81 anteriores intactos. Fixtures fictícias no Storage real do Chrome/loopback representam listas legadas aceitas; navegação e cliques reais, sem chamar funções internas/substituir renderizador. Sintaxe e verificação isolada da regra real aprovadas; resultado integral deve ser conferido no Actions/PR #2. Sem backend Java existente, integração de pagamento/PDV, serviços/dependências novos ou dados reais. Concorrência de escritores e outros navegadores seguem pendentes. Mesma branch fix/persistencia-ao-sair e dependência do PR #1 aberto; sem merge/force-push.

### Preservação dos campos opcionais e espera sem depender da ordem JSON
Primeiro Actions da etapa: 82/84, execução 47180724144. A regressão anterior detectou que desmarcar um item comum adicionava faltou=false onde o campo era ausente. O handler agora mantém exatamente a forma anterior nos estados sem sobreposição; só limpa a segunda flag quando ela estava verdadeira. Marcar não encontrado também conserva o fluxo anterior de desmarcar faltante. A asserção anterior permanece intacta.

O novo teste de ações aguardava igualdade por JSON.stringify, dependente da ordem de propriedades após persistência. A espera agora observa as flags dos dois itens clicados; o deepEqual seguinte continua conferindo todos os campos da lista/estado e os itens não editados. Nenhuma asserção válida foi removida ou normalizada. Nova execução integral no PR #2.

## Ir ao próximo corredor com pendências
Entrega: botão na rota de mercado procura o próximo corredor com itens em estado aberto, pulando corredores já resolvidos e voltando ao início quando necessário. Não retorna ao corredor atual; se só ele tem itens a pegar, o botão fica desabilitado e informa isso. Sem pendências globais, informa ausência e lembra de conferir os não encontrados, sem encaminhar ao caixa ou afirmar que tudo foi pego. Navegação anterior, tira de corredores, filtro e lista inteira continuam disponíveis.

Critérios: usa estadoItem/corredorPronto existentes, inclusive em dados legados com pego/faltou sobrepostos. Navegação preserva produtos, atributos, quantidades, totais e filtro visual; grava somente a seleção corredorAtual pelo fluxo existente. Após o salto, foco vai ao título do novo corredor para teclado. Desfazer uma marcação pela lista inteira reativa a navegação quando aparece pendência em outro corredor. Nenhuma preferência ou esquema novo é salvo.

Dois Selenium novos, 86 no total, mantendo os 84 anteriores, fixtures/suporte/dependências existentes intactos. Fixture local declarada acrescenta frango/leite/arroz ao conjunto misto existente; testa salto 1→6 pulando pego/faltante/sobreposto, volta 6→1, teclado/foco, filtro e estado completo/totais preservados; pendência só local, nenhuma pendência sem saída automática, desfazer leite e salto ao corredor 4. Compara todos os campos/itens esperados, preservando flags opcionais de itens não editados. Seis vetores isolados da expressão real, sintaxe do script/testes aprovados; conferir Actions/logs no PR #2 antes de declarar validado.

Limites: navegação do protótipo com catálogo fictício, não otimização física de rota, pagamento/PDV/autenticação reais ou outros navegadores. Storage/UI reais no Chrome isolado; não há backend Java existente, serviço/dependência nova ou dados reais. Concorrência de escritores continua com a detecção sequencial anterior, sem exclusão mútua. Mesma branch fix/persistencia-ao-sair, PR #1 aberto, fora da main e sem merge/force-push. Executar cd qa && npm install && npm test.

## Editar diretamente a quantidade na cesta
Na versão 23e0e03, quantidades só eram alteradas pelos botões de mais/menos, de uma em uma. O número de cada produto já na cesta agora é um botão Editar quantidade, com nome/unidade acessíveis e ajuda visível. Abre diálogo nativo preenchido com o valor atual; aceita número positivo finito, inteiro ou fracionário, com vírgula/ponto. Cancelar, manter o valor ou informar vazio/zero/negativo/texto incompleto/não finito não altera nem grava.

Uma edição válida altera somente qtd e qtdPlena do produto escolhido, como os controles existentes, preservando proteção, marca econômica, trocado, marcações, metadados, outros produtos e perfil. Recalcula os resumos/totais pelo fluxo existente e mantém foco no novo botão após redesenhar. Produtos fora da cesta continuam com zero não editável. Não remove produto ao informar zero nem recalcula automaticamente a cesta inteira.

Persistência continua com debounce/proteções/avisos existentes. Falha deixa a edição em memória e bloqueia saída com pendência; Tentar salvar lista recupera quando a escrita volta, na chave da conta correta e sem alterar visitante/cadastro. Não oferece confirmação de gravação síncrona no diálogo.

Três Selenium novos, 89 previstos, com os 86 anteriores/as suas asserções, suporte, fixtures gerais e dependências intactos. Conferem vírgula/ponto/teclado/foco, valores independentes do catálogo fictício e estado completo após recarga; cancelamento/igual/inválidos com zero chamadas de escrita; falha/retry na conta com visitante/cadastro/sessão preservados. Fixtures locais de dois produtos/metadados declaradas nos testes; somente setItem é negado no caminho de falha. Dez vetores do handler real isolado e sintaxe aprovados; conferir Actions/logs antes de declarar aprovado.

Limites: UI/Storage reais no Chrome isolado e catálogo fictício, sem integração de autenticação/PDV/pagamento, backend Java existente, serviço/dependência nova ou dados reais. Usa Number do navegador, sem precisão arbitrária ou validação de disponibilidade física. Concorrência de escritores permanece sequencial, sem exclusão mútua; quota real, crash e outros navegadores não validados. Mesma branch fix/persistencia-ao-sair/PR #2 dependente do PR #1 aberto, fora da main e sem merge/force-push. Executar cd qa && npm install && npm test.

## QA-PILA-009 — Quantidade finita publicava total não finito em centavos
Reconfirmado em 079bcd1 com o handler real isolado: quantidade 1e308 é finita e aceita, mas seu subtotal estoura; totais individualmente finitos também podem estourar ao somar e multiplicar por 100 no formatador monetário existente. A edição já alterava/grava qtd/qtdPlena antes de qualquer validação desse resultado.

Correção: antes de publicar a alteração, calcula o total candidato da cesta inteira com os preços atuais existentes (incluindo marca econômica). Recusa se total vezes 100 não for finito, informa o limite e mantém produto/metadados/demais itens/valores/Storage. Não trunca, reduz ou impõe limite físico de quantidade; corrigir para total calculável continua disponível. Cancelamento/igual e validações anteriores mantidos.

Aceitação: dois Selenium novos, 91 previstos com os 89 anteriores intactos. Conferem subtotal estourado e soma em centavos fora do limite apesar de cada subtotal em centavos ser finito, zero gravações e estado/visualização integral; correção normal com vírgula e grande total ainda finito preservam dados e recarga. Valores extremos são vetores numéricos, não cestas físicas. Referências independentes de preço/total nas asserções. Seis vetores do handler real e sintaxe aprovados; resultado/logs integrais no Actions/PR #2. Suporte, fixture geral, dependências e asserções anteriores intactos.

Limites: protege a edição direta de quantidade, sem reparar/migrar listas legadas, recalcular preços ou validar disponibilidade física. Mantém Number e o formatador monetário existentes, sem precisão arbitrária. UI/Storage reais no Chrome isolado, sem autenticação/PDV/pagamentos/concorrência reais ou backend Java existente. Nenhum dado real, serviço/dependência nova ou mensagem externa. Mesma branch fix/persistencia-ao-sair, dependente do PR #1 aberto, fora da main e sem merge/force-push.

## QA-PILA-010 — Planejamento mantém orçamento exibido da lista anterior
Reconfirmado em 7f2193c: desenharPlano só preenche o campo se S.orcamento for truthy. Ao carregar outro perfil/lista com orçamento nulo, zero ou ausente, o DOM pode manter R$ 1.300,00 de uma visualização anterior, embora o estado novo não tenha esse valor e a montagem esteja bloqueada. A função real com DOM mínimo reproduziu o valor antigo para null e zero; não é observação em autenticação externa.

Correção: sempre atribuir o campo a partir do estado atual. null/undefined resultam em vazio; zero é formatado R$ 0,00; valores positivos mantêm formatação/arredondamento anteriores. Somente a atribuição do render muda; não grava dados, copia orçamento entre perfis, muda defaults/schema/validação, libera montagem com zero ou altera regras financeiras.

Aceitação: quatro Selenium novos, 95 previstos com os 91 anteriores intactos. Um percorre visitante com orçamento→cadastro de conta sem orçamento na mesma página→valor fracionário da conta→retorno a visitante/conta, comparando listas/cadastro/sessão e marcador do documento. Três parametrizados relêem lista externa com null/zero/campo ausente após conflito detectado; conferem campo/ausência de escrita, recuperação positiva e recarga com estado integral preservado. Storage/UI reais isolados, cópia externa declarada pelo teste. Suporte, fixtures gerais, dependências e asserções anteriores intactos. Sintaxe e vetores da função real isolada aprovados; resultado integral/logs no Actions/PR #2 antes de declarar aprovado.

Limites: correção da projeção do orçamento, sem autenticação real, sincronização automática, reparo de listas inválidas, backend Java existente, PDV/pagamento ou concorrência segura. Conferência sequencial de escrita entre abas permanece; outros navegadores pendentes. Nenhum dado real, serviço/dependência nova ou mensagem externa. Mesma branch fix/persistencia-ao-sair dependente do PR #1 aberto, fora da main e sem merge/force-push. Executar cd qa && npm install && npm test.

## QA-PILA-011 — Busca por marca divergia da marca exibida na cesta
Reconfirmado em dc1d4d5 com desenharCatalogo real e adaptadores mínimos: Banana econômica mostra Feira do Dia, mas buscar feira não retorna o item; banana caturra retorna apesar de essa ser a marca padrão oculta. linhaProduto usa produtoDe para item da cesta, enquanto a busca usava sempre escolher(g, S.filtro).

Correção: a comparação de marca usa produtoDe do item já na cesta e mantém escolher para produto fora dela, exatamente como a linha apresentada. Nome/normalização de caixa/acentos/bordas, restrições, aba/corredor e filtro de marcas mantêm as regras anteriores. Busca não troca marca/preço, remove eco, edita quantidade, escreve Storage ou muda schema. Alterar explicitamente o filtro continua desfazendo eco pelo comportamento existente; a consulta acompanha a nova marca.

Aceitação: dois Selenium novos, 97 previstos mantendo os 95 anteriores intactos. Fixture quantityFixture existente declara Banana econômica/café normal: marca exibida encontra o item, marca oculta não encontra, nome continua válido e recarga preserva dados; produto fora da cesta usa marca escolhida, filtro premium atualiza a correspondência e corredor restringe a consulta. Conferem preços independentes do catálogo fictício, quantidades/flags/metadados, estado completo e ausência de gravações ao buscar. Suporte, fixtures gerais e dependências intactos. Cinco sondagens isoladas antes/depois e sintaxe aprovadas; resultado/logs integrais no Actions/PR #2 antes de declarar aprovado.

Limites: busca local no catálogo fictício e seleção já existentes, sem consulta a todas as marcas alternativas, autenticação/PDV/pagamento reais ou backend Java existente. UI/Storage reais no Chrome isolado; detecção sequencial entre escritores, sem exclusão mútua, permanece. Sem migração, dado real, serviço/dependência nova ou mensagem externa. Mesma branch fix/persistencia-ao-sair dependente do PR #1 aberto, fora da main e sem merge/force-push. Executar cd qa && npm install && npm test.

## Editar quantidade diretamente na rota do mercado
A rota agora oferece Qtd. junto a cada produto do corredor atual e da lista inteira, com nome/unidade acessíveis e ajuda explícita. Reutiliza o mesmo diálogo/validação da cesta em casa: positivo finito com vírgula/ponto, recusa total não finito em centavos, cancelamento/igual/inválido sem alteração. O helper compartilhado muda somente qtd/qtdPlena do item escolhido; mantém pego/faltou, eco, proteção, trocado, receita, metadados, código e demais itens.

Edição recalcula os resumos/valores e redesenha a rota mantendo corredor/filtro/lista aberta; foco retorna à ação no mesmo contexto (corredor ou lista inteira). Item pego altera o total real; não encontrado continua fora desse total. Não marca automaticamente como pego nem recalcula a lista inteira. Salvamento usa debounce/avisos/retry existentes; não afirma confirmação síncrona no diálogo.

Aceitação: três Selenium novos, 100 previstos com os 97 anteriores intactos. Cobrem vírgula/teclado/foco do item pego com total independente do catálogo, lista inteira com não encontrado preservado, corredor/lista aberta/recarga; cancelamento/igual/inválidos/total extremo sem escrita; falha de setItem mantém edição na memória e retry persiste exatamente a mudança. Suporte, fixtures gerais, dependências e asserções anteriores intactos. Extração da validação conserva as regras da cesta em casa; conferir regressão integral/logs no Actions/PR #2.

Limites: catálogo fictício, Storage/UI reais no Chrome isolado com falhas negativas injetadas; sem autenticação/PDV/pagamento reais, backend Java existente ou disponibilidade física. Number, precisão visual, flags legadas e detecção sequencial de conflito continuam como antes; sem exclusão mútua, quota/crash reais ou outros navegadores. Sem dado real, migração, serviço/dependência nova ou mensagens externas. Branch fix/persistencia-ao-sair, PR #2 dependente do PR #1 aberto, fora da main e sem merge/force-push. Executar cd qa && npm install && npm test.

## Limpar marcações somente do corredor atual
Nova ação Limpar marcações deste corredor pede confirmação e retorna itens pegos/não encontrados desse corredor ao estado aberto. Mantém produtos, quantidades, qtdPlena, marcas/eco/proteção/troca/receita/metadados, código, orçamento e demais campos; itens abertos e outros corredores permanecem intactos. Flags legadas sobrepostas são limpas somente nos itens explicitamente revisados.

Recalcula contagens/progresso/valor, mantém corredor/filtro/lista aberta e foca o título do corredor. Sem marcações, botão desabilitado e handler sem efeito mesmo por evento despachado. Cancelar não altera/grava. Usa debounce/aviso/retry existentes: falha conserva revisão na memória, preserva dados persistidos anteriores e permite Tentar salvar lista. Não reinicia compra, remove produtos ou confirma pagamento.

Aceitação: três Selenium novos, 103 previstos com os 100 anteriores intactos. Cobrem cancelamento, confirmação, filtro, lista aberta, foco, guarda sem marcações e recarga; legado com flags sobrepostas mantendo item pego de outro corredor e total independente de café 24,90; falha de Storage/retry. Comparam cesta/estado completo e gravações. Suporte, fixture geral, dependências, schema/protocolo e asserções anteriores intactos; conferir resultado/logs integrais no Actions/PR #2.

Limites: catálogo fictício e UI/Storage reais no Chrome isolado, falhas de acesso injetadas somente no negativo; sem autenticação/PDV/pagamento reais, backend Java, exclusão mútua, quotas/crash reais ou outros navegadores. Sem dados reais, migração, serviço/dependência nova ou envio externo. Branch fix/persistencia-ao-sair dependente do PR #1 aberto, fora da main, sem merge/force-push. Executar cd qa && npm install && npm test.


## Revisar somente não encontrados na lista inteira
Dentro de Ver a lista inteira, Somente não encontrados na lista inteira filtra linhas pelo estado visual faltou e oculta corredores sem resultados. Mostra contagem ou vazio explícito, sem afirmar compra completa. Ao desligar, todos os produtos/corredores reaparecem. Usa a prioridade de estadoItem existente: pego/faltou sobrepostos continuam pegos e ficam fora da seleção de faltantes.

Filtro é independente de Somente pendentes neste corredor. Não grava preferência, altera produtos/marcações/quantidades/totais ou fecha a lista. Redesenho após editar/marcar e navegação de corredor mantêm escolha visual e recalculam resultados; recarregar/reler perfil/lista reinicia desligado junto ao filtro anterior. Ações Qtd./desmarcar mantêm suas regras e persistência existentes.

Aceitação: três Selenium novos, 106 previstos com os 103 anteriores intactos. Cobrem teclado/atributos/contagem, grupos vazios, independência de filtros e zero escritas, quantidade de faltante, desmarcação, navegação/lista aberta/recarga, flags legadas e vazio. Comparam lista/estado/gravações completos e valores/progresso independentes. Suporte, fixtures gerais, catálogo, schema/protocolo e dependências intactos; conferir resultado/logs integrais no Actions/PR #2.

Limites: projeção visual da lista nesta aba, sem salvar preferência ou buscar produtos no estoque da loja. Catálogo fictício e UI/Storage reais no Chrome isolado; não valida autenticação/PDV/pagamento, exclusão mútua de escritores, quotas/crash ou outros navegadores. Sem backend Java existente, dado real, migração, serviço/dependência nova ou envio externo. Branch fix/persistencia-ao-sair dependente do PR #1 aberto, fora da main, sem merge/force-push. Executar cd qa && npm install && npm test.

## QA-PILA-012 — Marcação redesenhava a rota e perdia o foco do teclado
Reconfirmado em 0214dfe por inspeção do handler: pego/não encontrado chama desenharRota, que substitui os botões focados, sem restaurar foco; a edição de quantidade já tinha restauração própria. O código real com render/DOM mínimos reproduziu perda para body em oito combinações de contexto/ação/visibilidade. Não é execução anterior em navegador real.

Correção: após a marcação existente, localizar a mesma ação/produto no contexto acionado (corredor ou lista inteira). Se a nova linha continuar visível, focar seu botão; se ela ou seu grupo ficarem hidden pelo filtro, focar o checkbox desse contexto. Não muda marcações, seleção dos filtros, corredor/lista aberta, ordem/quantidades/totais ou salvamento. Mantém prioridade de pego para flags legadas e não cria gravação de preferência/foco. Inicialização e navegação não recebem novo foco automático.

Aceitação: três Selenium novos, 109 previstos com os 106 anteriores e suas asserções intactos. Conferem Enter para pego/faltou e desfazer no corredor, foco no botão substituído, item ocultado e foco em filtro sem desligá-lo, contexto da lista inteira sem focar a cópia duplicada no corredor, flags sobrepostas, falha/retry de Storage, dados completos/contagens de escrita e recarga. Fixtures gerais/suporte/dependências, catálogo, schema/protocolo e persistência intactos. Sonda real local aprovou oito recuperações de foco com mesmas mutações e uma única chamada de salvar por ação; sintaxe aprovada. Conferir suíte integral/logs no Actions/PR #2 antes de declarar aprovado.

Limites: valida foco/teclado/DOM no Chrome isolado, sem leitor de tela, outros navegadores, garantia de anúncio acessível ou exclusão mútua entre escritores. UI/Storage reais, catálogo fictício e falha negativa de escrita injetada; sem autenticação/PDV/pagamento reais, backend Java existente, serviço/dependência nova, migração, dado real ou envio externo. Branch fix/persistencia-ao-sair, base qa/test-automation e dependente do PR #1 aberto, fora da main e sem merge/force-push. Executar cd qa && npm install && npm test.


## QA-PILA-013 — busca na lista inteira por nome ou marca (13/12/2026)

Entrega: campo de busca e botão Limpar busca em Ver a lista inteira. Compara nome do grupo e marca efetivamente exibida (inclusive opção econômica), ignorando acentos, caixa e espaços nas pontas. Combina com Somente não encontrados e oculta corredores sem resultados; pego mantém prioridade nas flags legadas sobrepostas. Status informa quantidade ou ausência de resultados, sem interpolar texto como HTML. Limpar busca mantém o filtro de não encontrados e devolve foco ao campo.

Consulta apenas em memória: independente do filtro do corredor, preservada ao redesenhar por quantidade/marcação ou navegar entre corredores; volta vazia na recarga ou leitura de lista/perfil. Nenhuma alteração de catálogo, schema, protocolo, Storage ou dependências. Ações explícitas mantêm salvamento/erro/retry e foco anteriores.

Aceitação: três Selenium novos, 112 previstos, preservando literalmente os 109 anteriores. Cobrem nome acentuado/marca, opção econômica versus marca não exibida, combinação/limpeza/vazio/corredores, foco, nenhuma gravação ao consultar, quantidade decimal com total independente, navegação/recarga, flags legadas e falha/retry com estado completo. Sintaxe e 12 combinações do filtro real com catálogo/DOM mínimo aprovadas localmente; não substituem navegador. Conferir Actions e logs no PR #2 antes de declarar regressão aprovada.

Limites: catálogo fictício; UI/Storage reais no Chrome isolado, erro de escrita injetado. Sem autenticação/PDV/pagamento real, execução nativa, leitor de tela/outros navegadores, backend Java compatível, exclusão mútua, dados reais, serviços ou mensagens externos. Intermitência de clique anterior em reutilização continua registrada no PR. Branch fix/persistencia-ao-sair, PR #2 com base qa/test-automation, dependente do PR #1 aberto; fora da main, sem merge/force-push.


## QA-PILA-014 — TXT do recorte da lista inteira (14/12/2026)
Entrega: Baixar recorte visível (.txt) na lista inteira copia os mesmos produtos da busca por nome/marca e filtro de não encontrados, usando seleção compartilhada com a UI. Preserva prioridade de pego em flags legadas. TXT parcial com quantidades, marca exibida inclusive econômica, situação, corredores e subtotal só do recorte (inclui todos os itens selecionados, não apenas pegos). Não afirma compra concluída ou pagamento. O filtro do corredor atual é independente. Download padrão da lista completa mantém seu comportamento.

Aceitação: três Selenium novos, 115 previstos, preservando os 112 anteriores literalmente. TXT UTF-8 real com referência integral de Batata 5,80 e subtotal completo 47,00; getItem negado/zero leituras e escritas, dados/progresso/filtros preservados; quantidade decimal pendente com marca econômica e subtotal 12,35, aviso de falha mantido até retry; vazio sem arquivo mesmo por evento despachado, flags sobrepostas, erro de URL/retry e ausência de links temporários. Sintaxe aprovada e sonda isolada da seleção/texto reais com catálogo fictício; não é navegador. Conferir resultado integral/logs no Actions/PR #2.

Consulta não grava, relê Storage, altera itens ou limpa pendências. Botão desabilitado sem resultados com guarda no handler; erro informa e permite nova tentativa. Mudar filtros/redesenhar limpa apenas o status anterior de download. Sem mudança de catálogo, cálculos de preços/quantidades, schema/protocolo, suporte ou dependências. Critérios mantidos no PR existente, branch fix/persistencia-ao-sair, base qa/test-automation dependente do PR #1 aberto; fora da main e sem merge/force-push.

Limites: catálogo fictício e recorte dos dados em memória nesta aba, não de estoque real. Download solicitado não garante conclusão; UI/Storage/download reais no Chrome isolado, falhas negativas injetadas. Sem backend Java existente, autenticação/PDV/pagamento reais, leitor de tela/outros navegadores, exclusão mútua entre escritores, crash/quota reais, migração, serviço/dependência nova, dado real ou envio externo. Serialização de escritores e validação em outros navegadores continuam pendentes.


## QA-PILA-015 — Foco perdido ao trocar corredor (15/12/2026)
Reconfirmado nos handlers reais de Anterior, Próximo e seleção direta: desenharRota substitui o controle acionado sem restaurar foco. Sonda com DOM/render mínimos reproduziu body nos três caminhos; não constitui execução anterior em navegador.

Correção: após a troca existente, foca o título do corredor redesenhado, como já ocorre em Próximo com pendências. Mantém corredor escolhido, lista aberta, filtros/busca, produtos, quantidades, marcações, código e as chamadas existentes de salvamento. Não altera a saída para o caixa no último corredor nem cria preferência/gravação de foco.

Aceitação: dois Selenium novos, 117 previstos com os 115 anteriores literalmente preservados. Teclado para próximo/anterior/seleção direta, título focado e unidade atual; uma gravação por troca com estado completo e totais preservados; filtros independentes/lista aberta/flags legadas, falha de escrita mantendo a navegação em memória, retry e recarga. Quatro sondagens locais dos handlers reais aprovadas (incluindo o caminho de pendências preservado), com mesma chamada única de salvar e cesta/código intactos. Sintaxe inline/specs aprovada; conferir resultado integral e logs no Actions/PR #2.

Limites: Chrome isolado, catálogo fictício e UI/Storage reais; erro de escrita injetado apenas no negativo. Não valida leitor de tela, outros navegadores, autenticação/PDV/pagamento reais, backend Java ou exclusão mútua entre escritores. Sem dado real, migração, serviço/dependência nova ou envio externo. Branch fix/persistencia-ao-sair → qa/test-automation, dependente do PR #1 aberto e fora da main; sem merge/force-push.


## QA-PILA-016 — Marca na busca de item esquecido (16/12/2026)
A busca Esqueci um item, que consulta produtos ainda fora da cesta na rota do mercado, passa a aceitar nome ou marca efetivamente exibida por escolher(g.id, S.filtro). Mantém normalização de acentos/caixa/espaços, mínimo de dois caracteres, restrições, exclusão de produtos já presentes e os oito primeiros resultados na ordem existente. A busca da lista inteira permanece independente. Rótulo e placeholder informam nome ou marca.

Aceitação: marca selecionada encontra o produto, marcas de outras opções não encontram; restrições e itens já presentes são respeitados; consulta não lê/grava Storage, muda preços/marcações ou inicia salvamento. Adicionar conserva o fluxo existente, uma unidade e o corredor correto; falha de escrita mantém memória e permite retry sem duplicação. Dois Selenium novos, 119 previstos com os 117 anteriores literalmente intactos, cobrindo casos, texto literal, estado completo e recarga. Conferir resultado/logs no Actions/PR #2.

Limites: catálogo fictício e opção de marca do protótipo, sem estoque/disponibilidade real. UI/Storage reais no Chrome isolado; negativas de leitura/escrita controladas nos testes. Não executa autenticação/PDV/pagamento reais, backend Java, outros navegadores ou exclusão mútua entre escritores. Sem dependência, serviço novo, migração, dado real ou envio externo. Branch fix/persistencia-ao-sair → qa/test-automation, PR #2 dependente do #1 aberto, fora da main.


Correção de execução do teste novo: a expectativa de resultados vazios após termo com um caractere agora lê textContent do contêiner diretamente. O helper p.text exige isDisplayed e não é adequado a uma área vazia sem altura; a expectativa continua sendo texto vazio. Aplicação, testes anteriores e as demais asserções do cenário permanecem intactos. Conferir a nova execução integral do Actions antes de concluir a validação.


Actions 49879684411: 117/119 aprovados; os 117 anteriores passaram, e os dois novos pararam na abertura da fixture (#buscaMerc oculto). O helper gravava a fixture e navegava para o mesmo endereço/fragmento já aberto, sem forçar carregarEstado. Alterado somente o helper novo para navigate().refresh(), como os testes existentes que substituem dados locais, preservando todas as expectativas e a aplicação. A segunda execução anterior a este ajuste também deve ser reportada conforme os logs; validação final exige nova suíte integral no SHA corrigido.


## Foco após adicionar item esquecido (17/12/2026)

Adicionar um produto redesenha a rota e remove o botão acionado. O foco segue para o produto recém-adicionado no corredor, permitindo continuar pelo teclado. O cenário Selenium verifica a adição com Enter, o foco, a busca preservada e a gravação única da lista.


## Resumo acessível da busca de itens esquecidos (18/12/2026)

A busca informa o mínimo de caracteres e a quantidade de resultados disponíveis. Quando encontra mais de oito, mostra a quantidade total junto do limite exibido. A consulta mantém as regras de marca, restrições, exclusão de produtos da cesta e persistência. A regressão reúne uso do teclado, resumo e ausência de gravações.


## Limpar a busca de itens esquecidos (19/12/2026)

O novo botão limpa somente a consulta de itens esquecidos, restaura a orientação de busca e devolve foco ao campo. Fica desativado com o campo vazio. Consultar e limpar mantêm cesta, subtotal e armazenamento.


## Gravação ao recriar os painéis da rota (20/12/2026)

Quando a rota recria Busca e Lista inteira já abertos, o navegador emite toggle. O aplicativo agora salva somente se o estado de abertura mudar. O cenário Selenium retorna à rota com ambos abertos, verifica zero gravações na reconstrução e confirma a persistência ao fechar cada painel pelo teclado.


## Remover produto na lista inteira — 24/12/2026
Em Ver a lista inteira, cada produto oferece Remover da lista com confirmação. Cancelar preserva a compra. Confirmar retira somente esse produto, mantém os filtros e atributos dos demais, recalcula corredor/contagens/totais e usa o salvamento existente. O foco volta à busca; ao remover o último produto, a rota mostra lista vazia com foco em Montar em casa e totais zerados. Não é a marcação Não achei.

Aceitação: três Selenium novos cobrem cancelamento/teclado, filtro de não encontrados e busca, uma gravação por ação, preservação dos demais produtos, troca de corredor, último item, falha de gravação/retry e recarga. Falha mantém a edição em memória e a lista salva anterior, conforme o fluxo existente. UI/Storage reais no Chrome isolado, catálogo fictício e falha de quota injetada; sem integração de PDV/pagamento, backend Java ou exclusão mútua entre abas. Conferir Actions/logs no PR #2. Sem dependência nova, dados reais ou envio externo.


## Remover não encontrados visíveis da lista inteira — 25/12/2026

Nova ação remove, após confirmação, somente produtos com estado não encontrado no recorte atual por nome/marca e filtro. Não depende do filtro de pendentes do corredor. Pego tem prioridade sobre faltou em marcações legadas sobrepostas; produtos ocultos pela busca, pegos e pendentes permanecem com quantidades/atributos intactos. Sem alvos, fica desabilitada e o handler não confirma nem grava. Cancelar preserva a lista.

Confirmar usa uma única chamada do salvamento existente, recalcula corredores/totais e mantém busca/filtros. Foco retorna à busca ou a Montar em casa ao esvaziar. Remoção individual compartilha a conclusão sem mudar seu contrato. Falha deixa a edição em memória e a lista salva anterior; retry grava o estado atual sem repetir a remoção.

Aceitação: dois Selenium novos, 131 previstos com os 129 anteriores e asserções preservados, cobrem teclado/cancelamento, recorte, filtros independentes, prioridade legada, duas remoções confirmadas, preservação integral dos demais dados, recarga, lista vazia e falha/retry com contagem de escritas. Sintaxe aprovada; handler real com DOM mínimo validou interseção/cancelamento/vazio/último item, sem constituir navegador. Conferir regressão integral e logs no Actions/PR #2.

Limites: catálogo fictício, UI/Storage reais no Chrome e falha de escrita injetada no negativo; sem backend Java, autenticação/PDV/pagamento reais, concorrência multiescritor, migração ou envio externo. Branch fix/persistencia-ao-sair para qa/test-automation, dependente do PR #1 aberto e fora da main.


Validação inicial: Actions 51803804594 aprovou 130/131, incluindo os 129 anteriores e o primeiro cenário novo. O segundo passou a remoção/falha/retry e falhou na espera após recarregar a lista vazia: rotear já redireciona rotas que exigem cesta para #/casa/plano. Corrigida somente essa expectativa recém-adicionada para o planejamento e URL exata, preservando a asserção de cesta vazia. Aplicação, regra de navegação e testes anteriores intactos. Sonda da função rotear real confirmou o redirecionamento; conferir nova regressão integral antes de declarar aprovação.


## Limpar filtros da lista inteira — 26/12/2026

Nova ação Limpar filtros restaura a busca vazia e desmarca Somente não encontrados, recalculando o recorte/subtotal/ações e devolvendo o foco à busca. Fica desabilitada sem critérios ativos. Limpar busca mantém seu contrato anterior; filtro de pendentes do corredor e dados da compra não mudam. Consultar/limpar não salva.

Aceitação: um Selenium novo cobre consulta vazia com ambos os critérios, limpeza por teclado, foco, lista inteira restaurada, botões de cópia/download, estado do corredor preservado e critérios isolados; compara estado salvo integral, texto bruto e zero gravações. Os 131 cenários anteriores permanecem; 132 previstos. Sintaxe e handler real com DOM mínimo aprovados localmente; conferir Actions/logs no PR #2 antes de declarar regressão aprovada.

Limites: Chrome/Storage isolados e catálogo fictício; sem backend Java, autenticação/PDV/pagamento reais ou serviços externos. O clique intermitente anterior na reutilização continua pendente de investigação, sem alterar asserções para contorná-lo. Branch fix/persistencia-ao-sair para qa/test-automation, dependente do PR #1 aberto; fora da main.


## Limpeza após falha ao iniciar download do recorte — 27/12/2026

Se o clique do link de download lançasse erro, o link oculto permanecia anexado ao documento, embora a URL fosse revogada. Reproduzido com a função real e DOM mínimo: um link restante antes e zero depois, uma revogação em ambos. A remoção agora fica em finally, cobrindo sucesso e falha, sem mudar o conteúdo/exportação ou o estado da compra.

Aceitação: um Selenium novo força erro no início do download, confere aviso, ausência de link, revogação única, filtros/dados/escritas preservados e nova tentativa com TXT real. Os 132 anteriores ficam intactos, 133 previstos. Sintaxe aprovada; conferir Actions/logs no PR #2. Falha injetada explicitamente, sem supor bloqueio real do navegador. Chrome/Storage isolados e catálogo fictício; sem backend Java, PDV/pagamento real, migração ou serviço novo. Clique intermitente anterior na reutilização continua pendente. Branch fix/persistencia-ao-sair para qa/test-automation, PR #1 aberto; fora da main.


## 28/12/2026 — Passo unitário sem efeito

Em quantidade como 1e20, Number não representa o incremento/decremento de uma unidade; +/− mantinham a quantidade e ainda salvavam. A ação agora recusa esse passo sem mutar/gravar e orienta edição direta. Quantidades comuns conservam o fluxo. Não limita ou repara quantidade antiga nem garante aritmética exata.

Aceitação: um Selenium novo prepara quantidade extrema, verifica + e − com aviso/estado bruto/dados/zero escritas, recupera com edição direta para 2 e incrementa normalmente para 3. Os 133 anteriores ficam intactos, 134 previstos. Sintaxe e reprodução aritmética aprovadas; conferir Actions/logs no PR #2. Chrome/Storage isolados e catálogo fictício; sem backend Java, PDV/pagamento real, migração ou dependência nova. Clique intermitente anterior na reutilização segue pendente. Branch fix/persistencia-ao-sair para qa/test-automation, PR #1 aberto; fora da main.


## Limpar marcações do recorte visível — 29/12/2026

Em Ver a lista inteira, Limpar marcações visíveis usa o recorte existente por nome/marca e não encontrados, independentemente do filtro do corredor. Após confirmação, volta pego/faltou para false somente nos produtos marcados do recorte. Mantém produtos, quantidades, atributos, código e dados fora do recorte; prioridade visual pego nas flags legadas continua. Sem alvos, botão desativado e handler não confirma/grava. Cancelar não modifica dados.

Salva uma vez pelo fluxo existente, recalcula contagens/totais, mantém filtros e foco na busca. Falha conserva edição em memória e dados salvos anteriores; retry grava o estado atual sem repetir limpeza. Não é a remoção dos produtos, o reinício de compra ou a limpeza do corredor inteiro.

Aceitação: dois Selenium novos, 136 previstos com os 134 anteriores intactos, cobrem confirmação/cancelamento/teclado, busca, filtros independentes, marcações legadas, múltiplos corredores, ausência de alvos, duas limpezas, preservação integral de produtos/atributos, escritas/foco/recarga e falha/retry com uma gravação. Sonda do handler real com DOM mínimo e sintaxe locais; conferir regressão integral/logs no Actions/PR #2. O clique intermitente anterior na reutilização permanece pendente.

Limites: Chrome/Storage isolados, catálogo fictício e falha de escrita injetada. Sem backend Java, autenticação/PDV/pagamento reais, exclusão mútua entre abas, dependência nova, migração ou envio externo. Branch fix/persistencia-ao-sair para qa/test-automation, PR #2 dependente do PR #1 aberto; fora da main.


## 30/12/2026 — Ordenar a lista inteira por nome

A–Z/Z–A usam pt-BR com números naturais e acentos/caixa equivalentes dentro de cada corredor; padrão continua por gôndola. A projeção usa cópia filtrada, mantém a sequência dos corredores e as ações por identidade. Combina busca/não encontrados sem interferir no filtro do corredor; limpar filtros mantém a ordem. Redesenho/edição preserva a seleção nesta aba; carregar/reler retorna ao padrão. TXT/clipboard seguem a mesma ordem e identificam a opção ativa. Consultar não lê/grava Storage nem reordena dados salvos.

Aceitação: dois Selenium novos cobrem ambos os sentidos/padrão, filtros/limpeza, totais/dados/escritas intactos, edição do produto correto com uma gravação, recarga, TXT real e clipboard controlado com conclusão antiga ignorada após mudar a ordem. Os 136 anteriores e asserções permanecem, 138 previstos; conferir Actions/logs. Sintaxe e seis projeções do código real com DOM mínimo aprovadas, incluindo nomes com números/acentos e texto literal. Isso não substitui navegador.

Limites: catálogo/preços fictícios e Chrome/Storage/arquivo isolados; clipboard adaptado explicitamente, sem validar permissões do sistema. Sem backend Java, autenticação/PDV/pagamento reais, exclusão mútua, migração, dependência ou envio externo. Clique interceptado intermitente anterior na reutilização continua pendente. Branch fix/persistencia-ao-sair, PR #2 para qa/test-automation depende do PR #1 aberto; fora da main.


## 31/12/2026 — Limpeza dos downloads JSON e TXT completo

Reproduzido nos três escritores: se o clique do link lança erro, ele permanecia no documento, embora a URL já fosse revogada. Cópia inválida, cópia da edição desta aba (inclusive pendente de salvar) e TXT completo agora removem o link em finally, no sucesso e na falha. Mantêm conteúdo, avisos, revogação e política de persistência existentes. O recorte TXT já possuía essa proteção.

Aceitação: três Selenium novos cobrem erro de clique injetado por nome de arquivo, zero links restantes, revogação única da URL criada, nenhum arquivo no negativo, armazenamento/sessão/visualização/escritas preservados e recuperação com download real do JSON original inválido, JSON da edição pendente e TXT completo. Os 138 anteriores e asserções intactos; 141 previstos. Sonda dos três caminhos reais com DOM mínimo reproduziu um link antes e zero depois, com uma revogação; sintaxe aprovada. Conferir Actions/logs no PR #2.

Limites: Chrome/Storage/arquivos isolados e catálogo fictício; falha de clique controlada não comprova bloqueio natural do navegador. Sem backend Java, autenticação/PDV/pagamento reais, migração, dependência ou envio externo. Intermitência anterior de clique na reutilização continua pendente de investigação, sem alterar asserções para contorná-la. Branch fix/persistencia-ao-sair para qa/test-automation, PR #1 aberto; fora da main.


## 01/01/2027 — Ordenar lista inteira por subtotal

Menor/Maior subtotal usa preço da marca exibida multiplicado pela quantidade, dentro de cada corredor; mantém sequência dos corredores e empates na ordem salva. Combina filtros e TXT/clipboard pela projeção existente. Consultar não grava; edição explícita de quantidade reaplica a ordem. Limpar filtros mantém seleção; recarga restaura padrão.

Aceitação: um Selenium novo cobre ambas as direções, TXT real, interseção/limpeza, ausência de escritas, edição por identidade com uma gravação e recarga. Os 141 anteriores e asserções permanecem; 142 previstos. Conferir Actions/logs no PR #2. Intermitência anterior de clique na reutilização segue pendente; não é corrigida por execução verde.

Catálogo/preços fictícios, Chrome/Storage isolados; sem backend Java, autenticação/PDV/pagamento real, migração, dependência ou envio externo. Branch fix/persistencia-ao-sair para qa/test-automation, dependente do PR #1 aberto; fora da main.
