// Click budget of each flow (mejoras/ronda-2.md §11–12, D42), measured at 1440 with the development seed by the
// specs of this folder (`countedPage`). `today` = clicks and taps (a native select costs 2: open and choose);
// `fieldsClicked` = text fields that had to be clicked to focus them before typing. Phase D lowers these numbers
// with each improvement; a regression breaks its spec. The report with the minimum of each flow is
// docs/mejoras/informe-ronda2-c.md.
import type { ClickCount } from './counted';

export const BUDGET = {
  // Productos
  newPieceFull: { today: 8, fieldsClicked: 2 },
  addFilamentToPiece: { today: 4, fieldsClicked: 0 },
  addSupplyToPiece: { today: 4, fieldsClicked: 0 },
  // Ronda 10: «+ Variante» asks «¿Qué cambia?»; the calculator copy («Más cosas») takes one tap more (was 2). A variant in another
  // filament: 3 taps and nothing typed (before, in the calculator: Variante, the filament's picker, the option, Guardar = 4, plus its name).
  newVariant: { today: 3, fieldsClicked: 0 },
  newVariantFilament: { today: 3, fieldsClicked: 0 },
  quote: { today: 3, fieldsClicked: 0 },
  newCollection: { today: 6, fieldsClicked: 0 },
  // Ventas
  sellFromStock: { today: 2, fieldsClicked: 0 },
  sellFromProducts: { today: 2, fieldsClicked: 0 },
  saleSeveralItems: { today: 7, fieldsClicked: 1 },
  salePayment: { today: 2, fieldsClicked: 0 },
  salePaymentFromHome: { today: 2, fieldsClicked: 0 },
  returnSale: { today: 3, fieldsClicked: 0 },
  // Pedidos
  newOrderNewCustomer: { today: 5, fieldsClicked: 1 },
  acceptOrder: { today: 1, fieldsClicked: 0 },
  startProduction: { today: 2, fieldsClicked: 0 },
  // Ronda 12 §4: an order of 50 of a piece with a plate (more than Existencias has) (pick it, the quantity, then its slicer numbers). Typed: «Poner los del laminador»
  // and the hours, minutes and grams; «Usar lo de la última placa»: one tap and nothing typed.
  orderBatchTyped: { today: 2, fieldsClicked: 4 },
  orderBatchFromLast: { today: 2, fieldsClicked: 1 },
  markReady: { today: 1, fieldsClicked: 0 },
  orderPayment: { today: 3, fieldsClicked: 0 },
  deliverAndCharge: { today: 2, fieldsClicked: 0 },
  finishJob: { today: 1, fieldsClicked: 0 },
  // Existencias, Producción, Filamentos, Insumos, Compras
  printRun: { today: 4, fieldsClicked: 1 },
  printRunFromPiece: { today: 3, fieldsClicked: 0 },
  // Ronda 9 · D (Registrar impresión with two questions), measured with the dialog of before and kept: a failed piece from Producción (open, Falló, send),
  // «Otra cosa» (open, the question, send; the name and the grams are two fields to click) and a failure for the order that has the piece (open, Pedido, send).
  printFail: { today: 3, fieldsClicked: 0 },
  printOther: { today: 3, fieldsClicked: 2 },
  printFailOrder: { today: 3, fieldsClicked: 0 },
  adjustStock: { today: 4, fieldsClicked: 1 },
  enableStock: { today: 4, fieldsClicked: 1 },
  addSpoolExisting: { today: 3, fieldsClicked: 0 },
  addSpoolHeader: { today: 6, fieldsClicked: 1 },
  filamentMovement: { today: 5, fieldsClicked: 1 },
  newSupply: { today: 4, fieldsClicked: 2 },
  supplyPurchase: { today: 3, fieldsClicked: 1 },
  supplyPurchaseFromPurchases: { today: 2, fieldsClicked: 1 },
  supplyUse: { today: 3, fieldsClicked: 0 },
  // Insumos › Cuadrar ▾ (ronda 9 · C): the clicks to reach each dialog; the supply or the order is chosen in a select (2) and «Siguiente» (1).
  cuadrarCount: { today: 5, fieldsClicked: 0 },
  cuadrarRecalc: { today: 2, fieldsClicked: 0 },
  cuadrarSplit: { today: 5, fieldsClicked: 0 },
  cuadrarOrder: { today: 5, fieldsClicked: 0 },
  cuadrarHistory: { today: 2, fieldsClicked: 0 },
  // Clientes, Gastos, Impresoras
  newCustomer: { today: 4, fieldsClicked: 1 },
  saleFromCustomer: { today: 4, fieldsClicked: 0 },
  newExpense: { today: 4, fieldsClicked: 1 },
  // Ronda 9 · E: a «Compra de filamento» in Gastos (open, the category in a select, save): the same as any expense; the notice that appears is read.
  newMaterialExpense: { today: 4, fieldsClicked: 1 },
  maintenanceDone: { today: 2, fieldsClicked: 0 },
  newPrinter: { today: 2, fieldsClicked: 1 },
} satisfies Record<string, ClickCount>;
