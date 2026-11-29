
export interface MultiLanguageText {
    en: string;
    hi: string;
    mr: string;
    ta: string;
    te: string;
    bn: string;
    ml: string;
}

export type Language = keyof MultiLanguageText;

export interface FishResult {
    commonName?: string;
    scientificName?: string;
    features?: string[];
    habitat?: string;
    edibility?: string;
    category?: string;
    confidence?: number;
    freshness?: {
        score: number;
        grade: 'Excellent' | 'Good' | 'Fair' | 'Poor';
        indicators: string[];
        assessment: string;
    };
    quality?: {
        score: number;
        grade: 'Premium' | 'Good' | 'Average' | 'Below Average';
        factors: string[];
        assessment: string;
    };
    nutrition?: {
        vitamins: string[];
        protein: string;
        benefits: string;
    };
    error?: string;
}

export interface HistoryItem {
    id: string;
    timestamp: string;
    image: string;
    result: FishResult;
}

export interface User {
    id: string;
    name: string;
    email: string;
    picture: string;
    provider: string;
    phone?: string;
    location?: string;
    bio?: string;
    joinedAt?: string;
    role?: 'user' | 'admin';
    totalScans?: number;
    password?: string;
}

export interface UserLocation {
    lat: number;
    lng: number;
}


export interface ChatMessage {
    role: 'user' | 'assistant';
    content: string;
}

export interface FishData {
    id: number;
    name: MultiLanguageText;
    scientificName: string;
    description: MultiLanguageText;
    habitat: MultiLanguageText;
    color: string;
    category: 'Freshwater' | 'Saltwater' | 'Brackish';
    vitamins: MultiLanguageText;
    idealConditions: MultiLanguageText;
    isPoisonous: boolean;
    image: string;
}

export interface Department {
    name: string;
    telephone: string;
    fax: string;
    email: string;
}

export interface WeatherData {
    windSpeed: number;
    waveHeight: number;
    temperature: number;
    status: 'Safe' | 'Warning' | 'Danger' | 'Emergency';
    analysis: string;
    lastUpdated: string;
}
