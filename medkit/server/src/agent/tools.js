import { findMedicine, listCurrentMedicines, brief } from "../services/rag.js";
import { createOrder, getOrder, latestOrder, resolveItems } from "../services/orders.js";
import { queryByUser } from "../db/repo.js";
import { table } from "../config.js";

export const tools = [
  {
    name: "find_medicine",
    description: "Search the user's stored prescriptions for a medicine by name, illness or description, e.g. 'thyroid', 'sugar tablet', 'Thyronorm'.",
    schema: { type: "object", properties: { query: { type: "string", description: "what the user said about the medicine" } }, required: ["query"] },
  },
  {
    name: "list_current_medicines",
    description: "List all medicines in the user's latest prescription.",
    schema: { type: "object", properties: {} },
  },
  {
    name: "place_order",
    description: "Order medicines from nearby shops. Only call after the user clearly said yes to the order.",
    schema: {
      type: "object",
      properties: {
        items: {
          type: "array",
          items: {
            type: "object",
            properties: {
              medicineId: { type: "string", description: "medicineId from find_medicine" },
              quantity: { type: "integer", description: "number of strips" },
            },
            required: ["medicineId", "quantity"],
          },
        },
        userConfirmed: { type: "boolean", description: "true only if the user said yes" },
      },
      required: ["items", "userConfirmed"],
    },
  },
  {
    name: "get_order_status",
    description: "Get the status of the user's order (latest order if no orderId).",
    schema: { type: "object", properties: { orderId: { type: "string" } } },
  },
];

const YES = /\b(yes|yeah|yep|yup|ok|okay|sure|confirm|go ahead|please do|order it|do it|haan|han|ha|ji|theek|thik|kar do|karo|bhej do)\b|हाँ|हां|जी|ठीक|कर दो/i;

/**
 * Builds the tool executor for one chat turn.
 * `turn` collects what happened (cards / orderId) for the UI.
 */
export function makeExecutor(userId, lastUserText, turn) {
  return async (name, input = {}) => {
    switch (name) {
      case "find_medicine": {
        const matches = await findMedicine(userId, String(input.query || lastUserText));
        turn.cards = matches;
        return matches.length ? { matches } : { matches: [], note: "Nothing found in the stored prescriptions." };
      }
      case "list_current_medicines": {
        const medicines = await listCurrentMedicines(userId);
        turn.cards = medicines;
        return { medicines };
      }
      case "place_order": {
        // Server-side safety net: the user must have actually said yes in this message.
        if (!YES.test(lastUserText)) {
          return { error: "The user has not said yes yet. Repeat the order and ask 'Shall I order it?' first." };
        }
        let items;
        try {
          items = await resolveItems(userId, input.items);
        } catch (e) {
          return { error: e.message };
        }
        const meds = await queryByUser(table("medicines"), userId);
        const res = await createOrder(userId, items);
        turn.orderId = res.orderId;
        turn.cards = items.map((i) => brief(meds.find((m) => m.medicineId === i.medicineId)));
        return { ...res, items };
      }
      case "get_order_status": {
        const o = input.orderId ? await getOrder(input.orderId) : await latestOrder(userId);
        if (!o) return { error: "No order found." };
        return {
          orderId: o.orderId, status: o.status, items: o.items,
          confirmedShop: o.confirmedShopName,
          delivery: o.delivery ? { status: o.delivery.status, rider: o.delivery.riderName, etaMins: o.delivery.etaMins } : null,
          attempts: (o.attempts || []).map((a) => `${a.shopName}: ${a.outcome}`),
        };
      }
      default:
        return { error: `Unknown tool ${name}` };
    }
  };
}
