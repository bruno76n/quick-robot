// Corrections (docs/12 §8 › Correcciones, ronda 7): split a supply, correct what an order spent, change a recipe, history and undo.
import { applyRecipeChangeInput, correctConsumptionInput, recalcInput, recalcQuery, splitSupplyInput } from '@app/contract';
import { body, idParam, ok, query } from '../http';
import { correctOrderConsumption } from '../usecases/corrections/consumption';
import { correctionDetail, correctionList, undoCorrection } from '../usecases/corrections/history';
import { previewRecalcConsumption, recalcConsumption } from '../usecases/corrections/recalc';
import { applyRecipeChange } from '../usecases/corrections/recipe';
import { splitPreview, splitSupply } from '../usecases/corrections/split';
import type { Router } from './router';

export function correctionRoutes(r: Router) {
  // Registered before `/supplies/:id`, which would take `recalc-consumption` for an id.
  r.get('/supplies/recalc-consumption', 'correction.read', async (c) => ok(c, await previewRecalcConsumption(c.get('deps'), c.get('deps').db, c.get('ctx'), query(c, recalcQuery))));
  r.post('/supplies/recalc-consumption', 'correction.create', async (c) => ok(c, await recalcConsumption(c.get('deps'), c.get('ctx'), await body(c, recalcInput))));
  r.post('/supplies/:id/split', 'correction.create', async (c) => ok(c, await splitSupply(c.get('deps'), c.get('ctx'), idParam(c, 'id', 'supply'), await body(c, splitSupplyInput))));
  r.get('/supplies/:id/split-preview', 'correction.read', async (c) => ok(c, await splitPreview(c.get('deps'), c.get('ctx'), idParam(c, 'id', 'supply'))));
  r.post('/orders/:id/consumption', 'correction.create', async (c) => ok(c, await correctOrderConsumption(c.get('deps'), c.get('ctx'), idParam(c, 'id', 'order'), await body(c, correctConsumptionInput))));
  r.post('/products/:id/recipe-change', 'correction.create', async (c) => ok(c, await applyRecipeChange(c.get('deps'), c.get('ctx'), idParam(c, 'id', 'product'), await body(c, applyRecipeChangeInput))));
  r.post('/corrections/:id/undo', 'correction.undo', async (c) => ok(c, await undoCorrection(c.get('deps'), c.get('ctx'), idParam(c, 'id', 'correction'))));
  r.get('/corrections', 'correction.read', async (c) => ok(c, { items: await correctionList(c.get('deps'), c.get('deps').db, c.get('ctx')) }));
  r.get('/corrections/:id', 'correction.read', async (c) => ok(c, await correctionDetail(c.get('deps'), c.get('deps').db, c.get('ctx'), idParam(c, 'id', 'correction'))));
}
