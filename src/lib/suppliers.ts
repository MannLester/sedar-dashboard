import { stockItems } from "./inventory-review";

/** Suppliers stay separate from stock items; a link says who sells what, and on which terms. */
export type Supplier = { id: string; name: string; contact: string; phone: string; email: string; address: string; notes: string; sample?: boolean };
export type SupplierLink = { supplierId: string; itemId: string; price?: number; leadDays?: number; preferred: boolean; updatedAt: string };
export type SupplierBook = { suppliers: Supplier[]; links: SupplierLink[] };
export type SupplierTerms = { price?: number; leadDays?: number; preferred: boolean };

export const supplierDay = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
export const peso = (value: number) => new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(value);
export const deliveryText = (days?: number) => days === undefined ? "Not set" : days === 0 ? "Same day" : `${days} ${days === 1 ? "day" : "days"}`;

const sampleSupplier = (id: string, name: string, contact: string, phone: string, email: string, address: string, notes: string): Supplier => ({ id, name, contact, phone, email, address, notes, sample: true });
const sampleLinks = (supplierId: string, category: string, count: number, base: number, leadDays: number, preferred: boolean): SupplierLink[] =>
  stockItems.filter((item) => item.category === category).slice(0, count).map((item, index) => ({
    supplierId, itemId: item.id, price: base + index * 15, leadDays, preferred, updatedAt: "2026-12-07",
  }));

// Demonstration data only: invented suppliers, contact details and prices.
export const initialSuppliers: SupplierBook = {
  suppliers: [
    sampleSupplier("sample-a", "Taal Bay Marine Filters", "Liza Marquez", "(043) 555 0112", "sales@taalbayfilters.example", "Batangas City", "Filters and engine spares"),
    sampleSupplier("sample-b", "Calumpang Engine Parts Trading", "Roel Dimaculangan", "(043) 555 0137", "orders@calumpangparts.example", "Batangas City", "Lower prices, longer delivery"),
    sampleSupplier("sample-c", "Amihan Safety Gear Supply", "Joan Villena", "(02) 555 0148", "hello@amihansafety.example", "Pasig City", "Coveralls, shoes and protective gear"),
    sampleSupplier("sample-d", "Habagat Office & Hardware Depot", "Noel Katigbak", "(043) 555 0165", "sales@habagatdepot.example", "Lipa City", "Office and maintenance supplies"),
  ],
  links: [
    ...sampleLinks("sample-a", "Filters", 12, 850, 3, true),
    ...sampleLinks("sample-b", "Filters", 6, 790, 10, false),
    ...sampleLinks("sample-c", "PPE", 14, 480, 5, true),
    ...sampleLinks("sample-d", "PPE", 3, 510, 2, false),
    ...sampleLinks("sample-d", "Office Supplies", 20, 45, 2, true),
    ...sampleLinks("sample-d", "Tugboat Maintenance Supplies", 8, 120, 2, true),
  ],
};

/** Starting suppliers saved under their first placeholder names get proper ones. Any that were renamed or edited stay as they are. */
export function refreshStartingSuppliers(book: SupplierBook): SupplierBook {
  const stale = (supplier: Supplier) => supplier.sample && supplier.name.startsWith("Sample ") && initialSuppliers.suppliers.some((fresh) => fresh.id === supplier.id);
  return book.suppliers.some(stale) ? { ...book, suppliers: book.suppliers.map((supplier) => stale(supplier) ? initialSuppliers.suppliers.find((fresh) => fresh.id === supplier.id)! : supplier) } : book;
}

export function saveSupplier(book: SupplierBook, supplier: Supplier): SupplierBook {
  const clean = Object.fromEntries(Object.entries(supplier).map(([key, value]) => [key, typeof value === "string" ? value.trim() : value])) as Supplier;
  if (!clean.name) throw Error("Enter the supplier name.");
  if (book.suppliers.some((s) => s.id !== clean.id && s.name.toLowerCase() === clean.name.toLowerCase())) throw Error("A supplier with this name is already on the list.");
  const exists = book.suppliers.some((s) => s.id === clean.id);
  return { ...book, suppliers: exists ? book.suppliers.map((s) => s.id === clean.id ? clean : s) : [...book.suppliers, clean] };
}

export function removeSupplier(book: SupplierBook, id: string): SupplierBook {
  return { suppliers: book.suppliers.filter((s) => s.id !== id), links: book.links.filter((l) => l.supplierId !== id) };
}

/** Adds or updates one supplier for one item. An item has at most one preferred supplier. */
export function saveLink(book: SupplierBook, supplierId: string, itemId: string, terms: SupplierTerms): SupplierBook {
  if (!book.suppliers.some((s) => s.id === supplierId) || !stockItems.some((i) => i.id === itemId)) throw Error("Choose a supplier and an item from the list.");
  if (terms.price !== undefined && (!Number.isFinite(terms.price) || terms.price < 0)) throw Error("Enter a valid price, or leave it blank.");
  if (terms.leadDays !== undefined && (!Number.isInteger(terms.leadDays) || terms.leadDays < 0)) throw Error("Enter delivery time in whole days, or leave it blank.");
  const same = (l: SupplierLink) => l.supplierId === supplierId && l.itemId === itemId, before = book.links.find(same);
  // "Updated" is the day of the price, so changing only the delivery time leaves it alone.
  const link: SupplierLink = { supplierId, itemId, price: terms.price, leadDays: terms.leadDays, preferred: terms.preferred, updatedAt: before && before.price === terms.price ? before.updatedAt : supplierDay() };
  const others = terms.preferred ? book.links.map((l) => l.itemId === itemId && l.preferred && !same(l) ? { ...l, preferred: false } : l) : book.links;
  return { ...book, links: others.some(same) ? others.map((l) => same(l) ? link : l) : [...others, link] };
}

/** Links many items at once and leaves existing prices alone. */
export function linkItems(book: SupplierBook, supplierId: string, itemIds: string[]): SupplierBook {
  const linked = new Set(book.links.filter((l) => l.supplierId === supplierId).map((l) => l.itemId));
  return [...new Set(itemIds)].filter((id) => !linked.has(id)).reduce((next, id) => saveLink(next, supplierId, id, { preferred: false }), book);
}

/** Changes only the preference, so the price keeps its own "updated" date. */
export function setPreferred(book: SupplierBook, supplierId: string, itemId: string, preferred: boolean): SupplierBook {
  return { ...book, links: book.links.map((l) => l.itemId !== itemId ? l : { ...l, preferred: l.supplierId === supplierId ? preferred : preferred ? false : l.preferred }) };
}

export function removeLink(book: SupplierBook, supplierId: string, itemId: string): SupplierBook {
  return { ...book, links: book.links.filter((l) => !(l.supplierId === supplierId && l.itemId === itemId)) };
}

/** Preferred first, then cheapest; suppliers without a price come last. */
export function suppliersForItem(book: SupplierBook, itemId: string) {
  return book.links.filter((l) => l.itemId === itemId)
    .flatMap((link) => { const supplier = book.suppliers.find((s) => s.id === link.supplierId); return supplier ? [{ link, supplier }] : []; })
    .sort((a, b) => Number(b.link.preferred) - Number(a.link.preferred) || (a.link.price ?? Infinity) - (b.link.price ?? Infinity) || a.supplier.name.localeCompare(b.supplier.name));
}

export function itemsForSupplier(book: SupplierBook, supplierId: string) {
  return book.links.filter((l) => l.supplierId === supplierId)
    .flatMap((link) => { const item = stockItems.find((i) => i.id === link.itemId); return item ? [{ link, item }] : []; });
}

/** The lowest price is only worth pointing out when there is something to compare. */
export function lowestPrice(book: SupplierBook, itemId: string): number | undefined {
  const prices = book.links.filter((l) => l.itemId === itemId && l.price !== undefined).map((l) => l.price!);
  return prices.length > 1 && new Set(prices).size > 1 ? Math.min(...prices) : undefined;
}

export type SupplierOperation =
  | { type: "supplier"; supplier: Supplier }
  | { type: "remove-supplier"; supplierId: string }
  | { type: "link"; supplierId: string; itemId: string; terms: SupplierTerms; newSupplier?: Supplier }
  | { type: "items"; supplierId: string; itemIds: string[] }
  | { type: "preferred"; supplierId: string; itemId: string; preferred: boolean }
  | { type: "remove-link"; supplierId: string; itemId: string };

/** Keeps only known fields at sensible lengths. "Sample" can never be added to a supplier from a screen. */
function checkedSupplier(book: SupplierBook, input: Supplier): Supplier {
  const field = (key: keyof Supplier, max: number) => {
    const value = input?.[key] ?? "";
    if (typeof value !== "string" || value.length > max) throw Error("Some supplier details are too long. Shorten them and try again.");
    return value;
  };
  const id = field("id", 64);
  if (!/^[\w-]+$/.test(id)) throw Error("This supplier could not be saved.");
  return { id, name: field("name", 120), contact: field("contact", 120), phone: field("phone", 40), email: field("email", 160), address: field("address", 250), notes: field("notes", 250), ...(book.suppliers.find((s) => s.id === id)?.sample && { sample: true }) };
}

export function applySupplierOperation(book: SupplierBook, operation: SupplierOperation): SupplierBook {
  if (operation.type === "supplier") return saveSupplier(book, checkedSupplier(book, operation.supplier));
  if (operation.type === "link") {
    const { price, leadDays, preferred } = operation.terms;
    const start = operation.newSupplier ? saveSupplier(book, checkedSupplier(book, operation.newSupplier)) : book;
    return saveLink(start, operation.newSupplier?.id || operation.supplierId, operation.itemId, { price, leadDays, preferred: preferred === true });
  }
  if (!book.suppliers.some((s) => s.id === operation.supplierId)) throw Error("This supplier is no longer on the list.");
  if (operation.type === "remove-supplier") return removeSupplier(book, operation.supplierId);
  if (operation.type === "items") return linkItems(book, operation.supplierId, operation.itemIds);
  if (operation.type === "preferred") return setPreferred(book, operation.supplierId, operation.itemId, operation.preferred === true);
  if (operation.type === "remove-link") return removeLink(book, operation.supplierId, operation.itemId);
  throw Error("Unknown supplier change.");
}

/** The list for someone who may see suppliers but not what they charge. */
export const withoutPrices = (book: SupplierBook): SupplierBook => ({ ...book, links: book.links.map((link) => ({ ...link, price: undefined })) });
/** Limits a change to what this account may edit: the suppliers, their prices, or both. A price that was hidden stays as it is. */
export function withinPriceAccess(book: SupplierBook, operation: SupplierOperation, edit: boolean, prices: boolean): SupplierOperation {
  if (edit && prices) return operation;
  const before = operation.type === "link" ? book.links.find((link) => link.supplierId === operation.supplierId && link.itemId === operation.itemId) : undefined;
  if (edit) return operation.type === "link" ? { ...operation, terms: { ...operation.terms, price: before?.price } } : operation;
  if (operation.type !== "link" || !before || operation.newSupplier) throw Error("You can only change prices.");
  return { ...operation, terms: { price: operation.terms.price, leadDays: before.leadDays, preferred: before.preferred } };
}
