# Regressão de interface
JavaScript + Selenium; Node.js 22+ e Chrome.
```sh
cd qa
npm install
npm test
```
HEADLESS=false npm test exibe o Chrome. Servidor local e sessões limpas por cenário.
Cobertura: rotas protegidas, validação de login/cadastro, visitante, orçamento, cesta e sessão.
Os testes exercitam o HTML/JavaScript real do repositório. Nenhuma chamada de produção é necessária.
Relatório JUnit e evidências em reports/. A execução em PR usa GitHub Actions.
Limites: sem testes de e-mail, integrações externas ou múltiplos navegadores.

## Persistência durante saída e recarga
Total: 14 cenários (11 anteriores + três regressões de QA-PILA-001). Validam edição/saída/reentrada de visitante, conta sem alterar estado do visitante e recarga imediata, com preservação dos atributos e valores visíveis. Dois eventos DOM reais na mesma tarefa entram deterministicamente antes do debounce; não invocam funções internas nem substituem timers/localStorage. Após sair aguardam o prazo antigo para detectar gravação em chave anônima. Usam dados fictícios, servidor loopback e Chrome real no Actions.
Critérios, reprodução, limites e próximos passos em KNOWN_ISSUES.md. Não há backend Java, integração de autenticação/pagamento, garantia sob quota indisponível ou encerramento forçado. pagehide não é garantia em todos os navegadores; outros navegadores/dispositivos seguem pendentes. Resultado final deve ser conferido no PR/Actions.

## Reutilização da cesta
Total vigente: 18 Selenium (14 anteriores + quatro novos). Botão separado de nova compra; confirma reset de marcações/código, mantém cesta editada/perfil/orçamento/marcas/valores e volta à revisão em casa. Testes cobrem todos os campos esperados, lista/valores visíveis, refresh, nova ida ao mercado sem marcações/código, cancelamento, fluxo antigo de apagar cesta e isolamento conta/visitante. Perfil, restrição, quantidade, marca, marcações e canal são definidos por controles reais. Não chama funções internas nem substitui storage/confirm; o QR continua sendo demonstração local, sem pagamento/PDV real. Resultado final no Actions do PR #2; reprodução e limites em KNOWN_ISSUES.md.

## Falhas de gravação da lista e saída
Total vigente: 23 Selenium (18 anteriores + cinco novos). Aviso visível com retry conserva edição em memória; Sair não limpa contexto com pendência que falhou. Falha de remoção da sessão informa nova tentativa de Sair. Testa retry ainda bloqueado/recuperado/refresh, saída rápida, conta preservando visitante/cadastro e reutilização em memória seguida de gravação. Injeta erros temporários apenas em setItem/removeItem da chave alvo; storage restante e UI reais no Chrome de QA. Não mede quota/permissão reais. Asserções anteriores mantidas; critérios e limites em KNOWN_ISSUES.md. Não cobre garantia de cadastro/login, leitura corrompida, concorrência entre abas, outros navegadores ou backend Java.

## Proteção contra falha de leitura
Total vigente: 31 Selenium (23 anteriores + oito novos). JSON/formato inválido ou leitura negada bloqueia escrita do estado e oferece Tentar ler lista. Edições temporárias só são substituídas por releitura válida após confirmação. Testa bytes antigos preservados, quatro estruturas incompatíveis, cancelamento/aceite, restauração de campos/valores, erro getItem e recuperação, defaults/metadado de estado parcial válido. Corrupção fictícia no storage real; somente erro getItem da chave alvo é injetado. Não valida permissões reais, reparo/reset, concorrência ou backend. Critérios, compatibilidade e limites em KNOWN_ISSUES.md; evidência final no PR #2/Actions.

## Cópia e substituição explícita de conteúdo inválido
Total vigente: 36 Selenium (31 anteriores + cinco novos). Download real configurado em diretório isolado por cenário; espera arquivo JSON concluído e compara conteúdo pelo Node. Cobre cópia/cancelamento/substituição preservando trabalho e outra chave, leitura negada sem descarte, escrita falha/retry, duas abas com recusa de cópia antiga e conta sem alterar visitante/cadastro. Não simula Blob/URL/download; somente falhas de métodos Storage na chave alvo são injetadas. Arquivos são fictícios e entram em reports/ com o JUnit no artefato do Actions. A aplicação informa download solicitado; cópia não repara/importa. Substituição exige confirmação e comparação sequencial; não é exclusão mútua entre abas. Critérios e limites completos em KNOWN_ISSUES.md; não há backend Java ou integração de pagamento.

## Detecção de cópia desatualizada entre abas
Total vigente: 41 Selenium (36 anteriores + cinco novos). Antes de gravar, compara o texto bruto conhecido com o atual na chave do usuário. Conflito mantém alterações em memória e pede recarga confirmada; depois é preciso reaplicar a edição. Testes cobrem duas abas, cancelamento/saída, reutilização, conteúdo inválido externo, recuperação seguida de edição, formatação antiga e falha de conferência/retry. Somente erro getItem é injetado; storage/abas/UI reais de QA, dados fictícios. Comparação é sequencial e não prova exclusão mútua ou escrita simultânea segura. Critérios e próxima etapa em KNOWN_ISSUES.md. Resultado final no Actions do PR #2; sem backend Java ou novos serviços.

## Cópia do trabalho pendente desta aba
Total vigente: 46 Selenium (41 anteriores + cinco novos). Download real do JSON da edição em conflito, quota simulada preservando metadados/retry, trabalho temporário com getItem negado, isolamento da conta/cadastro/visitante e falha de criação da URL seguida de novo download real. Lê e compara todos os campos do arquivo concluído pelo Chrome, com armazenamento e sessão intactos. Erros de Storage/URL são injetados apenas nos cenários negativos; não simula download bem-sucedido nem valida quota real. Critérios/limites em KNOWN_ISSUES.md; resultados no PR #2/Actions.

## Restauração explícita de arquivo local
Total vigente: 61 Selenium (46 anteriores + quinze novos). Usa input file real, arquivos locais fictícios e File.text real no sucesso; cobre ida e volta de um download real, prévia sem escrita, cancelamentos, seis formatos inválidos, tamanho, falha de gravação/retry, duas abas, isolamento da conta com limpeza de código/marcações, bloqueio de leitura, falha de File.text e resultado atrasado após cancelar. Asserções de estado inteiro, arquivos, sessão/cadastro e UI preservadas. Somente erros de Storage/File.text e atraso controlado são injetados nos casos negativos; não integra autenticação/pagamento, backend Java ou serviço externo. Critérios/limites em KNOWN_ISSUES.md; resultado final no PR #2/Actions.

## Guardar uma lista sem falha de armazenamento
Total vigente: 66 Selenium (61 anteriores + cinco novos). Baixar lista atual em Orçamento funciona sem pendência/erro, reutilizando o exportador da lista em memória. Testes cobrem cópia/restauração de arquivo real após outra edição; cópia vazia sem criar estado salvo e restauração explícita; preservação de prévia selecionada diferente da lista atual; conta sem incluir cadastro/sessão ou alterar visitante; falha de URL/retry sem pendência falsa. Comparação integral do JSON, Storage e Chrome reais de QA. Somente erro de URL é injetado no cenário negativo; não simula downloads bem-sucedidos. Critérios/limites em KNOWN_ISSUES.md e resultados no PR #2/Actions.

## Código da compra exibido como texto
Total vigente: 69 Selenium (66 anteriores + três regressões de QA-PILA-005). Exercita texto persistido com marcação/evento benigno sem criar elementos/executar marcador; caracteres literais da conta com isolamento; código normal com QR/estado iguais após recarga. UI, storage e QR locais reais; não simula renderização nem valida pagamento externo. Critérios e limites em KNOWN_ISSUES.md; resultado final no PR #2/Actions.


Lista de compras TXT: quatro cenários adicionais (73 no total) cobrem conteúdo integral por corredor, quantidades fracionárias/marca econômica, lista vazia, falha de URL/retry com edição não salva e conta com prévia preservada. Arquivos reais baixados pelo Chrome são lidos pelo Node. Mantém os 69 anteriores. O texto usa catálogo fictício, não restaura compras nem valida preço/pagamento externo. Critérios em qa/KNOWN_ISSUES.md.

## Busca sem acentos
Total vigente: 76 cenários Selenium (73 anteriores + três). Nome/marca no catálogo e nome no mercado usam comparação normalizada; grafia e dados originais preservados. Cobre caixa/espaços, acentos compostos/decompostos, marca, resultado vazio/texto literal/limpeza, filtros de corredor/cesta/restrições, mínimo da busca do mercado, exclusão de item já adicionado e preservação da cesta/Storage durante consulta. Duas fixtures fictícias explícitas nos testes; servidor, dependências e asserções anteriores inalterados. Resultado/JUnit no PR #2/Actions. Sem backend Java, integração de pagamento/PDV ou serviço real.

## Pendências no corredor atual
Total vigente: 79 Selenium (76 anteriores + três novos). Controle por checkbox/teclado filtra somente as linhas do corredor atual; a lista inteira continua disponível para rever/desfazer marcações. Testa zero gravações ao alternar, foco e resumo preservados; último item marcado/estado vazio e desfazer pego/não encontrado; navegação com filtro ativo e recarga sem persistir a preferência. Usa quatro itens fictícios declarados no teste, UI e Storage reais no Chrome isolado. Asserções anteriores, servidor, fixture geral e dependências mantidos. Critérios/limites em KNOWN_ISSUES.md; resultado final no PR #2/Actions.

## Resumo correto dos estados do corredor
Total vigente: 81 Selenium (79 anteriores + dois de QA-PILA-007). Exercitam lista mista, todos não encontrados, filtro sem linhas, todos pegos, desfazer, navegação e recarga, com contagens singulares/plurais, cesta completa e sessão conferidas. Fixtures fictícias explícitas; handlers, renderizador e Storage reais em Chrome isolado. Não simula sucesso nem chama funções internas. Critérios/limites em KNOWN_ISSUES.md e resultado/logs no PR #2/Actions. Sem backend Java existente ou integração de pagamento.

## Quantidade editável diretamente
Tocar no número de um produto da cesta abre o diálogo nativo com a quantidade atual. Aceita inteiros/frações positivos e finitos com vírgula/ponto, sem remover em zero. Cancelar/igual/inválido não grava; valor válido altera qtd/qtdPlena e preserva os demais campos, com foco no botão após redesenhar. Três Selenium novos, 89 previstos com 86 anteriores intactos: teclado, totais independentes/recarga e metadados; cancelamento/validação sem escrita; falha/retry na conta sem alterar visitante/cadastro. Mesmos suporte/fixtures gerais/dependências e protocolos; somente escrita é negada no negativo. Critérios/limites em KNOWN_ISSUES.md e evidência final no Actions/PR #2. Não valida autenticação/pagamento/concorrência reais.

## Limite do total na edição de quantidade (QA-PILA-009)
91 Selenium previstos: 89 anteriores e dois novos. Quantidade finita que estoura subtotal ou total em centavos é recusada antes de alterar/gravar a cesta. Conferem estado/visualização/zero escrita, preços de referência independentes, correção com vírgula, grande total ainda calculável e recarga. Suporte, fixture geral, dependências e asserções anteriores intactos. Seis vetores do handler real/sintaxe aprovados; resultado integral/logs no Actions/PR #2. Vetores extremos não são cestas físicas; não valida integração real/concorrência nem repara dados legados. Critérios/limites em KNOWN_ISSUES.md.

## Orçamento do perfil/lista atual (QA-PILA-010)
95 Selenium previstos: 91 anteriores e quatro novos. Troca visitante→conta criada sem orçamento na mesma página limpa o campo; retorno a cada perfil mostra seu valor, preservando listas/cadastro/sessão. Três casos de releitura explícita de cópia externa com orçamento nulo, zero ou ausente conferem campo correto, zero gravações na leitura, cesta desabilitada e correção/recarga posteriores. UI/Storage reais isolados; cópia externa é fixture explícita. Nenhuma alteração em suporte/fixtures gerais/dependências ou asserções anteriores. Sintaxe e função real isolada antes/depois aprovadas; resultado integral/logs no Actions/PR #2. Sem autenticação/PDV/pagamento reais, backend Java existente ou serviço externo. Critérios em KNOWN_ISSUES.md.

## Busca pela marca apresentada (QA-PILA-011)
97 Selenium previstos: dois novos mantêm os 95 anteriores. Item econômico usa sua marca exibida, marca padrão oculta deixa de corresponder e nome continua pesquisável. Produto fora da cesta e troca explícita de filtro premium mantêm regras existentes; aba/corredor, preços/quantidades/flags/metadados e Storage completos conferidos, sem gravação de consulta. Reutiliza quantityFixture/suporte/dependências existentes. Cinco sondagens do render real e sintaxe aprovadas; conferir resultado/logs no Actions/PR #2. Catálogo fictício, sem autenticação/PDV/pagamentos reais. Critérios/limites em KNOWN_ISSUES.md.

## Quantidade na rota do mercado
Três Selenium novos, 100 previstos com os 97 anteriores preservados, exercitam Qtd. no corredor e na lista inteira: marcações/metadados, totais independentes, teclado/foco/recarga, cancelamentos/inválidos/limite numérico e falha/retry de persistência. Compartilha validação com a cesta em casa, sem mudar suporte/fixtures/dependências/protocolo. Catálogo e serviços são fictícios/isolados; critérios/limites em KNOWN_ISSUES.md e execução/logs no Actions/PR #2.

## Revisar marcações do corredor
Três Selenium novos (103 previstos, 100 anteriores intactos) cobrem limpeza confirmada apenas no corredor atual, cancelamento/guarda sem marcações, filtro/lista aberta/foco/recarga, flags legadas com itens externos preservados e falha/retry do Storage. Catálogo fictício, sem PDV/pagamento reais. Suporte, fixtures gerais, dependências e protocolo intactos; critérios/limites em KNOWN_ISSUES.md e resultado/logs no Actions/PR #2.

## Filtro de não encontrados na lista inteira
Três Selenium novos, 106 previstos com os 103 anteriores intactos, cobrem teclado/contagem, corredores vazios, independência do filtro de pendentes e consulta sem gravações; edição de quantidade/desmarcação, navegação/lista aberta/recarga e prioridade de pego em flags legadas. Ver critérios em KNOWN_ISSUES.md. Filtro somente visual, reiniciado ao reler lista/perfil; não busca estoque da loja. UI/Storage reais no Chrome isolado, catálogo fictício, sem autenticação/PDV/pagamento ou concorrência segura. Resultado/logs integrais no Actions/PR #2.

## Foco após marcar produtos na rota (QA-PILA-012)
Três Selenium novos, 109 previstos, preservam os 106 anteriores: pego/não encontrado/desfazer via Enter, foco no novo botão do mesmo contexto ou no filtro quando a linha some, lista inteira versus cópia no corredor, flags legadas, erro/retry e dados/gravações completos. Foco não altera filtro ou adiciona escrita. Oito combinações do handler real/DOM mínimo passaram antes da regressão integral; não substitui navegador. Suporte/fixtures gerais/dependências/persistência intactos. Chrome/Storage reais, erro de escrita controlado; leitor de tela e outros navegadores pendentes. Critérios/limites em KNOWN_ISSUES.md; conferir Actions/logs no PR #2.


Busca da lista inteira (QA-PILA-013): três Selenium novos, 112 previstos com os 109 anteriores intactos. Nome/marca normalizados, marca econômica efetivamente exibida, combinação com não encontrados, limpar/vazio/grupos, foco e consulta sem escrita; quantidade/navegação/recarga e erro/retry/flags legadas com estado completo. Doze combinações do filtro real com DOM mínimo e sintaxe passaram localmente; conferir regressão integral/logs no PR #2. Sem novos serviços/dependências, sem autenticação/PDV/pagamento reais; critérios e limites em KNOWN_ISSUES.md.


## TXT do recorte visível — 14/12/2026
Três Selenium novos (115 previstos, 112 anteriores intactos) cobrem arquivo real da seleção compartilhada com a busca/não encontrados, quantidades/situações/marca econômica/subtotal independentes, sem leitura/escrita de Storage; preservação de filtros/estado/progresso; edição pendente de gravação, aviso/retry; vazio/flags legadas e falha de URL com recuperação. Sintaxe e sonda isolada dos helpers reais com catálogo fictício aprovadas; não substituem Chrome. Conferir Actions/logs no PR #2. Critérios em KNOWN_ISSUES.md (QA-PILA-014). Sem backend Java, serviços/dependências novos ou integração PDV/pagamento; Chrome isolado, catálogo fictício e falhas negativas injetadas. Branch fora da main.


## QA-PILA-015 — Foco perdido ao trocar corredor (15/12/2026)
Reconfirmado nos handlers reais de Anterior, Próximo e seleção direta: desenharRota substitui o controle acionado sem restaurar foco. Sonda com DOM/render mínimos reproduziu body nos três caminhos; não constitui execução anterior em navegador.

Correção: após a troca existente, foca o título do corredor redesenhado, como já ocorre em Próximo com pendências. Mantém corredor escolhido, lista aberta, filtros/busca, produtos, quantidades, marcações, código e as chamadas existentes de salvamento. Não altera a saída para o caixa no último corredor nem cria preferência/gravação de foco.

Aceitação: dois Selenium novos, 117 previstos com os 115 anteriores literalmente preservados. Teclado para próximo/anterior/seleção direta, título focado e unidade atual; uma gravação por troca com estado completo e totais preservados; filtros independentes/lista aberta/flags legadas, falha de escrita mantendo a navegação em memória, retry e recarga. Quatro sondagens locais dos handlers reais aprovadas (incluindo o caminho de pendências preservado), com mesma chamada única de salvar e cesta/código intactos. Sintaxe inline/specs aprovada; conferir resultado integral e logs no Actions/PR #2.

Limites: Chrome isolado, catálogo fictício e UI/Storage reais; erro de escrita injetado apenas no negativo. Não valida leitor de tela, outros navegadores, autenticação/PDV/pagamento reais, backend Java ou exclusão mútua entre escritores. Sem dado real, migração, serviço/dependência nova ou envio externo. Branch fix/persistencia-ao-sair → qa/test-automation, dependente do PR #1 aberto e fora da main; sem merge/force-push.
