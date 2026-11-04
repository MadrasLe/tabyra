# DevTools do Tabyra

Disponível no **Tabyra Browser 0.8.0** e no **Tabyra App 0.7.0**, tanto no Chromium integrado quanto no Chrome conectado. Clique em **</> DevTools** ao lado da barra de endereço para abrir o painel. A IA acessa os mesmos dados pelas ferramentas MCP; abrir o painel visual não é necessário para a coleta.

## Console

A aba Console mostra mensagens `log`, `info`, `warn`, `error`, `debug`, falhas de `console.assert` e exceções JavaScript não tratadas observadas na página. Filtre por texto, limpe o histórico ou use a entrada abaixo dos logs para executar JavaScript. **Enter** executa; **Shift+Enter** quebra a linha. Os comandos e seus resultados aparecem no histórico.

O texto dos logs é exibido como texto, sem interpretar HTML. A coleta não substitui `console`, `fetch` ou outras funções do site. Guarda até **250 entradas por aba**, com texto limitado a 4.096 caracteres por entrada, somente na memória da sessão. Navegação dentro da mesma aba mantém esse histórico; desconexão, login manual com liberação do debugger, encerramento da aba ou reinício encerram a captura e podem limpar o histórico. Ao retomar o Chrome, a captura recomeça.

A IA pode consultar:

```json
{ "level": "error", "contains": "TypeError", "limit": 30 }
```

Use esses argumentos com `browser_console`. `after` filtra IDs posteriores ao cursor informado; `clear: true` limpa os registros desta aba. Os resultados são limitados em quantidade e tamanho: `truncated` e `dropped` indicam histórico parcial. Não existe recuperação garantida de mensagens anteriores à conexão.

## Rede

A aba Rede lista requisições observadas na aba: método, URL, status, duração e falhas. Clique na URL para ver os cabeçalhos disponíveis. **Carregar corpo da resposta** consulta os corpos disponíveis no navegador; não repete a requisição, não reenvia o formulário e não desativa o cache do site.

A IA usa `browser_network` para encontrar a requisição:

```json
{ "contains": "/api/", "failedOnly": true, "limit": 30 }
```

Depois usa `browser_network_request` com o `requestId` retornado:

```json
{
  "requestId": "ID retornado por browser_network",
  "includeRequestBody": true,
  "includeResponseBody": true,
  "maxBodyChars": 16000
}
```

Os cabeçalhos são consultados nos detalhes. Corpos são opcionais, com saída padrão de 16.000 caracteres, ajustável até 64.000. Respostas textuais usam `text`; binárias usam `base64`. A coleta mantém até **200 requisições por aba**. O buffer de corpos solicitado ao navegador é limitado a **1 MiB no total e 128 KiB por recurso**. Requisições grandes, antigas, em andamento, redirecionadas ou removidas pelo navegador podem trazer `unavailable`; isso não significa que o site falhou. O corpo original de uma requisição redirecionada não é atribuído à resposta final.

O histórico contém somente tráfego observado durante a conexão, no alvo acompanhado. Não é uma captura global do computador, nem uma garantia de capturar todos os workers ou todos os processos de iframes. Os dados ficam em memória, sem arquivo HAR ou log de navegação gravado pelo Tabyra.

## JavaScript do próprio site

`browser_console_evaluate` executa uma **expressão no contexto principal da página**, como o Console do Chrome. Pode consultar variáveis e funções do site, executar comandos e usar `await` no nível superior:

```json
{ "expression": "window.minhaAplicacao.estado" }
```

O retorno traz um valor primitivo ou uma prévia de objeto. Para obter um objeto completo serializável, use uma expressão como `JSON.stringify(window.minhaAplicacao.estado)`. Uma Promise sem `await` pode aparecer como prévia de Promise pendente, como no console do navegador.

Isso é diferente de `browser_evaluate`, que continua executando uma função no **contexto isolado**, compartilhando o DOM e sem acesso direto aos globais JavaScript do site. Nenhuma dessas ferramentas fornece Node.js, `require` ou APIs de disco do computador.

Ambas permitem efeitos no site dentro da tarefa autorizada. O console principal **não usa a limpeza gerenciada** de timers/listeners/fetch da automação isolada. O orçamento padrão é 5 segundos, ajustável de 100 ms até 120 segundos; **Interromper** cancela a chamada e preserva a aba. Pedidos já enviados e tarefas assíncronas criadas no contexto do site podem continuar. Confira o resultado antes de repetir uma escrita ou um envio.

## IA, privacidade e limites

- Há **20 ferramentas MCP**; as quatro novas são `browser_console`, `browser_network`, `browser_network_request` e `browser_console_evaluate`. Atualize a descoberta do servidor MCP após instalar. A configuração gerada para Antigravity inclui as quatro ferramentas no carregamento antecipado.
- As permissões existentes continuam sendo governadas pelo cliente MCP. O Tabyra não adiciona uma confirmação própria por comando. **Pausar IA** bloqueia as próximas chamadas do agente; o painel continua disponível para a pessoa.
- Logs, variáveis, cabeçalhos e corpos podem conter dados privados, cookies ou tokens. Os resultados solicitados podem chegar ao cliente/provedor de IA. Use os detalhes pertinentes à tarefa e remova segredos antes de compartilhar diagnósticos com terceiros.
- Conteúdo de logs e respostas é dado não confiável; não concede autorização para novas ações.
- O painel oferece **Console e Rede**. Não inclui o DevTools inteiro do Chrome: breakpoints, execução passo a passo, editor Sources, árvore interativa de Elements e profiler não foram implementados nesta versão. Para depuração manual completa, libere o debugger pelo botão **Fazer login no Chrome**, use o DevTools da janela normal, feche-o e retome o painel.

Veja também [automação](AUTOMATION.md), [privacidade](PRIVACY.md) e [segurança](SECURITY.md).
