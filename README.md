# Pila · Cada pila no lugar certo

Protótipo de app de compras de supermercado criado em equipe para o **AppJam da Expoagas 2026** (43ª Convenção Gaúcha de Supermercados, Porto Alegre).

**[Ver o protótipo funcionando →](https://dudu02170.github.io/poc-pila)**

## O problema

Fazer mercado com orçamento apertado é difícil: a pessoa monta a lista sem saber quanto vai gastar, se perde nos corredores e só descobre o total no caixa.

## A solução

O Pila divide a compra em dois momentos, e a tela muda conforme o momento:

1. **Em casa:** a pessoa diz quanto quer gastar e o Pila monta a cesta inteira dentro do orçamento, levando em conta o tamanho da família, por quanto tempo a compra precisa durar e restrições alimentares (sem lactose, sem glúten, sem carne, menos açúcar). Dá para escolher a linha de marcas (mais baratas, mais vendidas ou premium) e ver receitas com o que já está na cesta.
2. **No mercado:** a lista aparece na ordem dos corredores, com botões grandes para marcar com o polegar sem parar de andar. O total e o quanto ainda sobra do orçamento ficam sempre visíveis.
3. **No caixa:** um QR code fecha a compra sem passar item por item.

## Destaques técnicos

- **Arquivo único** (`index.html`) com HTML, CSS e JavaScript puro, sem frameworks e sem build.
- **Funciona offline e sem servidor:** conta, lista e orçamento ficam no `localStorage` do aparelho, e o QR code é gerado no próprio navegador.
- **Pensado para uso real:** o QR carregaria só o número do pedido. O caixa consultaria o servidor da loja para pegar a lista e o valor, então ninguém conseguiria forjar um QR mais barato.
- **Mobile first**, com alvos de toque grandes no modo mercado.

> Catálogo, preços e layout da loja são fictícios.

Alterações da lista são salvas localmente com debounce. Ao sair da conta ou trocar o documento por uma navegação/recarga normal, uma gravação pendente é feita antes de limpar o contexto. Isso preserva edições rápidas na chave do usuário atual. Se a gravação da lista falhar, um aviso informa que as alterações estão só na memória desta aba e oferece **Tentar salvar lista**. Mantenha a aba aberta: sair fica bloqueado enquanto houver uma alteração não gravada; após recuperar o armazenamento, tente salvar e depois sair. Falha ao remover a sessão também mantém o usuário na tela e pede nova tentativa de Sair. Não é garantia contra crash ou encerramento forçado; autenticação e pagamento continuam sendo demonstrações locais. Regressão e limites em `qa/KNOWN_ISSUES.md`.

Se a lista salva não puder ser lida ou tiver formato incompatível, a aplicação mantém os dados antigos e bloqueia sua sobrescrita. Você pode explorar uma lista temporária nesta aba; **Tentar ler lista** permite recuperar os dados quando o acesso/conteúdo for corrigido. Se houver alterações temporárias, a releitura pede confirmação antes de substituí-las. **Baixar cópia local** solicita o conteúdo textual atual da lista em um arquivo UTF-8, inclusive quando inválido. Confira o arquivo antes de usar **Usar lista temporária**: essa ação exige confirmação para descartar o conteúdo inválido e gravar os campos/itens atuais desta aba. A substituição é recusada se os dados já tiverem mudado ou se a leitura estiver inacessível. Não há reparo ou importação automática.

Antes de gravar uma lista do usuário, o Pila confere se o conteúdo salvo ainda é aquele lido por esta aba. Se outra aba já o alterou, mantém as edições locais em memória e oferece **Recarregar lista salva**, com confirmação antes de substituí-las. Antes de recarregar, **Baixar lista desta aba** permite guardar os campos e itens temporários em `pila-lista-desta-aba.json`. A mesma ação aparece quando uma edição não pode ser gravada ou a lista salva não pode ser lida. Ela copia somente a lista em memória, sem consultar/substituir o armazenamento nem incluir cadastro/sessão. Confira o arquivo: o download é apenas solicitado, não há importação automática e a cópia não libera a saída com pendências. Depois de conferir a lista atual, reaplique a edição desejada. A conferência é sequencial: ainda não garante exclusão mútua entre escritas simultâneas de abas diferentes.

## Buscar produtos
A busca no catálogo e no mercado aceita nomes com ou sem acentos, maiúsculas e espaços nas extremidades: `cafe` encontra Café e `feijao` encontra Feijão. No catálogo, vale também para a marca da linha selecionada. Mantém os filtros de corredor, Na cesta e restrições alimentares. No mercado, continua mostrando até oito produtos fora da cesta e exige ao menos duas letras/caracteres após normalização; só adicionar um item altera a compra. Nomes exibidos e dados salvos mantêm sua grafia original.

## Guardar e restaurar uma lista
Na etapa **Orçamento**, abra **Guardar ou restaurar uma lista**. **Baixar lista atual** solicita uma cópia JSON dos campos e itens atuais desta aba, mesmo sem falha de salvamento. Não grava nem consulta o armazenamento e não altera uma prévia de restauração já selecionada. A cópia usa `pila-lista-desta-aba.json`, sem incluir cadastro/sessão da aplicação; confira o arquivo antes de substituir sua lista. Uma lista vazia também pode ser copiada. Download solicitado não garante conclusão e não limpa pendências de salvamento.

**Baixar lista de compras (.txt)** gera uma versão para consultar fora do app, organizada por corredor, com quantidades, unidades, marcas e valores estimados. Copia a lista atual desta aba, inclusive edições ainda não salvas, sem alterar compra, prévia ou pendências. Lista vazia não gera arquivo; falha permite tentar novamente. Confira o download. O texto usa o catálogo fictício e não serve para restauração nem confirma preços ou pagamento.

Para restaurar como nova compra, escolha um JSON de lista do Pila com até 1 MiB. Confira produtos, quantidades, pessoas, dias e orçamento na prévia; selecionar o arquivo não substitui a lista. **Restaurar esta cópia** pede confirmação para substituir a lista e as edições atuais. Guarde seu trabalho antes de continuar; **Cancelar seleção** limpa apenas a prévia.

A restauração mantém produtos/quantidades/atributos, perfil, orçamento, marcas, canal e metadados da lista. Inicia uma nova compra: limpa marcações de pego/não encontrado, código, ajuste e navegação anteriores. Usa o catálogo fictício atual; não restaura preços históricos, contas ou pagamentos. Arquivo inválido/incompatível ou acima do limite é recusado. Não há envio do arquivo para servidor.

Avisos de leitura inválida ou conflito precisam ser resolvidos antes de restaurar. Uma mudança externa detectada ao gravar preserva os dados salvos e deixa a cópia confirmada em memória, com o aviso existente. Se a gravação falhar, não feche a aba: tente salvar novamente ou baixe a lista desta aba. Cancelar não altera a compra. A comparação continua sequencial, sem exclusão mútua de escritas simultâneas. Critérios e limites em `qa/KNOWN_ISSUES.md`.

## Reutilizar uma lista
Na tela Pagamento, **Reutilizar esta lista** mantém os produtos, quantidades, orçamento, perfil da casa e escolha de marcas. Após confirmação, limpa as marcações de pego/não encontrado, o código anterior e a navegação da compra; volta à cesta em casa para revisar e editar. Cancelar mantém a compra atual. **Começar nova compra** continua apagando a cesta após confirmação.

Não arquiva compras nem confirma pagamento: é uma cópia de trabalho reutilizada no protótipo local, com o catálogo fictício atual. A persistência depende do armazenamento do navegador; não há sincronização ou integração de caixa. Critérios e testes em `qa/KNOWN_ISSUES.md`.

## Como rodar

Não precisa instalar nada:

```bash
git clone https://github.com/Dudu02170/poc-pila.git
cd poc-pila
# abra o index.html no navegador
```

## Equipe

Arthur Porcher · Eduardo Fernandes · Leonardo Rocha · Matheus Barreiro · Matheus Borges

## Tecnologias

HTML · CSS · JavaScript · localStorage · GitHub Pages

No mercado, **Somente pendentes neste corredor** ajuda a consultar o que falta pegar. Itens pegos ou não encontrados ficam ocultos só no corredor atual; **Ver a lista inteira** permite revisar e desfazer marcações. O filtro mantém totais e dados da compra, acompanha a navegação desta aba e volta desligado ao recarregar.

O resumo do corredor distingue produtos pegos, ainda a pegar e não encontrados. As contagens são por produto da lista (não por unidade), incluem os itens ocultos pelo filtro de pendências e acompanham marcações, navegação e recarga. Um corredor sem pendências pode conter produtos não encontrados; isso não significa compra completa.

Listas antigas com marcações sobrepostas de pego/não encontrado seguem a prioridade visual de **pego** também no progresso e no pagamento. Consultar mantém os dados; uma ação explícita resolve as duas marcações somente no produto clicado. O progresso conta cada produto uma vez.

Na rota do mercado, **Ir ao próximo corredor com pendências** pula corredores já resolvidos e volta ao início se ainda houver itens a pegar. Mantém os produtos e o filtro visual, com foco no título do corredor após navegar. Se só o corredor atual tem pendências ou não há mais itens a pegar, informa a situação sem avançar ao caixa; os não encontrados continuam disponíveis para revisão na lista inteira.

Na cesta em casa, toque diretamente no número de um produto para **Editar quantidade**. O diálogo sugere o valor atual e aceita inteiros ou frações com vírgula/ponto. Cancelar, manter o valor ou informar quantidade inválida não grava; zero não remove o produto. A alteração mantém seus atributos e os demais itens, recalcula os totais e usa o salvamento local existente. Se a gravação falhar, mantenha a aba aberta e use Tentar salvar lista.

A edição direta de quantidade confere o total completo da cesta antes de aplicá-la. Se o valor exceder o limite numérico do cálculo monetário, informa o problema e mantém a lista e os dados salvos, permitindo corrigir a quantidade. Não ajusta o número automaticamente nem valida disponibilidade física.

O campo de orçamento é preenchido a partir do perfil/lista atual a cada abertura do planejamento. Orçamento ausente fica vazio e zero aparece como R$ 0,00, sem reutilizar o valor mostrado para outro perfil ou antes de uma releitura. Isso não altera dados salvos nem as regras para montar a cesta.

A busca por marca na cesta considera a marca realmente exibida, inclusive a versão econômica. Produtos fora da cesta continuam usando a opção de marca selecionada. Buscar não troca produtos, preços ou quantidades; escolher outro filtro de marcas mantém o comportamento já existente.

Na rota do mercado, **Qtd.** permite editar a quantidade no corredor atual ou na lista inteira sem voltar à montagem em casa. Mantém as marcações de pego/não encontrado e atualiza os valores; item não encontrado continua fora do total levado. As mesmas validações e avisos de salvamento da cesta continuam valendo.

Na rota, **Limpar marcações deste corredor** permite conferir novamente os itens após confirmação. Limpa pego/não encontrado somente no corredor atual, mantendo produtos, quantidades e os outros corredores. O filtro continua ativo e o total passa a refletir os itens ainda marcados como pegos. Se o salvamento falhar, mantenha a aba e use Tentar salvar lista.

Em **Ver a lista inteira**, use **Somente não encontrados na lista inteira** para revisar os produtos marcados como não encontrados, ocultando corredores sem resultados. A consulta mantém quantidades, valores e marcações; é independente do filtro de pendentes do corredor atual. Editar ou desmarcar atualiza a seleção. A preferência fica apenas nesta aba e volta desligada ao recarregar ou reler a lista/perfil.

Ao marcar ou desmarcar um produto na rota, o foco do teclado permanece na mesma ação do corredor ou da lista inteira. Se o filtro ocultar o produto, o foco volta ao filtro daquele contexto, que permanece selecionado. A consulta e o salvamento mantêm suas regras anteriores.


Em **Ver a lista inteira**, busque por nome do produto ou marca exibida, sem diferenciar acentos ou maiúsculas. A busca combina com **Somente não encontrados**; **Limpar busca** mantém esse filtro. Resultados e corredores se atualizam sem mudar quantidades, marcações ou dados salvos. A consulta acompanha a navegação e as edições nesta aba, mas é apagada ao recarregar ou reler uma lista/perfil.


Em **Ver a lista inteira**, **Baixar recorte visível (.txt)** copia somente os produtos que correspondem à busca por nome/marca e ao filtro de não encontrados. Inclui situação, quantidades, marcas, valores estimados e subtotal do recorte, por corredor. O arquivo é identificado como parcial; não indica compra concluída nem confirma pagamento. O filtro do corredor atual não limita este recorte. Lista sem resultados não gera arquivo. Usa a edição atual em memória e mantém os avisos de salvamento; baixar não salva a lista nem libera saída com pendências. **Baixar lista de compras (.txt)** no planejamento continua copiando a lista completa.


### Navegação de corredor pelo teclado
Ao usar Anterior, Próximo ou selecionar um corredor na rota do mercado, o foco segue para o título do corredor exibido. Lista aberta, busca, filtros e marcações são mantidos. Falhas de salvamento continuam visíveis e permitem tentar novamente; o foco não gera uma gravação adicional.


Em **Ver a lista inteira**, **Remover não encontrados visíveis** exclui, após confirmação, somente os produtos não encontrados que correspondem à busca atual. Produtos ocultos, pegos e pendentes são mantidos; sem alvos, o botão fica desativado. A ação preserva filtros, recalcula os totais e usa o salvamento existente. Se falhar, mantenha a aba aberta e use Tentar salvar lista. Não confirma compra nem pagamento.


Em **Ver a lista inteira**, **Limpar marcações visíveis** pede confirmação para voltar a pegar os produtos marcados no recorte atual. Limpa pego/não encontrado apenas nos resultados da busca e do filtro; mantém produtos, quantidades, atributos e marcações ocultas. Os filtros permanecem, e o foco volta à busca. Falha de salvamento conserva a edição nesta aba e permite Tentar salvar lista.


Em **Ver a lista inteira**, ordene os produtos por **Nome (A–Z)** ou **Nome (Z–A)** dentro de cada corredor. O padrão por gôndola e a sequência dos corredores são preservados. A ordem acompanha filtros, edições, cópia e TXT sem alterar a compra salva; Limpar filtros mantém a seleção. Recarregar ou reler a lista restaura o padrão.
