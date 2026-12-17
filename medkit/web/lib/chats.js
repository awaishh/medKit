// Chat history kept in the browser (per user), like the sidebar list in ChatGPT.
const key = (userId) => `medkit_chats_${userId}`;
export const CHATS_EVENT = "medkit-chats";

export function loadChats(userId) {
  if (typeof window === "undefined") return [];
  try { return JSON.parse(localStorage.getItem(key(userId))) || []; } catch { return []; }
}

export function getChat(userId, id) {
  return loadChats(userId).find((c) => c.id === id) || null;
}

export function saveChat(userId, chat) {
  const list = loadChats(userId).filter((c) => c.id !== chat.id);
  list.unshift({ ...chat, updatedAt: Date.now() });
  localStorage.setItem(key(userId), JSON.stringify(list.slice(0, 30)));
  window.dispatchEvent(new Event(CHATS_EVENT));
}

export function deleteChat(userId, id) {
  localStorage.setItem(key(userId), JSON.stringify(loadChats(userId).filter((c) => c.id !== id)));
  window.dispatchEvent(new Event(CHATS_EVENT));
}

export const newChatId = () => `c_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
