import api from "./api";
import type { Book, Category, ChatMessage, Page } from "@/types";

export interface BookQuery {
  search?: string;
  category?: string;
  language?: string;
  sort?: string;
  page?: number;
  [key: string]: string | number | boolean | undefined;
}

export const getBooks = async (params?: BookQuery) => (await api.get<Page<Book>>("products/", { params })).data;

export const getBook = async (id: number | string) => (await api.get<Book>(`products/${id}/`)).data;

export const getCategories = async () => (await api.get<Category[]>("products/categories/")).data;

export const getLanguages = async () => (await api.get<string[]>("products/languages/")).data;

export const getBooksByCategory = async (category: string) =>
  (await api.get<Book[]>(`products/category/${category}/`)).data;

// AI book assistant (part of the catalogue module)
export const askAssistant = async (message: string, history: ChatMessage[]) =>
  (await api.post<{ answer: string }>("ai/chat/", { message, history })).data;
