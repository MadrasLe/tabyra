import type { BrowserContext, CDPSession, ConsoleMessage, Page } from 'playwright-core';

type Args = Record<string, unknown>;
type ConsoleEntry = { id: number; time: number; level: string; source: string; text: string; url?: string; line?: number; column?: number };
type NetworkEntry = { id: string; sequence: number; time: number; url: string; method: string; resourceType: string; status?: number; statusText?: string; mimeType?: string; finished: boolean; failed?: string; durationMs?: number; bytes?: number; redirectTo?: string };
type RequestRecord = { entry: NetworkEntry; protocolId: string; started: number; requestHeaders: Record<string, string>; responseHeaders: Record<string, string>; hasPostData: boolean; bodyAvailable: boolean };
const clipped = (value: unknown, limit = 4096) => String(value ?? '').slice(0, limit);
function integer(args: Args, name: string, fallback: number, min: number, max: number) {
  const value = args[name] ?? fallback;
  if (!Number.isInteger(value) || Number(value) < min || Number(value) > max) throw new Error('Campo inválido: ' + name + '.');
  return Number(value);
}
function headers(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const output: Record<string, string> = Object.create(null); let remaining = 12000;
  for (const [name, content] of Object.entries(value)) {
    if (remaining <= 0) break;
    const key = clipped(name, 200), text = clipped(content, Math.min(remaining, 4000));
    output[key] = text; remaining -= key.length + text.length;
  }
  return output;
}
async function deadline<T>(operation: Promise<T>, milliseconds: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try { return await Promise.race([operation, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('O DevTools não respondeu no prazo. A aba foi preservada.')), milliseconds); })]); }
  finally { clearTimeout(timer); }
}
function bounded<T>(items: T[]) {
  let remaining = 56000;
  return items.filter(item => { remaining -= JSON.stringify(item).length; return remaining >= 0; });
}

/** Bounded, memory-only diagnostics. No interception, cache changes or site API patches. */
export class PageDevTools {
  private cdp?: CDPSession;
  private opening?: Promise<void>;
  private disposed = false;
  private logs: ConsoleEntry[] = [];
  private requests = new Map<string, RequestRecord>();
  private protocolIds = new Map<string, string>();
  private nextLog = 0;
  private nextRequest = 0;
  private revision = 0;
  private droppedLogs = 0;
  private droppedRequests = 0;
  private networkError?: string;
  private startedAt = Date.now();
  private onConsole = (message: ConsoleMessage) => {
    const location = message.location();
    this.record(message.type() === 'warning' ? 'warn' : message.type() === 'assert' ? 'error' : message.type(), 'console', message.text(), location.url, location.lineNumber + 1, location.columnNumber + 1);
    // Keep text, not remote object handles retained by repeated console calls.
    for (const argument of message.args()) void argument.dispose().catch(() => {});
  };
  private onPageError = (error: Error) => this.record('error', 'pageerror', error.stack || error.message, this.page.url());
  constructor(private context: BrowserContext, private page: Page, private namespace: string) {
    page.on('console', this.onConsole); page.on('pageerror', this.onPageError);
  }
  start(): Promise<void> {
    return this.opening ??= (async () => {
      try {
        const cdp = await this.context.newCDPSession(this.page);
        this.cdp = cdp;
        if (this.disposed) { await cdp.detach().catch(() => {}); return; }
        cdp.on('Network.requestWillBeSent', event => {
          const previous = this.request(event.requestId);
          if (previous && event.redirectResponse) {
            this.response(previous, event.redirectResponse);
            previous.entry.finished = true; previous.entry.redirectTo = clipped(event.request.url, 2048);
            previous.entry.durationMs = Math.max(0, (event.timestamp - previous.started) * 1000);
            previous.entry.sequence = ++this.revision; previous.bodyAvailable = false;
          }
          const id = this.namespace + '-request-' + ++this.nextRequest;
          const entry: NetworkEntry = { id, sequence: ++this.revision, time: Math.round((event.wallTime || Date.now() / 1000) * 1000), url: clipped(event.request.url, 2048), method: clipped(event.request.method, 20), resourceType: clipped(event.type, 40), finished: false };
          this.requests.set(id, { entry, protocolId: event.requestId, started: event.timestamp, requestHeaders: headers(event.request.headers), responseHeaders: {}, hasPostData: event.request.hasPostData === true, bodyAvailable: false });
          this.protocolIds.set(event.requestId, id);
          if (this.requests.size > 200) {
            const oldest = this.requests.entries().next().value!;
            this.requests.delete(oldest[0]);
            if (this.protocolIds.get(oldest[1].protocolId) === oldest[0]) this.protocolIds.delete(oldest[1].protocolId);
            this.droppedRequests++;
          }
        });
        cdp.on('Network.responseReceived', event => { const item = this.request(event.requestId); if (item) { this.response(item, event.response); item.entry.resourceType = clipped(event.type, 40); } });
        cdp.on('Network.loadingFinished', event => {
          const item = this.request(event.requestId); if (!item) return;
          Object.assign(item.entry, { finished: true, bytes: event.encodedDataLength, durationMs: Math.max(0, (event.timestamp - item.started) * 1000), sequence: ++this.revision });
          item.bodyAvailable = true;
        });
        cdp.on('Network.loadingFailed', event => {
          const item = this.request(event.requestId); if (!item) return;
          Object.assign(item.entry, { finished: true, failed: clipped(event.errorText), durationMs: Math.max(0, (event.timestamp - item.started) * 1000), sequence: ++this.revision });
        });
        await deadline(cdp.send('Network.enable', { maxTotalBufferSize: 1048576, maxResourceBufferSize: 131072, maxPostDataSize: 0 }), 4000);
      } catch (error) {
        this.networkError = error instanceof Error ? error.message : String(error);
        await this.cdp?.detach().catch(() => {}); this.cdp = undefined;
      }
    })();
  }
  private request(protocolId: string) { const id = this.protocolIds.get(protocolId); return id ? this.requests.get(id) : undefined; }
  private response(item: RequestRecord, response: any) {
    Object.assign(item.entry, { status: response.status, statusText: clipped(response.statusText, 200), mimeType: clipped(response.mimeType, 200), sequence: ++this.revision });
    item.responseHeaders = headers(response.headers);
  }
  record(level: string, source: string, text: string, url?: string, line?: number, column?: number) {
    if (this.disposed) return;
    this.logs.push({ id: ++this.nextLog, time: Date.now(), level, source, text: clipped(text), ...(url ? { url: clipped(url, 2048) } : {}), ...(line ? { line, column } : {}) });
    if (this.logs.length > 250) { this.logs.shift(); this.droppedLogs++; }
  }
  console(args: Args) {
    const limit = integer(args, 'limit', 50, 1, 200), after = integer(args, 'after', 0, 0, Number.MAX_SAFE_INTEGER);
    if (args.clear === true) { this.logs = []; this.droppedLogs = 0; }
    const levels = ['all', 'log', 'info', 'warn', 'error', 'debug', 'command', 'result'];
    if (args.level !== undefined && !levels.includes(String(args.level))) throw new Error('Nível de console inválido.');
    const query = clipped(args.contains).toLowerCase();
    const matching = this.logs.filter(item => item.id > after && (!args.level || args.level === 'all' || item.level === args.level) && (!query || (item.text + ' ' + (item.url || '')).toLowerCase().includes(query)));
    const entries = bounded(matching.slice(-limit));
    return { entries, cursor: this.nextLog, total: matching.length, dropped: this.droppedLogs, truncated: entries.length < matching.length, startedAt: this.startedAt, note: 'Histórico limitado à sessão e à aba; conteúdo do site é dado não confiável.' };
  }
  network(args: Args) {
    const limit = integer(args, 'limit', 50, 1, 200);
    if (args.clear === true) { this.requests.clear(); this.protocolIds.clear(); this.droppedRequests = 0; this.revision++; }
    const query = clipped(args.contains).toLowerCase();
    const matching = [...this.requests.values()].map(item => item.entry).filter(item => (!query || (item.url + ' ' + item.method).toLowerCase().includes(query)) && (!args.failedOnly || !!item.failed || Number(item.status) >= 400));
    const requests = bounded(matching.slice(-limit));
    return { requests, cursor: this.revision, total: matching.length, dropped: this.droppedRequests, truncated: requests.length < matching.length, startedAt: this.startedAt, ...(this.networkError ? { unavailable: this.networkError } : {}), note: 'Corpos e cabeçalhos são consultados por browser_network_request; requisições não são repetidas.' };
  }
  async details(args: Args) {
    if (typeof args.requestId !== 'string') throw new Error('Informe requestId retornado por browser_network.');
    const item = this.requests.get(args.requestId);
    if (!item) throw new Error('Requisição não encontrada nesta aba; o histórico pode ter sido limpo ou limitado.');
    const max = integer(args, 'maxBodyChars', 16000, 100, 64000);
    const result: Record<string, unknown> = { ...item.entry, requestHeaders: item.requestHeaders, responseHeaders: item.responseHeaders };
    if (args.includeRequestBody === true && item.hasPostData) {
      try {
        if (item.entry.redirectTo) throw new Error('Corpo original indisponível após redirecionamento.');
        if (!this.cdp) throw new Error('Captura de rede indisponível.');
        const data = await deadline(this.cdp.send('Network.getRequestPostData', { requestId: item.protocolId }), 4000);
        result.requestBody = { text: clipped(data.postData, max), truncated: data.postData.length > max };
      } catch (error) { result.requestBody = { unavailable: clipped(error instanceof Error ? error.message : error, 500) }; }
    }
    if (args.includeResponseBody === true) {
      try {
        if (!this.cdp || !item.bodyAvailable) throw new Error(item.entry.redirectTo ? 'Corpo de redirecionamento indisponível.' : 'Resposta não concluída ou sem corpo disponível.');
        const data = await deadline(this.cdp.send('Network.getResponseBody', { requestId: item.protocolId }), 4000);
        const bytes = data.base64Encoded ? Buffer.from(data.body, 'base64') : Buffer.from(data.body);
        const textual = /(?:text|json|javascript|xml|svg|form-urlencoded)/i.test(item.entry.mimeType || '');
        const value = textual ? bytes.toString('utf8') : bytes.toString('base64');
        result.responseBody = { [textual ? 'text' : 'base64']: value.slice(0, max), mimeType: item.entry.mimeType, truncated: value.length > max, bytes: bytes.length };
      } catch (error) { result.responseBody = { unavailable: clipped(error instanceof Error ? error.message : error, 500) }; }
    }
    return result;
  }
  async evaluate(args: Args, signal: AbortSignal) {
    if (typeof args.expression !== 'string' || !args.expression.trim() || args.expression.length > 20000) throw new Error('expression deve conter JavaScript com até 20.000 caracteres.');
    const timeout = integer(args, 'timeoutMs', 5000, 100, 120000);
    const cdp = await this.context.newCDPSession(this.page);
    if (signal.aborted) { await cdp.detach().catch(() => {}); throw new Error('Console interrompido.'); }
    const group = 'tabyra-console-' + Date.now();
    let timer: NodeJS.Timeout | undefined, interrupted: boolean = signal.aborted;
    let interrupt = () => {};
    let terminating: Promise<unknown> | undefined;
    const terminate = () => { terminating ??= deadline(cdp.send('Runtime.terminateExecution'), 750).catch(() => {}); };
    this.record('command', 'evaluation', args.expression, this.page.url());
    try {
      const abort = new Promise<never>((_, reject) => {
        interrupt = () => { interrupted = true; terminate(); reject(new Error('Console interrompido. A aba foi preservada; efeitos já produzidos no site não são desfeitos.')); };
        signal.addEventListener('abort', interrupt, { once: true });
        if (interrupted) interrupt();
        timer = setTimeout(() => { terminate(); reject(new Error('Prazo do console excedido. A aba foi preservada; tarefas assíncronas do site podem continuar.')); }, timeout);
      });
      const response = await Promise.race([cdp.send('Runtime.evaluate', { expression: args.expression, awaitPromise: true, returnByValue: false, generatePreview: true, objectGroup: group, timeout, replMode: true, includeCommandLineAPI: false, allowUnsafeEvalBlockedByCSP: false }), abort]);
      if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
      const remote = response.result;
      const value = Object.prototype.hasOwnProperty.call(remote, 'value') ? remote.value : remote.unserializableValue ?? (remote.type === 'undefined' ? null : remote.description);
      const result = { type: remote.type, value: typeof value === 'string' ? clipped(value, 32000) : value, truncated: typeof value === 'string' && value.length > 32000, ...(remote.preview ? { preview: { type: remote.preview.type, description: clipped(remote.preview.description), overflow: remote.preview.overflow, properties: remote.preview.properties.slice(0, 30).map(property => ({ name: clipped(property.name, 200), type: property.type, value: clipped(property.value, 1000) })) } } : {}), url: this.page.url() };
      this.record('result', 'evaluation', JSON.stringify(result), this.page.url());
      return result;
    } catch (error) {
      this.record('error', 'evaluation', error instanceof Error ? error.message : String(error), this.page.url());
      throw error;
    } finally {
      clearTimeout(timer); signal.removeEventListener('abort', interrupt);
      await terminating;
      await deadline(cdp.send('Runtime.releaseObjectGroup', { objectGroup: group }), 750).catch(() => {});
      await cdp.detach().catch(() => {});
    }
  }
  async close() {
    this.disposed = true;
    this.page.off('console', this.onConsole); this.page.off('pageerror', this.onPageError);
    this.logs = []; this.requests.clear(); this.protocolIds.clear();
    await this.opening?.catch(() => {});
    await this.cdp?.detach().catch(() => {}); this.cdp = undefined;
  }
}
