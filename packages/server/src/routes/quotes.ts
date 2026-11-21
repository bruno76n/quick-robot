// Quotes (docs/12 §7 › Cotizaciones, ronda 7 §2.7).
import { acceptQuoteInput, quoteInput, quoteQuery, quoteStatusInput } from '@app/contract';
import { body, idParam, noContent, ok, query } from '../http';
import { acceptQuote, createQuote, deleteQuote, quoteDetail, quoteList, restoreQuote, setQuoteStatus, updateQuote } from '../usecases/quotes';
import type { Router } from './router';

export function quoteRoutes(r: Router) {
  r.get('/quotes', 'quote.read', async (c) => ok(c, await quoteList(c.get('deps'), c.get('deps').db, c.get('ctx'), query(c, quoteQuery))));
  r.get('/quotes/:id', 'quote.read', async (c) => ok(c, await quoteDetail(c.get('deps'), c.get('deps').db, c.get('ctx'), idParam(c, 'id', 'quote'))));
  r.post('/quotes', 'quote.create', async (c) => ok(c, await createQuote(c.get('deps'), c.get('ctx'), await body(c, quoteInput)), 201));
  r.patch('/quotes/:id', 'quote.update', async (c) => ok(c, await updateQuote(c.get('deps'), c.get('ctx'), idParam(c, 'id', 'quote'), await body(c, quoteInput))));
  r.post('/quotes/:id/status', 'quote.update', async (c) => ok(c, await setQuoteStatus(c.get('deps'), c.get('ctx'), idParam(c, 'id', 'quote'), await body(c, quoteStatusInput))));
  r.post('/quotes/:id/accept', 'quote.accept', async (c) => { const x = await acceptQuote(c.get('deps'), c.get('ctx'), idParam(c, 'id', 'quote'), await body(c, acceptQuoteInput)); return ok(c, { quote: x.quote, order: x.order }, 200, x.warnings); });
  r.delete('/quotes/:id', 'quote.delete', async (c) => { await deleteQuote(c.get('deps'), c.get('ctx'), idParam(c, 'id', 'quote')); return noContent(c); });
  r.post('/quotes/:id/restore', 'quote.delete', async (c) => ok(c, await restoreQuote(c.get('deps'), c.get('ctx'), idParam(c, 'id', 'quote'))));
}
