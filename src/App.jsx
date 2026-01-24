import React, { useState, useEffect, useMemo, useCallback, memo } from 'react';
import { Film, Search, Moon, Sun, Star, Heart, Play, X, Calendar, Globe, ExternalLink, Sparkles, Info, BookmarkPlus, Bookmark, CheckCircle, AlertCircle, Clock, ChevronRight } from 'lucide-react';

const TMDB_API_KEY = 'b8506ed77d0ee2cbe43ae8d40e6d5a43';
const TMDB_BASE_URL = 'https://api.themoviedb.org/3';
const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p/w500';
const TMDB_IMAGE_ORIGINAL = 'https://image.tmdb.org/t/p/original';

const MOODS = {
  lateNight: { name: 'Late Night', icon: '🌙', description: 'Dark & Mysterious', genreBoost: [80, 53, 9648], color: 'from-indigo-500 to-purple-600' },
  lightWatch: { name: 'Light Watch', icon: '☀️', description: 'Fun & Relaxing', genreBoost: [35, 10751, 16], color: 'from-yellow-400 to-orange-500' },
  intense: { name: 'Intense', icon: '🔥', description: 'High Energy', genreBoost: [28, 53, 18], color: 'from-red-500 to-pink-600' },
  feelGood: { name: 'Feel Good', icon: '😊', description: 'Uplifting', genreBoost: [35, 10749, 10402], color: 'from-green-400 to-teal-500' }
};

const LANGUAGES = [
  { code: 'en', name: 'English' }, { code: 'hi', name: 'Hindi' }, { code: 'ko', name: 'Korean' },
  { code: 'es', name: 'Spanish' }, { code: 'fr', name: 'French' }, { code: 'ja', name: 'Japanese' }
];

const useLocalStorage = (key, initialValue) => {
  const [value, setValue] = useState(() => {
    try {
      const item = localStorage.getItem(key);
      return item ? JSON.parse(item) : initialValue;
    } catch {
      return initialValue;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      console.error('localStorage error:', err);
    }
  }, [key, value]);

  return [value, setValue];
};

const useDebounce = (value, delay) => {
  const [debouncedValue, setDebouncedValue] = useState(value);
  useEffect(() => {
    const handler = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(handler);
  }, [value, delay]);
  return debouncedValue;
};

const useToast = () => {
  const [toasts, setToasts] = useState([]);
  const addToast = useCallback((message, type = 'success') => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 3000);
  }, []);
  return { toasts, addToast };
};

const tmdbService = {
  async fetchGenres() {
    const response = await fetch(`${TMDB_BASE_URL}/genre/movie/list?api_key=${TMDB_API_KEY}`);
    if (!response.ok) throw new Error('Failed to fetch genres');
    const data = await response.json();
    return data.genres;
  },
  async discoverMovies(genreIds, languages = []) {
    const genreParam = genreIds.join(',');
    const langParam = languages.length > 0 ? `&with_original_language=${languages.join('|')}` : '';
    const response = await fetch(`${TMDB_BASE_URL}/discover/movie?api_key=${TMDB_API_KEY}&with_genres=${genreParam}${langParam}&sort_by=popularity.desc&vote_count.gte=100&page=1`);
    if (!response.ok) throw new Error('Failed to fetch movies');
    const data = await response.json();
    return data.results;
  },
  async searchMovies(query) {
    const response = await fetch(`${TMDB_BASE_URL}/search/movie?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(query)}`);
    if (!response.ok) throw new Error('Search failed');
    const data = await response.json();
    return data.results;
  },
  async fetchMovieDetails(movieId) {
    const response = await fetch(`${TMDB_BASE_URL}/movie/${movieId}?api_key=${TMDB_API_KEY}&append_to_response=credits`);
    if (!response.ok) throw new Error('Failed to fetch details');
    return await response.json();
  },
  async fetchWatchProviders(movieId) {
    try {
      const response = await fetch(`${TMDB_BASE_URL}/movie/${movieId}/watch/providers?api_key=${TMDB_API_KEY}`);
      if (!response.ok) return null;
      const data = await response.json();
      return data.results?.US || null;
    } catch {
      return null;
    }
  }
};

const recommendationEngine = {
  calculateScore(movie, selectedGenres, bookmarks, selectedMood) {
    let score = 0;
    let reasons = [];
    if (selectedGenres.length > 0) {
      const genreMatches = selectedGenres.filter(g => movie.genre_ids.includes(g)).length;
      score += (genreMatches / selectedGenres.length) * 3;
      if (genreMatches > 0) reasons.push(`${genreMatches} genre match${genreMatches > 1 ? 'es' : ''}`);
    }
    if (bookmarks.length > 0) {
      const bookmarkedGenres = new Set(bookmarks.flatMap(b => b.genre_ids || []));
      const bookmarkMatches = movie.genre_ids.filter(g => bookmarkedGenres.has(g)).length;
      score += Math.min(bookmarkMatches * 0.5, 5);
      if (bookmarkMatches > 0) reasons.push('Similar to saved');
    }
    if (selectedMood && MOODS[selectedMood]) {
      const moodConfig = MOODS[selectedMood];
      const moodMatches = movie.genre_ids.filter(g => moodConfig.genreBoost.includes(g)).length;
      score += (moodMatches / moodConfig.genreBoost.length) * 4;
      if (moodMatches > 0) reasons.push(`${moodConfig.name} vibe`);
    }
    score += (movie.vote_average / 10) * 2;
    if (movie.vote_average >= 8) reasons.push('Top rated');
    return { score, reasons };
  },
  rankMovies(movies, selectedGenres, bookmarks, selectedMood, languages = []) {
    return movies.filter(movie => {
      if (selectedGenres.length > 0 && !selectedGenres.every(g => movie.genre_ids.includes(g))) return false;
      if (languages.length > 0 && !languages.includes(movie.original_language)) return false;
      return true;
    }).map(movie => {
      const { score, reasons } = this.calculateScore(movie, selectedGenres, bookmarks, selectedMood);
      return { ...movie, score, matchReasons: reasons };
    }).sort((a, b) => b.score - a.score);
  }
};

const Toast = ({ message, type }) => (
  <div className={`${type === 'success' ? 'bg-emerald-500' : 'bg-rose-500'} text-white px-5 py-3 rounded-xl shadow-2xl flex items-center gap-3 animate-slide-in backdrop-blur-sm`}>
    {type === 'success' ? <CheckCircle className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
    <span className="font-medium">{message}</span>
  </div>
);

const ToastContainer = ({ toasts }) => (
  <div className="fixed bottom-6 right-6 z-50 space-y-3">
    {toasts.map(toast => <Toast key={toast.id} {...toast} />)}
  </div>
);

const SkeletonCard = memo(() => (
  <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm overflow-hidden animate-pulse border border-gray-100 dark:border-slate-700">
    <div className="aspect-[2/3] bg-gray-200 dark:bg-slate-700"></div>
    <div className="p-4 space-y-3">
      <div className="h-5 bg-gray-200 dark:bg-slate-700 rounded w-3/4"></div>
      <div className="flex gap-2">
        <div className="h-6 bg-gray-200 dark:bg-slate-700 rounded-full w-16"></div>
        <div className="h-6 bg-gray-200 dark:bg-slate-700 rounded-full w-16"></div>
      </div>
    </div>
  </div>
));

const Hero = memo(() => (
  <div className="relative overflow-hidden bg-gradient-to-br from-violet-600 via-fuchsia-600 to-pink-600 text-white py-20 px-8 mb-10 rounded-3xl shadow-2xl">
    <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PGRlZnM+PHBhdHRlcm4gaWQ9ImdyaWQiIHdpZHRoPSI2MCIgaGVpZ2h0PSI2MCIgcGF0dGVyblVuaXRzPSJ1c2VyU3BhY2VPblVzZSI+PHBhdGggZD0iTSAxMCAwIEwgMCAwIDAgMTAiIGZpbGw9Im5vbmUiIHN0cm9rZT0id2hpdGUiIHN0cm9rZS1vcGFjaXR5PSIwLjEiIHN0cm9rZS13aWR0aD0iMSIvPjwvcGF0dGVybj48L2RlZnM+PHJlY3Qgd2lkdGg9IjEwMCUiIGhlaWdodD0iMTAwJSIgZmlsbD0idXJsKCNncmlkKSIvPjwvc3ZnPg==')] opacity-20"></div>
    <div className="relative z-10 max-w-4xl mx-auto text-center">
      <div className="inline-flex items-center gap-2 px-4 py-2 bg-white/20 backdrop-blur-md rounded-full mb-6 border border-white/30">
        <Sparkles className="w-4 h-4" />
        <span className="text-sm font-semibold">Personalized AI Recommendations</span>
      </div>
      <h1 className="text-5xl md:text-6xl font-black mb-5 leading-tight tracking-tight">
        Discover Your Next<br />Favorite Movie
      </h1>
      <p className="text-xl text-white/90 font-light max-w-2xl mx-auto">
        Smart algorithm learns from your bookmarks and preferences
      </p>
    </div>
  </div>
));

const Header = memo(({ darkMode, toggleDarkMode, bookmarkCount, onOpenBookmarks }) => (
  <header className="border-b border-gray-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl sticky top-0 z-50 shadow-sm">
    <div className="max-w-7xl mx-auto px-6 py-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 bg-gradient-to-br from-violet-500 to-fuchsia-600 rounded-xl flex items-center justify-center shadow-lg">
            <Film className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-black bg-gradient-to-r from-violet-600 to-fuchsia-600 bg-clip-text text-transparent">CineMatch</h1>
            <p className="text-xs text-gray-500 dark:text-slate-400 font-medium">AI Recommendations</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={onOpenBookmarks}
            className="relative px-4 py-2 bg-gradient-to-r from-rose-500 to-pink-600 text-white rounded-xl hover:shadow-lg transition-all font-semibold flex items-center gap-2 hover:scale-105"
          >
            <Heart className="w-5 h-5 fill-current" />
            <span>{bookmarkCount}</span>
          </button>
          <button onClick={toggleDarkMode} className="p-3 rounded-xl bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 transition">
            {darkMode ? <Sun className="w-5 h-5 text-amber-500" /> : <Moon className="w-5 h-5 text-slate-600" />}
          </button>
        </div>
      </div>
    </div>
  </header>
));

const GenreSelector = memo(({ genres, selectedGenres, onToggleGenre }) => (
  <div className="space-y-4">
    <div className="flex items-center justify-between">
      <label className="text-sm font-bold text-gray-900 dark:text-white uppercase tracking-wide">Select Genres {selectedGenres.length > 0 && `· ${selectedGenres.length}`}</label>
      {selectedGenres.length > 0 && <button onClick={() => selectedGenres.forEach(g => onToggleGenre(g))} className="text-sm text-violet-600 dark:text-violet-400 hover:underline font-semibold">Clear All</button>}
    </div>
    <div className="flex flex-wrap gap-2">
      {genres.map(genre => (
        <button key={genre.id} onClick={() => onToggleGenre(genre.id)} className={`px-5 py-2.5 rounded-xl font-semibold text-sm transition-all ${selectedGenres.includes(genre.id) ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-lg shadow-violet-500/50 scale-105' : 'bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-700'}`}>{genre.name}</button>
      ))}
    </div>
  </div>
));

const MoodPicker = memo(({ selectedMood, onSelectMood }) => (
  <div className="space-y-4">
    <label className="text-sm font-bold text-gray-900 dark:text-white uppercase tracking-wide">Choose Your Mood</label>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {Object.entries(MOODS).map(([key, mood]) => (
        <button key={key} onClick={() => onSelectMood(selectedMood === key ? '' : key)} className={`relative p-6 rounded-2xl border-2 transition-all overflow-hidden ${selectedMood === key ? 'border-violet-600 dark:border-violet-500 shadow-xl shadow-violet-500/20 scale-105' : 'border-gray-200 dark:border-slate-700 hover:border-gray-300 dark:hover:border-slate-600'}`}>
          <div className={`absolute inset-0 bg-gradient-to-br ${mood.color} opacity-0 ${selectedMood === key ? 'opacity-10' : ''} transition`}></div>
          <div className="relative">
            <div className="text-4xl mb-3">{mood.icon}</div>
            <div className="text-base font-bold text-gray-900 dark:text-white">{mood.name}</div>
            <div className="text-xs text-gray-500 dark:text-slate-400 mt-1">{mood.description}</div>
          </div>
        </button>
      ))}
    </div>
  </div>
));

const LanguageFilter = memo(({ selectedLanguages, onToggle }) => (
  <div className="space-y-4">
    <label className="text-sm font-bold text-gray-900 dark:text-white uppercase tracking-wide flex items-center gap-2">
      <Globe className="w-4 h-4" />Languages
    </label>
    <div className="flex flex-wrap gap-2">
      {LANGUAGES.map(lang => (
        <button key={lang.code} onClick={() => onToggle(lang.code)} className={`px-5 py-2.5 rounded-xl font-semibold text-sm transition ${selectedLanguages.includes(lang.code) ? 'bg-violet-600 text-white shadow-lg shadow-violet-500/30' : 'bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-700'}`}>{lang.name}</button>
      ))}
    </div>
  </div>
));

const SearchBar = memo(({ value, onChange }) => (
  <div className="relative group">
    <Search className="absolute left-5 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5 group-focus-within:text-violet-600 transition" />
    <input type="text" value={value} onChange={(e) => onChange(e.target.value)} placeholder="Search movies..." className="w-full pl-14 pr-5 py-4 border-2 border-gray-200 dark:border-slate-700 rounded-2xl bg-white dark:bg-slate-800 text-gray-900 dark:text-white placeholder-gray-400 focus:border-violet-600 dark:focus:border-violet-500 focus:ring-4 focus:ring-violet-500/20 transition font-medium" />
  </div>
));

const MovieCard = memo(({ movie, genres, onClick, isBookmarked, onToggleBookmark }) => {
  const movieGenres = movie.genre_ids?.map(id => genres.find(g => g.id === id)?.name).filter(Boolean).slice(0, 2) || [];
  const releaseYear = movie.release_date ? new Date(movie.release_date).getFullYear() : 'N/A';
  const posterUrl = movie.poster_path ? `${TMDB_IMAGE_BASE}${movie.poster_path}` : '';

  return (
    <div className="group bg-white dark:bg-slate-800 rounded-2xl shadow-sm hover:shadow-2xl border border-gray-100 dark:border-slate-700 overflow-hidden transition-all duration-300 hover:-translate-y-1">
      <div className="relative aspect-[2/3] overflow-hidden bg-gradient-to-br from-gray-100 to-gray-200 dark:from-slate-700 dark:to-slate-600" onClick={onClick}>
        {posterUrl ? <img src={posterUrl} alt={movie.title} className="w-full h-full object-cover group-hover:scale-110 transition duration-500 cursor-pointer" loading="lazy" /> : <div className="w-full h-full flex items-center justify-center"><Film className="w-20 h-20 text-gray-300 dark:text-slate-600" /></div>}
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent opacity-0 group-hover:opacity-100 transition cursor-pointer flex flex-col items-center justify-center gap-3">
          <Play className="w-16 h-16 text-white drop-shadow-2xl" />
          <span className="text-white font-bold text-sm">View Details</span>
        </div>
        <div className="absolute top-3 right-3 flex items-center gap-1.5 bg-black/80 backdrop-blur-md px-3 py-1.5 rounded-xl shadow-xl">
          <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
          <span className="text-white font-bold text-sm">{movie.vote_average?.toFixed(1)}</span>
        </div>
        {movie.score !== undefined && (
          <div className="absolute top-3 left-3 bg-gradient-to-r from-violet-600 to-fuchsia-600 px-3 py-1.5 rounded-xl shadow-lg">
            <span className="text-white font-black text-sm">{(movie.score * 10).toFixed(0)}%</span>
          </div>
        )}
        <button onClick={(e) => { e.stopPropagation(); onToggleBookmark(movie); }} className="absolute bottom-3 right-3 p-3 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm rounded-full hover:scale-110 transition shadow-xl">
          <Heart className={`w-5 h-5 ${isBookmarked ? 'fill-rose-500 text-rose-500' : 'text-gray-600 dark:text-slate-300'}`} />
        </button>
      </div>
      <div className="p-5 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-bold text-base text-gray-900 dark:text-white line-clamp-2 leading-tight">{movie.title}</h3>
          <span className="text-sm text-gray-500 dark:text-slate-400 font-semibold flex-shrink-0">{releaseYear}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {movieGenres.map(genre => <span key={genre} className="px-3 py-1 bg-violet-100 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 text-xs font-bold rounded-full">{genre}</span>)}
        </div>
        {movie.matchReasons && movie.matchReasons.length > 0 && (
          <div className="pt-3 border-t border-gray-100 dark:border-slate-700">
            <div className="flex items-center gap-2 text-xs text-violet-600 dark:text-violet-400 font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{movie.matchReasons[0]}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});

const BookmarksPanel = ({ bookmarks, genres, onClose, onMovieClick, onRemove }) => (
  <div className="fixed inset-0 bg-black/60 backdrop-blur-md z-50 flex items-end lg:items-center justify-center p-4" onClick={onClose}>
    <div className="bg-white dark:bg-slate-800 rounded-t-3xl lg:rounded-3xl w-full lg:max-w-4xl max-h-[85vh] overflow-hidden shadow-2xl" onClick={(e) => e.stopPropagation()}>
      <div className="sticky top-0 bg-white dark:bg-slate-800 border-b border-gray-200 dark:border-slate-700 px-6 py-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-br from-rose-500 to-pink-600 rounded-xl flex items-center justify-center">
            <Heart className="w-5 h-5 text-white fill-current" />
          </div>
          <div>
            <h2 className="text-2xl font-black text-gray-900 dark:text-white">My Bookmarks</h2>
            <p className="text-sm text-gray-500 dark:text-slate-400">{bookmarks.length} saved {bookmarks.length === 1 ? 'movie' : 'movies'}</p>
          </div>
        </div>
        <button onClick={onClose} className="p-2.5 hover:bg-gray-100 dark:hover:bg-slate-700 rounded-xl transition">
          <X className="w-6 h-6" />
        </button>
      </div>
      <div className="overflow-y-auto max-h-[calc(85vh-80px)] p-6">
        {bookmarks.length === 0 ? (
          <div className="text-center py-16">
            <Heart className="w-20 h-20 text-gray-200 dark:text-slate-700 mx-auto mb-4" />
            <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">No bookmarks yet</h3>
            <p className="text-gray-500 dark:text-slate-400">Start adding movies you like!</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {bookmarks.map(movie => {
              const movieGenres = movie.genre_ids?.map(id => genres.find(g => g.id === id)?.name).filter(Boolean).slice(0, 2) || [];
              return (
                <div key={movie.id} className="flex gap-4 bg-gray-50 dark:bg-slate-700/50 rounded-2xl p-4 hover:bg-gray-100 dark:hover:bg-slate-700 transition group">
                  <div className="relative w-20 h-28 flex-shrink-0 rounded-xl overflow-hidden bg-gray-200 dark:bg-slate-600 cursor-pointer" onClick={() => { onClose(); onMovieClick(movie); }}>
                    {movie.poster_path ? <img src={`${TMDB_IMAGE_BASE}${movie.poster_path}`} alt={movie.title} className="w-full h-full object-cover" /> : <Film className="w-8 h-8 text-gray-400 absolute inset-0 m-auto" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-bold text-gray-900 dark:text-white line-clamp-2 mb-2 cursor-pointer hover:text-violet-600 dark:hover:text-violet-400" onClick={() => { onClose(); onMovieClick(movie); }}>{movie.title}</h3>
                    <div className="flex items-center gap-2 mb-2">
                      <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                      <span className="text-sm font-semibold text-gray-600 dark:text-slate-400">{movie.vote_average?.toFixed(1)}</span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {movieGenres.map(genre => <span key={genre} className="text-xs px-2 py-1 bg-violet-100 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 rounded-lg font-semibold">{genre}</span>)}
                    </div>
                  </div>
                  <button onClick={() => onRemove(movie.id)} className="p-2 hover:bg-rose-100 dark:hover:bg-rose-900/20 rounded-xl transition self-start">
                    <X className="w-5 h-5 text-rose-500" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  </div>
);

const MovieModal = ({ movie, genres, onClose, isBookmarked, onToggleBookmark }) => {
  const [details, setDetails] = useState(null);
  const [providers, setProviders] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      const [movieDetails, watchProviders] = await Promise.all([tmdbService.fetchMovieDetails(movie.id), tmdbService.fetchWatchProviders(movie.id)]);
      setDetails(movieDetails);
      setProviders(watchProviders);
      setLoading(false);
    };
    fetchData();
  }, [movie.id]);

  const movieGenres = movie.genre_ids?.map(id => genres.find(g => g.id === id)?.name).filter(Boolean) || [];

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto" onClick={onClose}>
      <div className="bg-white dark:bg-slate-800 rounded-3xl max-w-5xl w-full max-h-[95vh] overflow-y-auto shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="relative h-80 bg-gradient-to-br from-slate-900 to-slate-800">
          {details?.backdrop_path ? <img src={`${TMDB_IMAGE_ORIGINAL}${details.backdrop_path}`} alt={movie.title} className="w-full h-full object-cover opacity-50" /> : <Film className="w-32 h-32 text-slate-700 absolute inset-0 m-auto" />}
          <div className="absolute inset-0 bg-gradient-to-t from-white dark:from-slate-800 via-transparent"></div>
          <button onClick={onClose} className="absolute top-5 right-5 p-3 bg-black/50 hover:bg-black/70 rounded-2xl transition backdrop-blur-sm">
            <X className="w-6 h-6 text-white" />
          </button>
        </div>
        <div className="p-8 -mt-20 relative z-10">
          <div className="flex items-start gap-6">
            {movie.poster_path && <img src={`${TMDB_IMAGE_BASE}${movie.poster_path}`} alt={movie.title} className="w-48 rounded-2xl shadow-2xl hidden md:block border-4 border-white dark:border-slate-800" />}
            <div className="flex-1 space-y-5">
              <div>
                <h2 className="text-4xl font-black text-gray-900 dark:text-white mb-2">{movie.title}</h2>
                {details?.tagline && <p className="text-lg italic text-gray-600 dark:text-slate-400">"{details.tagline}"</p>}
              </div>
              <div className="flex flex-wrap gap-3">
                <div className="flex items-center gap-2 bg-amber-100 dark:bg-amber-900/30 px-4 py-2 rounded-xl">
                  <Star className="w-5 h-5 text-amber-600 fill-amber-600" />
                  <span className="font-black text-amber-900 dark:text-amber-300">{movie.vote_average?.toFixed(1)}</span>
                </div>
                {details?.runtime && (
                  <div className="flex items-center gap-2 bg-blue-100 dark:bg-blue-900/30 px-4 py-2 rounded-xl">
                    <Clock className="w-5 h-5 text-blue-600" />
                    <span className="font-bold text-blue-900 dark:text-blue-300">{details.runtime} min</span>
                  </div>
                )}
                {movie.release_date && (
                  <div className="flex items-center gap-2 bg-purple-100 dark:bg-purple-900/30 px-4 py-2 rounded-xl">
                    <Calendar className="w-5 h-5 text-purple-600" />
                    <span className="font-bold text-purple-900 dark:text-purple-300">{new Date(movie.release_date).getFullYear()}</span>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {movieGenres.map(genre => <span key={genre} className="px-4 py-2 bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white font-bold rounded-xl shadow-lg">{genre}</span>)}
              </div>
              <button onClick={() => onToggleBookmark(movie)} className={`flex items-center gap-2 px-6 py-3 rounded-xl font-bold transition shadow-lg ${isBookmarked ? 'bg-rose-500 text-white hover:bg-rose-600' : 'bg-gray-200 dark:bg-slate-700 text-gray-900 dark:text-white hover:bg-gray-300 dark:hover:bg-slate-600'}`}>
                {isBookmarked ? <><Bookmark className="w-5 h-5 fill-current" />Saved</> : <><BookmarkPlus className="w-5 h-5" />Save Movie</>}
              </button>
            </div>
          </div>
          {movie.matchReasons && movie.matchReasons.length > 0 && (
            <div className="mt-6 bg-violet-50 dark:bg-violet-900/20 p-5 rounded-2xl border-2 border-violet-200 dark:border-violet-800">
              <h4 className="font-bold mb-3 flex items-center gap-2 text-violet-900 dark:text-violet-300">
                <Info className="w-5 h-5" />Why We Recommend This
              </h4>
              <div className="flex flex-wrap gap-2">
                {movie.matchReasons.map((reason, idx) => <span key={idx} className="px-3 py-1.5 bg-white dark:bg-slate-800 text-violet-700 dark:text-violet-300 rounded-lg text-sm font-semibold border border-violet-200 dark:border-violet-700">{reason}</span>)}
              </div>
            </div>
          )}
          {loading ? (
            <div className="mt-6 animate-pulse space-y-3">
              <div className="h-5 bg-gray-200 dark:bg-slate-700 rounded w-full"></div>
              <div className="h-5 bg-gray-200 dark:bg-slate-700 rounded w-5/6"></div>
            </div>
          ) : (
            <div className="mt-6 space-y-6">
              <div>
                <h3 className="text-2xl font-black text-gray-900 dark:text-white mb-3">Overview</h3>
                <p className="text-gray-700 dark:text-slate-300 leading-relaxed text-lg">{details?.overview || movie.overview || 'No description available.'}</p>
              </div>
              {details?.spoken_languages && details.spoken_languages.length > 0 && (
                <div>
                  <h4 className="font-bold text-gray-900 dark:text-white mb-3">Available Languages</h4>
                  <div className="flex flex-wrap gap-2">
                    {details.spoken_languages.map(lang => <span key={lang.iso_639_1} className="px-4 py-2 bg-gray-100 dark:bg-slate-700 text-gray-900 dark:text-white rounded-xl font-semibold">{lang.english_name}</span>)}
                  </div>
                </div>
              )}
              {providers && (providers.flatrate || providers.rent || providers.buy) && (
                <div>
                  <h4 className="font-bold text-gray-900 dark:text-white mb-3 flex items-center gap-2">
                    <Play className="w-5 h-5" />Watch Now
                  </h4>
                  {providers.flatrate && (
                    <div className="mb-3">
                      <div className="inline-block px-3 py-1 bg-emerald-600 text-white text-xs font-bold rounded-lg mb-3">Available to Stream</div>
                      <div className="flex flex-wrap gap-3">
                        {providers.flatrate.map(p => (
                          <a key={p.provider_id} href={`https://www.google.com/search?q=${encodeURIComponent(movie.title + ' watch on ' + p.provider_name)}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 px-5 py-3 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition font-bold shadow-lg">
                            {p.provider_name}
                            <ExternalLink className="w-4 h-4" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const RecommendedSection = memo(({ movies, genres, onMovieClick, isBookmarked, onToggleBookmark, selectedMood, selectedGenres }) => {
  if (movies.length === 0) return null;
  const topMovies = movies.slice(0, 10);
  const explanationParts = [];
  if (selectedGenres.length > 0) {
    const genreNames = genres.filter(g => selectedGenres.includes(g.id)).map(g => g.name).slice(0, 2).join(', ');
    explanationParts.push(genreNames);
  }
  if (selectedMood) explanationParts.push(MOODS[selectedMood].name);
  return (
    <div className="mb-12">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-gradient-to-br from-violet-600 to-fuchsia-600 rounded-2xl flex items-center justify-center shadow-lg">
            <Sparkles className="w-6 h-6 text-white" />
          </div>
          <div>
            <h2 className="text-3xl font-black text-gray-900 dark:text-white">Top Picks For You</h2>
            {explanationParts.length > 0 && <p className="text-sm text-gray-600 dark:text-slate-400 font-medium mt-1">Based on {explanationParts.join(' · ')}</p>}
          </div>
        </div>
        <ChevronRight className="w-6 h-6 text-gray-400" />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
        {topMovies.map(movie => <MovieCard key={movie.id} movie={movie} genres={genres} onClick={() => onMovieClick(movie)} isBookmarked={isBookmarked(movie.id)} onToggleBookmark={onToggleBookmark} />)}
      </div>
    </div>
  );
});

const EmptyState = memo(() => (
  <div className="text-center py-20">
    <div className="w-32 h-32 bg-gray-100 dark:bg-slate-800 rounded-full flex items-center justify-center mx-auto mb-6">
      <Film className="w-16 h-16 text-gray-300 dark:text-slate-600" />
    </div>
    <h3 className="text-2xl font-black text-gray-900 dark:text-white mb-3">No Movies Found</h3>
    <p className="text-gray-600 dark:text-slate-400">Try adjusting your filters or search</p>
  </div>
));

const ErrorFallback = memo(({ message, onRetry }) => (
  <div className="text-center py-20">
    <div className="w-32 h-32 bg-rose-100 dark:bg-rose-900/20 rounded-full flex items-center justify-center mx-auto mb-6">
      <AlertCircle className="w-16 h-16 text-rose-600 dark:text-rose-400" />
    </div>
    <h3 className="text-2xl font-black text-gray-900 dark:text-white mb-3">Something Went Wrong</h3>
    <p className="text-gray-600 dark:text-slate-400 mb-6">{message}</p>
    {onRetry && <button onClick={onRetry} className="px-8 py-3 bg-violet-600 text-white rounded-xl hover:bg-violet-700 transition font-bold shadow-lg">Try Again</button>}
  </div>
));

export default function App() {
  const [darkMode, setDarkMode] = useLocalStorage('darkMode', false);
  const [genres, setGenres] = useState([]);
  const [selectedGenres, setSelectedGenres] = useLocalStorage('selectedGenres', []);
  const [selectedMood, setSelectedMood] = useLocalStorage('selectedMood', '');
  const [selectedLanguages, setSelectedLanguages] = useLocalStorage('selectedLanguages', []);
  const [movies, setMovies] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [bookmarks, setBookmarks] = useLocalStorage('bookmarks', []);
  const [selectedMovie, setSelectedMovie] = useState(null);
  const [showBookmarks, setShowBookmarks] = useState(false);
  const { toasts, addToast } = useToast();
  const debouncedSearch = useDebounce(searchQuery, 400);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    const loadGenres = async () => {
      try {
        const genreList = await tmdbService.fetchGenres();
        setGenres(genreList);
      } catch (err) {
        setError('Failed to load genres. Check your API key.');
      }
    };
    loadGenres();
  }, []);

  useEffect(() => {
    if (debouncedSearch && debouncedSearch.trim()) {
      const searchMovies = async () => {
        setLoading(true);
        setError(null);
        try {
          const results = await tmdbService.searchMovies(debouncedSearch);
          setMovies(results);
        } catch (err) {
          setError('Search failed. Try again.');
        } finally {
          setLoading(false);
        }
      };
      searchMovies();
    }
  }, [debouncedSearch]);

  useEffect(() => {
    if (selectedGenres.length === 0 && !selectedMood) return;
    const fetchMovies = async () => {
      setLoading(true);
      setError(null);
      try {
        const results = await tmdbService.discoverMovies(selectedGenres.length > 0 ? selectedGenres : genres.map(g => g.id).slice(0, 5), selectedLanguages);
        setMovies(results);
      } catch (err) {
        setError('Failed to fetch movies. Try again.');
      } finally {
        setLoading(false);
      }
    };
    fetchMovies();
  }, [selectedGenres, selectedMood, selectedLanguages, genres]);

  const rankedMovies = useMemo(() => {
    if (movies.length === 0) return [];
    return recommendationEngine.rankMovies(movies, selectedGenres, bookmarks, selectedMood, selectedLanguages);
  }, [movies, selectedGenres, bookmarks, selectedMood, selectedLanguages]);

  const handleToggleGenre = useCallback((genreId) => {
    setSelectedGenres(prev => prev.includes(genreId) ? prev.filter(id => id !== genreId) : [...prev, genreId]);
  }, [setSelectedGenres]);

  const handleToggleLanguage = useCallback((langCode) => {
    setSelectedLanguages(prev => prev.includes(langCode) ? prev.filter(code => code !== langCode) : [...prev, langCode]);
  }, [setSelectedLanguages]);

  const handleClearFilters = useCallback(() => {
    setSelectedGenres([]);
    setSelectedMood('');
    setSelectedLanguages([]);
    setSearchQuery('');
    setMovies([]);
  }, [setSelectedGenres, setSelectedMood, setSelectedLanguages]);

  const handleToggleBookmark = useCallback((movie) => {
    const isCurrentlyBookmarked = bookmarks.some(m => m.id === movie.id);
    setBookmarks(prev => isCurrentlyBookmarked ? prev.filter(m => m.id !== movie.id) : [...prev, movie]);
    addToast(isCurrentlyBookmarked ? 'Removed from bookmarks' : 'Added to bookmarks!', 'success');
  }, [bookmarks, setBookmarks, addToast]);

  const isBookmarked = useCallback((movieId) => bookmarks.some(m => m.id === movieId), [bookmarks]);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-slate-900 transition-colors">
      <Header darkMode={darkMode} toggleDarkMode={() => setDarkMode(!darkMode)} bookmarkCount={bookmarks.length} onOpenBookmarks={() => setShowBookmarks(true)} />
      <main className="max-w-7xl mx-auto px-6 py-8">
        <Hero />
        <div className="bg-white dark:bg-slate-800 rounded-3xl shadow-xl border border-gray-100 dark:border-slate-700 p-8 mb-10 space-y-8">
          <SearchBar value={searchQuery} onChange={setSearchQuery} />
          <GenreSelector genres={genres} selectedGenres={selectedGenres} onToggleGenre={handleToggleGenre} />
          <MoodPicker selectedMood={selectedMood} onSelectMood={setSelectedMood} />
          <LanguageFilter selectedLanguages={selectedLanguages} onToggle={handleToggleLanguage} />
          {(selectedGenres.length > 0 || selectedMood || searchQuery || selectedLanguages.length > 0) && (
            <button onClick={handleClearFilters} className="w-full py-3 text-sm font-bold text-gray-600 dark:text-slate-400 hover:text-gray-900 dark:hover:text-white transition rounded-xl hover:bg-gray-100 dark:hover:bg-slate-700">Clear All Filters</button>
          )}
        </div>
        {TMDB_API_KEY === 'YOUR_TMDB_API_KEY_HERE' && (
          <div className="bg-amber-50 dark:bg-amber-900/20 border-2 border-amber-200 dark:border-amber-800 rounded-2xl p-5 mb-8">
            <p className="text-amber-900 dark:text-amber-300 font-semibold">⚠️ Add your TMDB API key. <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener noreferrer" className="underline font-bold">Get it here</a></p>
          </div>
        )}
        {error && <ErrorFallback message={error} onRetry={() => window.location.reload()} />}
        {loading && (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
            {[...Array(10)].map((_, i) => <SkeletonCard key={i} />)}
          </div>
        )}
        {!loading && !error && rankedMovies.length > 0 && (
          <RecommendedSection movies={rankedMovies} genres={genres} onMovieClick={setSelectedMovie} isBookmarked={isBookmarked} onToggleBookmark={handleToggleBookmark} selectedMood={selectedMood} selectedGenres={selectedGenres} />
        )}
        {!loading && !error && rankedMovies.length === 0 && (selectedGenres.length > 0 || selectedMood) && <EmptyState />}
        {!loading && !error && rankedMovies.length === 0 && !selectedGenres.length && !selectedMood && !searchQuery && (
          <div className="text-center py-16">
            <p className="text-xl text-gray-600 dark:text-slate-400 font-medium">Select genres and mood to discover amazing movies!</p>
          </div>
        )}
      </main>
      {selectedMovie && <MovieModal movie={selectedMovie} genres={genres} onClose={() => setSelectedMovie(null)} isBookmarked={isBookmarked(selectedMovie.id)} onToggleBookmark={handleToggleBookmark} />}
      {showBookmarks && <BookmarksPanel bookmarks={bookmarks} genres={genres} onClose={() => setShowBookmarks(false)} onMovieClick={setSelectedMovie} onRemove={(id) => { setBookmarks(prev => prev.filter(m => m.id !== id)); addToast('Removed from bookmarks', 'success'); }} />}
      <ToastContainer toasts={toasts} />
    </div>
  );
}