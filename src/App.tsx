import { useState, useRef, useEffect } from 'react';
import { Camera, Upload, Fish, Loader2, Info, X, RefreshCw, MapPin, Navigation, Store, Phone, Mail, Building2, MessageCircle, Send, Book, ChevronRight, Brain, ExternalLink, Shield, User as UserIcon, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { GoogleGenerativeAI } from "@google/generative-ai";
import FishAnalysisDashboard from './components/FishAnalysisDashboard';
import About from './components/About';
import UserProfile from './components/UserProfile';
import AdminPortal from './components/AdminPortal';
import { supabase, isSupabaseConfigured, syncSupabaseProfile } from './lib/supabase';
import { defaultFishDatabase } from './data/fishWikiData';

import {
  Language,
  FishResult,
  HistoryItem,
  User,
  UserLocation,
  ChatMessage,
  FishData,
  Department,
  WeatherData
} from './types';

const DEFAULT_GEMINI_MODEL = import.meta.env.VITE_GEMINI_MODEL || "gemini-2.5-flash";

export default function App() {
  const [image, setImage] = useState<string | null>(null);
  const [identifying, setIdentifying] = useState(false);
  const [result, setResult] = useState<FishResult | null>(null);
  const [activeTab, setActiveTab] = useState('identify');
  const [_selectedDepartment, _setSelectedDepartment] = useState<Department | null>(null);
  const [userLocation, setUserLocation] = useState<UserLocation | null>(null);
  const [loadingLocation, setLoadingLocation] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [showUserId, setShowUserId] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [_user, setUser] = useState<User | null>(null);
  const [selectedFish, setSelectedFish] = useState<FishData | null>(null);
  const [zoomedFishImage, setZoomedFishImage] = useState<{ src: string; title: string; subtitle: string } | null>(null);
  const [zoomScale, setZoomScale] = useState<number>(1);
  const [language, _setLanguage] = useState<Language>('en');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [scanHistory, setScanHistory] = useState<HistoryItem[]>([]);
  const [weatherData, setWeatherData] = useState<WeatherData | null>(null);
  const [loadingWeather, setLoadingWeather] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [showCamera, setShowCamera] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');

  // Weather simulation cycle (Legacy - kept for fallback or removed if real API preferred)
  // Removed static scenarios to use dynamic data

  const getRiskStatus = (wave: number, wind: number) => {
    if (wave >= 4.0 || wind >= 60) return 'Emergency';
    if (wave >= 2.5 || wind >= 40) return 'Danger';
    if (wave >= 1.5 || wind >= 25) return 'Warning';
    return 'Safe';
  };

  const getStatusClass = (status: string) => {
    switch (status) {
      case 'Emergency': return 'bg-red-500/20 text-red-100 border-red-500/50';
      case 'Danger': return 'bg-orange-500/20 text-orange-400 border-orange-500/30';
      case 'Warning': return 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30';
      default: return 'bg-green-500/20 text-green-400 border-green-500/30';
    }
  };

  const getFreshnessGradeClass = (grade: string) => {
    switch (grade) {
      case 'Excellent': return 'bg-green-500/20 text-green-400 border-green-500/50';
      case 'Good': return 'bg-cyan-500/20 text-cyan-400 border-cyan-500/50';
      case 'Fair': return 'bg-yellow-500/20 text-yellow-400 border-yellow-500/50';
      case 'Poor': return 'bg-red-500/20 text-red-400 border-red-500/50';
      default: return 'bg-slate-500/20 text-slate-400 border-slate-500/50';
    }
  };

  const getQualityGradeClass = (grade: string) => {
    switch (grade) {
      case 'Premium': return 'bg-purple-500/20 text-purple-400 border-purple-500/50';
      case 'Good': return 'bg-blue-500/20 text-blue-400 border-blue-500/50';
      case 'Average': return 'bg-yellow-500/20 text-yellow-400 border-yellow-500/50';
      case 'Below Average': return 'bg-orange-500/20 text-orange-400 border-orange-500/50';
      default: return 'bg-slate-500/20 text-slate-400 border-slate-500/50';
    }
  };

  const analyzeWeatherWithGemini = async (metrics: any) => {
    try {
      const apiKey = import.meta.env.VITE_GOOGLE_API_KEY || '';
      if (!apiKey) return "Normal sea conditions detected. Stay alert.";

      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({ model: DEFAULT_GEMINI_MODEL });

      const prompt = `Act as a marine safety expert. Analyze these current metrics:
Wind Speed: ${metrics.windSpeed} km/h
Wave Height: ${metrics.waveHeight} m
Sea Temperature: ${metrics.temperature}°C

Provide a concise (1-2 sentence) safety recommendation.
If conditions are dangerous, be firm. If safe, mention any fishing advantages.
Return ONLY the text.`;

      const result = await model.generateContent(prompt);
      const response = await result.response;
      return response.text();
    } catch (error) {
      return "Unable to generate AI analysis at this time.";
    }
  };

  const fetchMarineWeather = async (lat: number, lng: number) => {
    setLoadingWeather(true);
    try {
      // Open-Meteo Marine API
      const response = await fetch(`https://marine-api.open-meteo.com/v1/marine?latitude=${lat}&longitude=${lng}&current=wave_height,wind_speed_10m&hourly=sea_surface_temperature`);
      const data = await response.json();

      const currentWave = data.current.wave_height;
      const currentWind = data.current.wind_speed_10m;
      // Get latest sea surface temp if available
      const currentTemp = data.hourly?.sea_surface_temperature?.[0] || 25;

      const risk = getRiskStatus(currentWave, currentWind);

      // Get AI Analysis
      const aiMsg = await analyzeWeatherWithGemini({
        windSpeed: currentWind,
        waveHeight: currentWave,
        temperature: currentTemp
      });

      setWeatherData({
        windSpeed: currentWind,
        waveHeight: currentWave,
        temperature: currentTemp,
        status: risk,
        analysis: aiMsg,
        lastUpdated: new Date().toLocaleTimeString()
      });
    } catch (error) {
      console.error("Weather fetch failed:", error);
    } finally {
      setLoadingWeather(false);
    }
  };

  // Auto-fetch weather when location is available
  useEffect(() => {
    if (userLocation && activeTab === 'weather' && !weatherData) {
      fetchMarineWeather(userLocation.lat, userLocation.lng);
    }
  }, [userLocation, activeTab]);



  // Generate unique user ID
  const generateUserId = () => {
    return 'FISH-' + Date.now().toString(36) + '-' + Math.random().toString(36).substr(2, 9).toUpperCase();
  };

  // Initialize user ID on mount
  useEffect(() => {
    const initializeUser = async () => {
      try {
        const stored = await window.storage.get('user_id');
        if (stored && stored.value) {
          setUserId(stored.value);
        } else {
          const newId = generateUserId();
          await window.storage.set('user_id', newId);
          setUserId(newId);
        }

        const userProfile = await window.storage.get('user_profile');
        if (userProfile && userProfile.value) {
          setUser(JSON.parse(userProfile.value));
        }

        const history = await window.storage.get('scan_history');
        if (history && history.value) {
          setScanHistory(JSON.parse(history.value));
        }

        const loggedIn = localStorage.getItem('aqualens_logged_in');
        const currentUserRaw = localStorage.getItem('aqualens_current_user');
        if (loggedIn === 'true') {
          setIsLoggedIn(true);
          if (currentUserRaw) {
            const parsed = JSON.parse(currentUserRaw);
            setUser({
              id: userId || 'unknown',
              name: parsed.name,
              email: parsed.email,
              role: parsed.role || 'user',
              picture: `https://ui-avatars.com/api/?name=${encodeURIComponent(parsed.name)}&background=random`,
              provider: 'local',
            });
          }
        }
      } catch (error) {
        const newId = generateUserId();
        setUserId(newId);
      }
    };
    initializeUser();

    if (!isSupabaseConfigured || !supabase) return;
    const { data: authListener } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (session?.user) {
        const profile = await syncSupabaseProfile(session.user);
        localStorage.setItem('aqualens_logged_in', 'true');
        localStorage.setItem('aqualens_current_user', JSON.stringify({
          name: profile.name,
          email: profile.email,
          role: profile.role,
        }));
        setUser({
          id: session.user.id,
          name: profile.name,
          email: profile.email,
          role: profile.role,
          picture: `https://ui-avatars.com/api/?name=${encodeURIComponent(profile.name)}&background=random`,
          provider: 'supabase',
        });
        setIsLoggedIn(true);
      }
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, []);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e: ProgressEvent<FileReader>) => {
        if (e.target?.result && typeof e.target.result === 'string') {
          setImage(e.target.result);
          setResult(null);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const clearImage = () => {
    setImage(null);
    setResult(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const openCamera = async () => {
    setCameraError(null);
    setShowCamera(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode, width: { ideal: 1280 }, height: { ideal: 720 } }
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch (err: any) {
      setCameraError('Camera access denied or not available. Please allow camera permissions.');
      console.error('Camera error:', err);
    }
  };

  const closeCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    setShowCamera(false);
    setCameraError(null);
  };

  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    setImage(dataUrl);
    setResult(null);
    closeCamera();
  };

  const switchCamera = async () => {
    const newMode = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(newMode);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: newMode, width: { ideal: 1280 }, height: { ideal: 720 } }
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch (err) {
      setCameraError('Could not switch camera.');
    }
  };

  const identifyFish = async () => {
    if (!image || identifying) return;

    setIdentifying(true);
    setResult(null);

    try {
      const apiKey = import.meta.env.VITE_GOOGLE_API_KEY || '';
      if (!apiKey) {
        setResult({
          error: "API key not configured."
        });
        setIdentifying(false);
        return;
      }

      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({ model: DEFAULT_GEMINI_MODEL });

      const base64Data = image.includes(',') ? image.split(',')[1] : image;

      const prompt = `Analyze this fish image and identify the species. Also assess the freshness and quality of the fish. Provide your response ONLY as valid JSON. Do not use markdown formatting. Use this exact structure:
{
  "commonName": "name",
  "scientificName": "name",
  "features": ["feature1", "feature2", "feature3"],
  "habitat": "description",
  "category": "Freshwater/Saltwater/Brackish",
  "edibility": "description",
  "confidence": 85,
  "freshness": {
    "score": 85,
    "grade": "Excellent",
    "indicators": ["bright eyes", "firm flesh", "fresh smell"],
    "assessment": "The fish appears very fresh based on visual indicators."
  },
  "quality": {
    "score": 80,
    "grade": "Good",
    "factors": ["good size", "proper handling", "no visible damage"],
    "assessment": "The fish shows good quality characteristics."
  },
  "nutrition": {
    "vitamins": ["Vitamin A", "Omega-3", "Vitamin D"],
    "protein": "18g per 100g",
    "benefits": "Excellent for heart health and brain function."
  }
}
For freshness, analyze: eye clarity and brightness, skin/scales condition, gill color, flesh firmness (if visible), and overall appearance. Grade: Excellent (90-100), Good (70-89), Fair (50-69), Poor (0-49).
For quality, analyze: size appropriateness, handling marks, damage, texture, and overall condition. Grade: Premium (90-100), Good (70-89), Average (50-69), Below Average (0-49).
Category must be one of: Freshwater, Saltwater, or Brackish.
Be specific about identifying features like coloration, body shape, fin structure, and markings. If unsure, still provide your best identification with appropriate confidence level.`;

      const imagePart = {
        inlineData: {
          data: base64Data,
          mimeType: image.startsWith('data:image/png') ? "image/png" : "image/jpeg",
        },
      };

      const result = await model.generateContent([prompt, imagePart]);
      const response = await result.response;
      let text = response.text();
      console.log("Raw identification response:", text);

      if (text) {
        // Clean markdown if present
        text = text.replace(/```json\s*/g, '').replace(/```\s*/g, '');

        try {
          const jsonMatch = text.match(/\{[\s\S]*\}/);
          const jsonString = jsonMatch ? jsonMatch[0] : text;
          const fishData = JSON.parse(jsonString);

          if (fishData.commonName || fishData.scientificName) {
            setResult(fishData);

            // Save to history (non-blocking)
            try {
              const newHistoryItem: HistoryItem = {
                id: Date.now().toString(),
                timestamp: new Date().toISOString(),
                image: image,
                result: fishData
              };
              const updatedHistory = [newHistoryItem, ...scanHistory].slice(0, 10);
              setScanHistory(updatedHistory);
              await window.storage.set('scan_history', JSON.stringify(updatedHistory));
            } catch (storageError) {
              console.error("Failed to save history:", storageError);
              // Continue without saving history
            }
          } else {
            throw new Error('Invalid response format');
          }
        } catch (parseError) {
          console.error("JSON Parse Error", parseError);
          setResult({ error: "Could not parse identification results." });
        }
      } else {
        setResult({ error: "No response received from the API." });
      }
    } catch (error: any) {
      console.error('Identification error:', error);
      const errorMessage = error?.message || 'Unknown error';
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setResult({
          error: "Offline mode: Network connection unavailable. Please reconnect to cellular data or Wi-Fi to run cloud AI identification."
        });
      } else {
        setResult({ error: `Failed to identify fish: ${errorMessage}.` });
      }
    } finally {
      setIdentifying(false);
    }
  };

  const getUserLocation = () => {
    setLoadingLocation(true);
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setUserLocation({
            lat: position.coords.latitude,
            lng: position.coords.longitude
          });
          setLoadingLocation(false);
        },
        (error) => {
          console.warn("Location access notice:", error.message);
          setLoadingLocation(false);
          // Gracefully fallback to coastal coordinates without blocking alert popup
          setUserLocation({
            lat: 13.0827,
            lng: 80.2707
          });
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 60000
        }
      );
    } else {
      setLoadingLocation(false);
      setUserLocation({
        lat: 13.0827,
        lng: 80.2707
      });
    }
  };


  const defaultDepartments: Department[] = [
    { name: "Public Relations", telephone: "+91-11-23115153", fax: "+91-11-23387926", email: "pro@indiancoastguard.nic.in" },
    { name: "Recruitment", telephone: "+91-120-2201335", fax: "+91-120-2414395", email: "dte-rect@indiancoastguard.nic.in" },
    { name: "Operations", telephone: "+91-11-23115090", fax: "+91-11-23383196", email: "dte-ops@indiancoastguard.nic.in" },
    { name: "Information & Technology", telephone: "+91-11-23115242", fax: "-", email: "dte-it@indiancoastguard.nic.in" }
  ];

  const [coastGuardDepartments, setCoastGuardDepartments] = useState<Department[]>(() => {
    try {
      const saved = localStorage.getItem('aqualens_departments');
      return saved ? JSON.parse(saved) : defaultDepartments;
    } catch {
      return defaultDepartments;
    }
  });

  const updateDepartments = (depts: Department[]) => {
    setCoastGuardDepartments(depts);
    localStorage.setItem('aqualens_departments', JSON.stringify(depts));
  };

  const languages: Record<Language, { name: string; flag: string }> = {
    en: { name: 'English', flag: '🇬🇧' },
    hi: { name: 'हिंदी', flag: '🇮🇳' },
    mr: { name: 'मराठी', flag: '🇮🇳' },
    ta: { name: 'தமிழ்', flag: '🇮🇳' },
    te: { name: 'తెలుగు', flag: '🇮🇳' },
    bn: { name: 'বাংলা', flag: '🇮🇳' },
    ml: { name: 'മലയാളം', flag: '🇮🇳' },
  };

  const [fishDatabase, setFishDatabase] = useState<FishData[]>(() => {
    try {
      const saved = localStorage.getItem('aqualens_fish_db');
      if (!saved) return defaultFishDatabase;
      const parsed: FishData[] = JSON.parse(saved);
      const existingIds = new Set(parsed.map(f => f.id));
      return [...parsed, ...defaultFishDatabase.filter(f => !existingIds.has(f.id))];
    } catch {
      return defaultFishDatabase;
    }
  });

  const updateFishDatabase = (list: FishData[]) => {
    setFishDatabase(list);
    localStorage.setItem('aqualens_fish_db', JSON.stringify(list));
  };

  const filteredFish = fishDatabase.filter(fish => {
    const matchesSearch = fish.name[language].toLowerCase().includes(searchQuery.toLowerCase()) ||
      fish.scientificName.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = selectedCategory === 'All' || fish.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  const sendChatMessage = async () => {
    if (!chatInput.trim() || chatLoading) return;

    const userMessage = chatInput.trim();
    setChatInput('');
    setChatMessages(prev => [...prev, { role: 'user', content: userMessage }]);
    setChatLoading(true);

    try {
      const apiKey = import.meta.env.VITE_GOOGLE_API_KEY || '';
      if (!apiKey) {
        setChatMessages(prev => [...prev, { role: 'assistant', content: "API key not configured." }]);
        setChatLoading(false);
        return;
      }

      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({
        model: DEFAULT_GEMINI_MODEL,
        systemInstruction: `You are a helpful fishing assistant. Respond in ${languages[language].name}.`
      });

      const chat = model.startChat({
        history: chatMessages.map(msg => ({
          role: msg.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: msg.content }],
        })),
      });

      const result = await chat.sendMessage(userMessage);
      const response = await result.response;
      setChatMessages(prev => [...prev, { role: 'assistant', content: response.text() }]);
    } catch (error) {
      setChatMessages(prev => [...prev, { role: 'assistant', content: "Sorry, I encountered an error." }]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChatMessage(); }
  };

  const handleLogin = (userData: { name: string; email: string; role?: 'user' | 'admin' }) => {
    setUser({
      ...userData,
      id: userId || 'unknown',
      role: userData.role || 'user',
      picture: `https://ui-avatars.com/api/?name=${encodeURIComponent(userData.name)}&background=random`,
      provider: 'local'
    });
    setIsLoggedIn(true);
    setActiveTab('identify');
  };

  const logout = async () => {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    }
    localStorage.removeItem('aqualens_logged_in');
    localStorage.removeItem('aqualens_current_user');
    setUser(null);
    setIsLoggedIn(false);
  };

  const deleteScanItem = async (id: string) => {
    const updated = scanHistory.filter(item => item.id !== id);
    setScanHistory(updated);
    try {
      await window.storage.set('scan_history', JSON.stringify(updated));
    } catch (e) {
      console.error(e);
    }
  };

  const clearAllScans = async () => {
    setScanHistory([]);
    try {
      await window.storage.delete('scan_history');
    } catch (e) {
      console.error(e);
    }
  };

  if (!isLoggedIn) {
    return <About onLogin={handleLogin} />;
  }

  return (
    <div className="relative flex flex-col w-full h-screen overflow-hidden font-sans bg-slate-950 text-slate-50 selection:bg-cyan-500/30">
      {/* Background Ambience */}
      <div className="fixed top-0 left-0 z-0 w-full h-full overflow-hidden pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[500px] h-[500px] rounded-full bg-blue-600/10 blur-[100px] animate-pulse-ring"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-[500px] h-[500px] rounded-full bg-cyan-500/10 blur-[100px] animate-pulse-ring" style={{ animationDelay: '1s' }}></div>
      </div>

      {activeTab === 'chat' ? (
        <div className="relative z-10 flex flex-col flex-1 w-full overflow-hidden">
          {/* Chat Tab - Full Height */}
          <div className="relative flex flex-col w-full h-full max-w-4xl pb-4 mx-auto animate-fade-in">
            {/* Chat Header */}
            <div className="sticky top-0 z-10 flex items-center gap-4 p-4 border-b shadow-lg bg-slate-900/60 backdrop-blur-xl border-white/5 shadow-black/20">
              <div className="relative">
                <div className="bg-gradient-to-tr from-cyan-500 to-blue-600 p-2.5 rounded-2xl shadow-lg shadow-cyan-500/20">
                  <Brain className="w-6 h-6 text-white" />
                </div>
                <div className="absolute -bottom-1 -right-1 w-3.5 h-3.5 bg-green-500 border-2 border-slate-900 rounded-full animate-pulse"></div>
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-bold tracking-tight text-white"> AI</h3>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-cyan-400">Online</span>
                  <span className="w-1 h-1 rounded-full bg-slate-600"></span>
                  <p className="text-xs text-slate-400">Expert in marine life</p>
                </div>
              </div>
              <button
                onClick={logout}
                className="p-2.5 rounded-xl bg-white/5 border border-white/5 text-slate-400 hover:text-white hover:bg-red-500/20 hover:border-red-500/20 transition-all flex items-center gap-2 text-xs font-bold"
              >
                <X className="w-4 h-4" />
                Logout
              </button>
            </div>

            {/* Messages Area */}
            <div className="flex-1 p-4 space-y-6 overflow-y-auto scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent">
              {chatMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center opacity-60 min-h-[400px]">
                  <div className="bg-gradient-to-b from-slate-800 to-slate-900/50 p-8 rounded-[2rem] mb-6 border border-white/5 shadow-2xl">
                    <Fish className="w-16 h-16 text-cyan-400 opacity-80" />
                  </div>
                  <p className="mb-2 text-xl font-bold text-slate-200">How can I help you?</p>
                  <p className="max-w-xs mx-auto text-sm leading-relaxed text-slate-400">Ask about fish identification, specific species, or fishing spots nearby.</p>
                </div>
              ) : (
                <div className="flex flex-col justify-end min-h-full pb-0">
                  <div className="flex-1" />
                  {chatMessages.map((msg, i) => (
                    <div key={i} className={`flex w-full animate-message-in items-start ${msg.role === 'user' ? 'justify-end' : 'justify-start gap-3'}`}>
                      {msg.role === 'assistant' && (
                        <div className="flex items-center justify-center w-8 h-8 mt-1 border rounded-full bg-slate-800 border-white/10 shrink-0">
                          <Brain className="w-4 h-4 text-cyan-400" />
                        </div>
                      )}
                      <div
                        className={`
                            max-w-[85%] px-5 py-3.5 text-[15px] leading-relaxed shadow-md backdrop-blur-sm relative group whitespace-pre-wrap
                            ${msg.role === 'user'
                            ? 'bg-gradient-to-br from-cyan-600 to-blue-600 text-white rounded-2xl rounded-tr-sm shadow-cyan-900/20'
                            : 'bg-slate-800/80 border border-cyan-500/20 text-slate-100 rounded-2xl rounded-tl-sm hover:bg-slate-800 transition-colors shadow-lg shadow-black/20'}
                          `}
                      >
                        {msg.role === 'assistant' ? (
                          <div className="markdown-content"><ReactMarkdown>{msg.content}</ReactMarkdown></div>
                        ) : (
                          msg.content
                        )}
                      </div>
                    </div>
                  ))}
                  {chatLoading && (
                    <div className="flex justify-start w-full gap-3 animate-message-in">
                      <div className="flex items-center justify-center w-8 h-8 mt-1 border rounded-full bg-slate-800 border-white/10 shrink-0">
                        <Brain className="w-4 h-4 text-cyan-400" />
                      </div>
                      <div className="bg-white/5 border border-white/10 px-5 py-4 rounded-2xl rounded-tl-sm flex items-center gap-1.5 min-h-[50px] min-w-[80px]">
                        <div className="w-2 h-2 rounded-full bg-cyan-400 typing-dot"></div>
                        <div className="w-2 h-2 rounded-full bg-cyan-400 typing-dot"></div>
                        <div className="w-2 h-2 rounded-full bg-cyan-400 typing-dot"></div>
                      </div>
                    </div>
                  )}
                  <div ref={chatEndRef} className="h-48" />
                </div>
              )}
            </div>

            {/* Input Area */}
            <div className="absolute left-0 z-20 w-full px-4 bottom-28">
              <div className="max-w-3xl mx-auto">
                <div className="flex items-center gap-2 p-2 pl-4 transition-all duration-300 border rounded-full shadow-2xl bg-slate-900/90 backdrop-blur-2xl border-white/10 shadow-black/50 focus-within:border-cyan-500/50 ring-1 ring-white/5">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={e => setChatInput(e.target.value)}
                    onKeyPress={handleKeyPress}
                    placeholder="Ask anything..."
                    className="flex-1 bg-transparent border-none px-2 py-3 text-white placeholder-slate-500 focus:ring-0 focus:outline-none min-h-[44px] text-base"
                  />
                  <button
                    onClick={sendChatMessage}
                    disabled={!chatInput.trim() || chatLoading}
                    className="flex items-center justify-center p-3 text-white transition-all rounded-full shadow-lg bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 disabled:grayscale shadow-cyan-500/20 hover:shadow-cyan-500/40 active:scale-90 w-11 h-11 shrink-0"
                  >
                    <Send className="w-5 h-5 ml-0.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="relative z-10 flex-1 w-full pb-32 overflow-x-hidden overflow-y-auto scrollbar-thin scrollbar-thumb-white/10">
          <div className="max-w-md px-4 pt-8 mx-auto md:max-w-xl lg:max-w-4xl">
            {/* Header for Non-Chat Tabs */}
            <header className="mb-10 text-center animate-float">
              <div className="inline-block p-4 mb-4 shadow-xl rounded-3xl bg-gradient-to-tr from-cyan-500 to-blue-600 shadow-cyan-500/20">
                <Fish className="w-10 h-10 text-white" />
              </div>
              <h1 className="text-5xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-100 via-cyan-100 to-white drop-shadow-sm font-['Outfit'] tracking-tight">
              AquaLens
              </h1>
              <div className="flex items-center justify-center gap-4 mt-2">
                <p className="font-medium text-slate-400">Smart Marine Identification</p>
                <span className="w-1 h-1 rounded-full bg-slate-700"></span>
                <button
                  onClick={logout}
                  className="text-xs font-bold tracking-widest uppercase transition-colors text-slate-500 hover:text-red-400"
                >
                  Logout
                </button>
              </div>


            </header>

            <main key={activeTab}>
              {activeTab === 'identify' && (
                <div className="p-6 glass-card rounded-3xl md:p-8 animate-fade-in">
                  <div className="mb-6 text-center">
                    <h2 className="mb-2 text-2xl font-bold">Scan Fish</h2>
                    <p className="text-sm text-slate-400">Take a photo or upload to identify species, assess freshness & quality</p>
                  </div>

                  <label className="relative flex flex-col items-center justify-center w-full overflow-hidden transition-all border-2 border-dashed cursor-pointer h-72 border-white/20 rounded-2xl hover:border-cyan-400/50 hover:bg-white/5 group bg-slate-900/50">
                    {image ? (
                      <>
                        <img src={image} alt="Uploaded fish" className="relative z-10 object-contain w-full h-full p-2" />
                        {identifying && <div className="z-20 animate-scan"></div>}
                        <button onClick={(e) => { e.preventDefault(); clearImage(); }} className="absolute z-30 p-2 text-white transition-all rounded-full top-4 right-4 bg-black/50 hover:bg-red-500 backdrop-blur-md">
                          <X className="w-5 h-5" />
                        </button>
                      </>
                    ) : (
                      <div className="flex flex-col items-center p-8 transition-transform duration-300 group-hover:scale-105">
                        <div className="p-5 mb-4 rounded-full bg-gradient-to-br from-blue-600/20 to-cyan-400/20 ring-1 ring-white/10">
                          <Upload className="w-10 h-10 text-cyan-400" />
                        </div>
                        <p className="text-lg font-semibold text-slate-200">Tap to Upload Photo</p>
                        <p className="mt-1 text-sm text-slate-500">JPG, PNG, WEBP</p>
                      </div>
                    )}
                    <input ref={fileInputRef} type="file" className="hidden" accept="image/*" onChange={handleImageUpload} />
                  </label>

                  {/* Camera + Upload action buttons (shown when no image) */}
                  {!image && (
                    <div className="flex gap-3 mt-4">
                      <button
                        onClick={openCamera}
                        className="flex-1 flex items-center justify-center gap-2 py-4 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-bold rounded-xl transition-all shadow-lg shadow-cyan-500/20 active:scale-[0.98]"
                      >
                        <Camera className="w-5 h-5" />
                        Open Camera
                      </button>
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        className="flex-1 flex items-center justify-center gap-2 py-4 bg-white/5 border border-white/10 hover:bg-white/10 text-slate-200 font-bold rounded-xl transition-all active:scale-[0.98]"
                      >
                        <Upload className="w-5 h-5" />
                        Upload Photo
                      </button>
                    </div>
                  )} 

                  {image && !result && (
                    <button
                      onClick={identifyFish} disabled={identifying}
                      className="w-full mt-6 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 text-white font-bold text-lg py-4 px-6 rounded-xl transition-all shadow-lg hover:shadow-cyan-500/25 active:scale-[0.98] flex items-center justify-center gap-3"
                    >
                      {identifying ? <><Loader2 className="w-6 h-6 animate-spin" /> Analyzing...</> : <><Camera className="w-6 h-6" /> Scan Fish (Species, Freshness & Quality)</>}
                    </button>
                  )}

                  {result && !result.error && (
                    <div className="mt-8">
                      <FishAnalysisDashboard result={result} image={image} onNewScan={clearImage} />
                    </div>
                  )}
                  {result?.error && (
                    <div className="p-4 mt-6 text-sm text-center text-red-200 border bg-red-500/10 border-red-500/20 rounded-xl">
                      <p className="flex items-center justify-center gap-2 mb-2 font-bold"><Info className="w-4 h-4" /> Identification Failed</p>
                      <p className="opacity-80">{result.error}</p>
                    </div>
                  )}

                  {!identifying && !result && scanHistory.length > 0 && (
                    <div className="mt-12">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="text-sm font-bold tracking-wider uppercase text-slate-500">Recent Scans</h3>
                        <button
                          onClick={async () => {
                            setScanHistory([]);
                            await window.storage.delete('scan_history');
                          }}
                          className="text-[10px] font-bold text-slate-600 hover:text-red-400 uppercase tracking-tighter"
                        >
                          Clear History
                        </button>
                      </div>
                      <div className="flex gap-4 pb-4 overflow-x-auto scrollbar-hide">
                        {scanHistory.map((item) => (
                          <button
                            key={item.id}
                            onClick={() => {
                              setImage(item.image);
                              setResult(item.result);
                            }}
                            className="flex-shrink-0 w-24 text-left transition-transform group hover:scale-105"
                          >
                            <div className="relative w-24 h-24 mb-2 overflow-hidden border bg-slate-900 rounded-2xl border-white/5 group-hover:border-cyan-500/50">
                              <img src={item.image} alt={item.result.commonName} className="object-cover w-full h-full transition-opacity opacity-60 group-hover:opacity-100" />
                              <div className="absolute inset-x-0 bottom-0 p-1 text-[8px] font-bold text-center text-white bg-gradient-to-t from-black/80 to-transparent">
                                {new Date(item.timestamp).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                              </div>
                            </div>
                            <p className="text-[10px] font-bold text-slate-400 truncate w-full group-hover:text-cyan-400">
                              {item.result.commonName || item.result.scientificName}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}


              {activeTab === 'weather' && (
                <div className="p-6 glass-card rounded-3xl md:p-8 animate-fade-in min-h-[500px]">
                  <div className="mb-8 text-center text-slate-800">
                    <div className="inline-block p-4 mb-4 rounded-full shadow-lg bg-gradient-to-br from-cyan-500 to-blue-600 shadow-cyan-500/30">
                      <RefreshCw className={`w-8 h-8 text-white ${loadingWeather ? 'animate-spin' : 'animate-spin-slow'}`} />
                    </div>
                    {weatherData && (
                      <div className={`mx-auto mb-4 w-fit px-4 py-1.5 rounded-full border text-sm font-bold backdrop-blur-md transition-all ${getStatusClass(weatherData.status)}`}>
                        Status: {weatherData.status}
                      </div>
                    )}
                    <h2 className="mb-2 text-3xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-cyan-600 to-blue-700">Marine Dashboard</h2>
                    <p className="text-slate-500">Live monitoring & disaster alerts</p>
                  </div>

                  {!userLocation && !loadingLocation && (
                    <div className="py-12 text-center">
                      <div className="p-6 mb-6 border rounded-2xl bg-slate-100 border-slate-200">
                        <MapPin className="w-12 h-12 mx-auto mb-4 opacity-50 text-slate-400" />
                        <h3 className="mb-2 text-lg font-bold text-slate-800">Location Required</h3>
                        <p className="text-sm text-slate-500">Enable location to get real-time marine weather for your area.</p>
                      </div>
                      <button onClick={getUserLocation} className="w-full bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-4 rounded-xl flex items-center justify-center gap-3 transition-all hover:scale-[1.02] shadow-xl shadow-cyan-900/10">
                        <Navigation className="w-5 h-5" /> Activate GPS Search
                      </button>
                    </div>
                  )}

                  {(loadingLocation || loadingWeather) && (
                    <div className="py-24 text-center">
                      <Loader2 className="w-12 h-12 mx-auto mb-4 text-cyan-500 animate-spin" />
                      <p className="font-medium text-slate-500 animate-pulse">Gathering sea telemetry...</p>
                    </div>
                  )}

                  {userLocation && weatherData && !loadingWeather && (
                    <>
                      <div className="grid grid-cols-2 gap-4 mb-8 md:grid-cols-4">
                        {[
                          { label: 'Wind Speed', value: `${weatherData.windSpeed} km/h`, icon: Navigation, desc: 'At 10m height' },
                          { label: 'Wave Height', value: `${weatherData.waveHeight} m`, icon: Fish, desc: 'Significant' },
                          { label: 'Temperature', value: `${weatherData.temperature.toFixed(1)}°C`, icon: Info, desc: 'Sea surface' },
                          { label: 'Last Sync', value: weatherData.lastUpdated, icon: RefreshCw, desc: 'Local time' },
                        ].map((item, i) => (
                          <div key={i} className="p-4 transition-all border bg-white/40 rounded-2xl border-slate-200/50 hover:bg-white/60 hover:border-cyan-200">
                            <div className="flex items-center gap-2 mb-2">
                              <item.icon className="w-3.5 h-3.5 text-cyan-500" />
                              <p className="text-[10px] uppercase tracking-wider font-bold text-slate-400">{item.label}</p>
                            </div>
                            <p className="text-2xl font-black text-slate-800">{item.value}</p>
                            <p className="text-[9px] text-slate-400 mt-1">{item.desc}</p>
                          </div>
                        ))}
                      </div>

                      <div className="p-6 border bg-slate-50 rounded-2xl border-slate-200">
                        <div className="flex items-center gap-2 mb-4">
                          <Brain className="w-5 h-5 text-cyan-600" />
                          <h3 className="text-xs font-bold tracking-widest uppercase text-slate-500">AI Safety Analysis</h3>
                        </div>
                        <div className="relative">
                          <div className="absolute top-0 bottom-0 w-1 rounded-full -left-3 bg-cyan-500/20"></div>
                          <p className="pl-4 text-lg italic font-medium leading-relaxed text-slate-700">"{weatherData.analysis}"</p>
                        </div>
                      </div>

                      <button
                        onClick={() => fetchMarineWeather(userLocation.lat, userLocation.lng)}
                        className="flex items-center justify-center w-full gap-2 py-3 mt-8 text-xs font-bold tracking-widest uppercase transition-colors text-slate-400 hover:text-cyan-600"
                      >
                        <RefreshCw className="w-3 h-3" /> Force Update Telemetry
                      </button>
                    </>
                  )}
                </div>
              )}

              {activeTab === 'sos' && (
                <div className="p-4 glass-card rounded-[2.5rem] md:p-10 animate-fade-in overflow-hidden relative">
                  <div className="absolute top-0 left-0 w-full h-1 bg-red-600"></div>

                  <div className="mb-10 text-center">
                    <h2 className="mb-1 text-3xl font-black tracking-tighter text-white">EMERGENCY</h2>
                    <p className="mb-8 text-sm font-bold tracking-widest text-red-500 uppercase">Marine Helpline 1554</p>

                    <div className="relative w-48 h-48 mx-auto mb-10 group">
                      <div className="absolute inset-0 transition-opacity bg-red-600 rounded-full blur-3xl opacity-20 group-hover:opacity-40 animate-pulse"></div>
                      <a
                        href="tel:1554"
                        className="relative flex flex-col items-center justify-center w-48 h-48 overflow-hidden text-white no-underline transition-all border-8 rounded-full shadow-2xl bg-gradient-to-b from-red-500 to-red-700 shadow-red-900/50 border-red-400/30 hover:scale-105 active:scale-95 group"
                      >
                        <span className="mb-1 text-5xl font-black tracking-tighter">SOS</span>
                        <span className="text-[10px] font-black bg-red-900/50 px-3 py-1 rounded-full border border-red-100/20">CALL NOW</span>
                        <div className="absolute transition-transform duration-1000 -translate-x-full skew-x-12 -inset-2 bg-gradient-to-r from-transparent via-white/10 to-transparent group-hover:translate-x-full"></div>
                      </a>
                    </div>
                  </div>

                  <div className="p-6 mb-8 border shadow-inner bg-slate-900/80 border-white/10 rounded-3xl">
                    <div className="flex items-center gap-3 mb-4">
                      <div className="p-2 bg-red-500/20 rounded-xl"><MapPin className="w-5 h-5 text-red-400" /></div>
                      <div>
                        <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest leading-none mb-1">Live Tracking</p>
                        <h4 className="text-xs font-bold text-white uppercase">Current GPS Coordinates</h4>
                      </div>
                    </div>
                    <div className="p-4 text-center border bg-black/40 rounded-xl border-white/5">
                      <div className="font-mono text-xl font-black text-cyan-400">
                        {userLocation ? `${userLocation.lat.toFixed(6)}, ${userLocation.lng.toFixed(6)}` : (
                          <button onClick={getUserLocation} className="flex items-center justify-center w-full gap-2 text-sm text-slate-400 hover:text-white">
                            <RefreshCw className="w-4 h-4 animate-spin-slow" /> Click to Locate
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-6">
                    <h3 className="text-center text-sm font-black text-slate-500 uppercase tracking-[0.2em]">Emergency Contacts</h3>
                    <div className="grid gap-4">
                      {coastGuardDepartments.slice(0, 2).map((dept, i) => (
                        <div key={i} className="flex items-center justify-between p-4 transition-colors border bg-white/5 border-white/5 rounded-2xl hover:bg-white/10">
                          <div>
                            <p className="mb-1 text-xs font-bold text-white">{dept.name}</p>
                            <p className="text-[10px] text-slate-400 font-medium">{dept.telephone}</p>
                          </div>
                          <a href={`tel:${dept.telephone}`} className="p-3 transition-all bg-slate-800 rounded-xl hover:bg-red-500/20 hover:text-red-400">
                            <Phone className="w-4 h-4" />
                          </a>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'encyclopedia' && (
                <div className="p-6 glass-card rounded-3xl md:p-8 animate-fade-in min-h-[500px]">
                  {!selectedFish ? (
                    <>
                      <div className="mb-8 text-center">
                        <h2 className="mb-2 text-3xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-blue-500">Species Guide</h2>
                        <p className="text-sm text-slate-500">Explore and learn about local marine life</p>
                      </div>

                      {/* Search and Filter UI */}
                      <div className="flex flex-col gap-4 mb-8">
                        <div className="relative group">
                          <input
                            type="text"
                            placeholder="Search fish name or scientific name..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full px-5 py-3 pl-12 transition-all border outline-none bg-slate-100/50 rounded-2xl border-slate-200 focus:border-cyan-400 focus:ring-4 focus:ring-cyan-400/10"
                          />
                          <Fish className="absolute w-5 h-5 transition-colors -translate-y-1/2 left-4 top-1/2 text-slate-400 group-focus-within:text-cyan-500" />
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {['All', 'Freshwater', 'Saltwater', 'Brackish'].map((cat) => (
                            <button
                              key={cat}
                              onClick={() => setSelectedCategory(cat)}
                              className={`px-4 py-2 rounded-xl text-sm font-bold transition-all ${selectedCategory === cat
                                ? 'bg-cyan-500 text-white shadow-lg shadow-cyan-500/30 scale-105'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                }`}
                            >
                              {cat}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        {filteredFish.length > 0 ? (
                          filteredFish.map(fish => (
                            <button key={fish.id} onClick={() => setSelectedFish(fish)} className="flex items-center gap-4 p-4 overflow-hidden text-left transition-all border bg-white/40 rounded-2xl border-slate-200/50 hover:border-cyan-400/50 hover:bg-white/80 group hover:shadow-xl hover:shadow-cyan-500/5">
                              <div className="relative flex-shrink-0 w-20 h-20">
                                <img src={fish.image} alt={fish.name[language]} className="object-cover w-full h-full transition-transform duration-500 shadow-md rounded-xl group-hover:scale-110" />
                                {fish.isPoisonous && (
                                  <div className="absolute p-1 text-white bg-red-500 rounded-full shadow-lg -top-1 -right-1">
                                    <Shield className="w-3 h-3" />
                                  </div>
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <h3 className="text-lg font-bold truncate text-slate-800 group-hover:text-cyan-600">{fish.name[language]}</h3>
                                <p className="text-xs italic truncate text-slate-500">{fish.scientificName}</p>
                                <div className="flex items-center gap-2 mt-1">
                                  <span className="text-[10px] uppercase font-bold text-cyan-500 px-2 py-0.5 bg-cyan-100 rounded-md">{fish.category}</span>
                                  {fish.isPoisonous && <span className="text-[10px] uppercase font-bold text-red-500 px-2 py-0.5 bg-red-100 rounded-md">Toxic</span>}
                                </div>
                              </div>
                              <ChevronRight className="w-5 h-5 ml-auto text-slate-300 group-hover:text-cyan-400" />
                            </button>
                          ))
                        ) : (
                          <div className="py-12 text-center col-span-full text-slate-400">
                            <Info className="w-12 h-12 mx-auto mb-3 opacity-20" />
                            <p>No species found matching your search.</p>
                          </div>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="animate-fade-in">
                      <button onClick={() => setSelectedFish(null)} className="flex items-center gap-1 mb-4 text-sm font-bold text-cyan-400 hover:text-white">← Back to List</button>
                      <div className="flex flex-col gap-8 lg:flex-row">
                        <div className="flex-shrink-0 w-full lg:w-80">
                          <div
                            onClick={() => {
                              setZoomScale(1);
                              setZoomedFishImage({
                                src: selectedFish.image,
                                title: selectedFish.name[language],
                                subtitle: selectedFish.scientificName,
                              });
                            }}
                            className="relative group cursor-zoom-in overflow-hidden rounded-[2rem] shadow-2xl border-4 border-white/10"
                            title="Click to zoom"
                          >
                            <img
                              src={selectedFish.image}
                              alt={selectedFish.name[language]}
                              className="w-full aspect-square object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                            <div className="absolute inset-0 flex items-center justify-center transition-opacity opacity-0 bg-black/40 group-hover:opacity-100">
                              <div className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-white border rounded-full bg-slate-900/80 border-white/20 backdrop-blur-md">
                                <ZoomIn className="w-4 h-4 text-cyan-400" />
                                Click to Zoom
                              </div>
                            </div>
                            {selectedFish.isPoisonous && (
                              <div className="absolute flex items-center gap-2 px-4 py-2 font-bold text-white border rounded-full shadow-xl top-4 right-4 bg-red-500/90 backdrop-blur-md border-red-400/50">
                                <Shield className="w-4 h-4" />
                                Toxic Species
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="flex-1">
                          <h2 className="mb-1 text-4xl font-black text-white">{selectedFish.name[language]}</h2>
                          <div className="flex items-center gap-3 mb-6">
                            <p className="text-xl italic font-medium text-cyan-400">{selectedFish.scientificName}</p>
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-700"></span>
                            <span className="text-sm font-bold tracking-widest uppercase text-slate-400">{selectedFish.category}</span>
                          </div>

                          <div className="grid grid-cols-1 gap-4 mb-8 md:grid-cols-2">
                            <div className="p-5 border bg-slate-900/60 rounded-2xl border-white/5 backdrop-blur-md">
                              <div className="flex items-center gap-2 mb-3">
                                <Info className="w-4 h-4 text-cyan-400" />
                                <h4 className="text-xs font-bold tracking-widest uppercase text-slate-400">Description</h4>
                              </div>
                              <p className="text-sm font-medium leading-relaxed text-slate-300">{selectedFish.description[language]}</p>
                            </div>
                            <div className="p-5 border bg-slate-900/60 rounded-2xl border-white/5 backdrop-blur-md">
                              <div className="flex items-center gap-2 mb-3">
                                <MapPin className="w-4 h-4 text-emerald-400" />
                                <h4 className="text-xs font-bold tracking-widest uppercase text-slate-400">Habitat</h4>
                              </div>
                              <p className="text-sm font-medium leading-relaxed text-slate-300">{selectedFish.habitat[language]}</p>
                            </div>
                            <div className="p-5 border bg-slate-900/60 rounded-2xl border-white/5 backdrop-blur-md">
                              <div className="flex items-center gap-2 mb-3">
                                <RefreshCw className="w-4 h-4 text-yellow-400" />
                                <h4 className="text-xs font-bold tracking-widest uppercase text-slate-400">Vitamins & Nutrition</h4>
                              </div>
                              <p className="text-sm font-medium leading-relaxed text-slate-300">{selectedFish.vitamins[language]}</p>
                            </div>
                            <div className="p-5 border bg-slate-900/60 rounded-2xl border-white/5 backdrop-blur-md">
                              <div className="flex items-center gap-2 mb-3">
                                <Navigation className="w-4 h-4 text-purple-400" />
                                <h4 className="text-xs font-bold tracking-widest uppercase text-slate-400">Ideal Conditions</h4>
                              </div>
                              <p className="text-sm font-medium leading-relaxed text-slate-300">{selectedFish.idealConditions[language]}</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'profile' && _user && (
                <UserProfile
                  currentUser={_user}
                  scanHistory={scanHistory}
                  onLogout={logout}
                  onClearHistory={clearAllScans}
                />
              )}

              {activeTab === 'admin' && _user?.role === 'admin' && (
                <AdminPortal
                  currentUser={_user}
                  scanHistory={scanHistory}
                  onDeleteScan={deleteScanItem}
                  onClearAllScans={clearAllScans}
                  fishList={fishDatabase}
                  onUpdateFishList={updateFishDatabase}
                  departments={coastGuardDepartments}
                  onUpdateDepartments={updateDepartments}
                />
              )}
            </main>
          </div>
        </div>
      )}

      {/* Wiki Image Zoom Modal */}
      {zoomedFishImage && (
        <div
          className="fixed inset-0 z-[110] flex flex-col bg-black/90 backdrop-blur-xl"
          onClick={() => setZoomedFishImage(null)}
        >
          <div
            className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-slate-950/80"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-lg font-bold text-white">{zoomedFishImage.title}</h3>
              <p className="text-xs italic text-cyan-400">{zoomedFishImage.subtitle}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setZoomScale((s) => Math.max(0.5, Number((s - 0.25).toFixed(2))))}
                className="p-2 text-white transition-all rounded-xl bg-white/10 hover:bg-white/20"
                title="Zoom Out"
              >
                <ZoomOut className="w-5 h-5" />
              </button>
              <span className="w-14 text-xs font-bold text-center text-slate-300">
                {Math.round(zoomScale * 100)}%
              </span>
              <button
                onClick={() => setZoomScale((s) => Math.min(3, Number((s + 0.25).toFixed(2))))}
                className="p-2 text-white transition-all rounded-xl bg-white/10 hover:bg-white/20"
                title="Zoom In"
              >
                <ZoomIn className="w-5 h-5" />
              </button>
              <button
                onClick={() => setZoomScale(1)}
                className="p-2 text-white transition-all rounded-xl bg-white/10 hover:bg-white/20"
                title="Reset Zoom"
              >
                <RotateCcw className="w-5 h-5" />
              </button>
              <button
                onClick={() => setZoomedFishImage(null)}
                className="p-2 ml-2 text-white transition-all rounded-xl bg-red-500/20 hover:bg-red-500/80"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div
            className="flex items-center justify-center flex-1 p-6 overflow-auto"
            onWheel={(e) => {
              e.stopPropagation();
              const delta = e.deltaY < 0 ? 0.2 : -0.2;
              setZoomScale((s) => Math.min(3, Math.max(0.5, Number((s + delta).toFixed(2)))));
            }}
          >
            <img
              src={zoomedFishImage.src}
              alt={zoomedFishImage.title}
              onClick={(e) => {
                e.stopPropagation();
                setZoomScale((s) => (s > 1 ? 1 : 2));
              }}
              style={{ transform: `scale(${zoomScale})` }}
              className={`max-w-full max-h-[80vh] rounded-2xl shadow-2xl border border-white/10 transition-transform duration-200 ${zoomScale > 1 ? 'cursor-zoom-out' : 'cursor-zoom-in'}`}
            />
          </div>
        </div>
      )}

      {/* Camera Modal */}
      {showCamera && (
        <div className="fixed inset-0 z-[100] flex flex-col bg-black">
          <div className="relative flex-1 flex items-center justify-center overflow-hidden">
            {cameraError ? (
              <div className="p-8 text-center">
                <Camera className="w-16 h-16 mx-auto mb-4 text-red-400 opacity-60" />
                <p className="text-red-300 font-semibold mb-6">{cameraError}</p>
                <button
                  onClick={closeCamera}
                  className="px-6 py-3 bg-white/10 rounded-xl text-white font-bold hover:bg-white/20 transition-all"
                >
                  Close
                </button>
              </div>
            ) : (
              <video
                ref={videoRef}
                className="w-full h-full object-cover"
                playsInline
                muted
                autoPlay
              />
            )}
            {/* Viewfinder overlay */}
            {!cameraError && (
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="w-72 h-72 border-2 border-white/40 rounded-3xl relative">
                  <span className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-cyan-400 rounded-tl-2xl" />
                  <span className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-cyan-400 rounded-tr-2xl" />
                  <span className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-cyan-400 rounded-bl-2xl" />
                  <span className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-cyan-400 rounded-br-2xl" />
                </div>
                <p className="absolute bottom-32 text-white/60 text-xs font-medium tracking-widest uppercase">Point at a fish</p>
              </div>
            )}
            {/* Close button */}
            <button
              onClick={closeCamera}
              className="absolute top-4 right-4 p-3 bg-black/50 rounded-full text-white hover:bg-red-500/80 transition-all backdrop-blur-md"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Camera Controls */}
          {!cameraError && (
            <div className="flex items-center justify-around px-8 py-6 bg-black/90 backdrop-blur-xl">
              {/* Switch Camera */}
              <button
                onClick={switchCamera}
                className="p-4 rounded-full bg-white/10 text-white hover:bg-white/20 transition-all active:scale-90"
                title="Switch Camera"
              >
                <RefreshCw className="w-6 h-6" />
              </button>

              {/* Capture Button */}
              <button
                onClick={capturePhoto}
                className="w-20 h-20 rounded-full bg-white border-4 border-cyan-400 shadow-2xl shadow-cyan-500/40 hover:bg-cyan-50 transition-all active:scale-90 flex items-center justify-center"
              >
                <div className="w-14 h-14 rounded-full bg-gradient-to-br from-cyan-400 to-blue-500" />
              </button>

              {/* Upload fallback */}
              <button
                onClick={() => { closeCamera(); fileInputRef.current?.click(); }}
                className="p-4 rounded-full bg-white/10 text-white hover:bg-white/20 transition-all active:scale-90"
                title="Upload from Gallery"
              >
                <Upload className="w-6 h-6" />
              </button>
            </div>
          )}

          {/* Hidden canvas for capture */}
          <canvas ref={canvasRef} className="hidden" />
        </div>
      )}

      {/* Bottom Nav */}
      <nav className="fixed bottom-6 left-1/2 -translate-x-1/2 w-[90%] max-w-md z-50">
        <div className="border shadow-2xl glass backdrop-blur-xl bg-slate-900/80 rounded-2xl border-white/10 shadow-black/50">
          <div className="flex items-center justify-between p-2">
            {[
              { id: 'identify', icon: Camera, label: 'Scan' },
              { id: 'weather', icon: RefreshCw, label: 'Weather' },
              { id: 'sos', icon: Phone, label: 'SOS' },
              { id: 'chat', icon: MessageCircle, label: 'AI Chat' },
              { id: 'encyclopedia', icon: Book, label: 'Wiki' },
              { id: 'profile', icon: UserIcon, label: 'Profile' },
              ...(_user?.role === 'admin' ? [{ id: 'admin', icon: Shield, label: 'Admin' }] : []),
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex flex-col items-center justify-center w-full py-3 rounded-xl transition-all duration-300 ${activeTab === tab.id
                  ? 'text-cyan-400 bg-white/5 scale-110 shadow-lg shadow-cyan-900/20'
                  : 'text-slate-500 hover:text-slate-300 hover:bg-white/5'
                  }`}
              >
                <tab.icon className={`w-5 h-5 mb-1 ${activeTab === tab.id ? 'stroke-[2.5px]' : 'stroke-2'}`} />
                <span className="text-[10px] font-medium tracking-wide">{tab.label}</span>
              </button>
            ))}
          </div>
        </div>
      </nav>
    </div>
  );
}