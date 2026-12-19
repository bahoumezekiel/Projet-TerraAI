// src/types/types.ts

export type ChatMessage = {
  id: string;
  date: number;
  role: 'user' | 'assistant';
  content: string;
  sources?: { title: string; url: string }[];
};

export type MarketPrice = {
  id: string;
  product: string;
  unit: string;
  prices: {
    market: string;
    price: number;
    variation: number;
  }[];
  lastUpdated: string;
  category: 'céréale' | 'légumineuse' | 'oléagineux' | 'maraîcher';
};

export type CropCalendar = {
  id: string;
  crop: string;
  emoji: string;
  color: string;
  sowing: { start: number; end: number };
  growing: { start: number; end: number };
  harvest: { start: number; end: number };
  tips: string[];
};