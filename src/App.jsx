import React, { useState, useEffect, useMemo, useCallback, memo } from 'react';
import { Film, Search, Moon, Sun, Star, Heart, Play, X, Calendar, Globe, ExternalLink, Sparkles, Info, BookmarkPlus, Bookmark, CheckCircle, AlertCircle, Clock, Download } from 'lucide-react';

const TMDB_API_KEY = 'b8506ed77d0ee2cbe43ae8d40e6d5a43';
const TMDB_BASE_URL = 'https://api.themoviedb.org/3';
const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p/w500';
const TMDB_IMAGE_ORIGINAL = 'https://image.tmdb.org/t/p/original';

const MOODS = {
  lateNight: { name: 'Late Night', icon: '🌙', genreBoost: [80, 53, 9648] },
  lightWatch: { name: 'Light Watch', icon: '☀️', genreBoost: [35, 10751, 16] },
  intense: { name: 'Intense', icon: '🔥', genreBoost: [28, 53, 18] },
  feelGood: { name: 'Feel Good', icon: '😊', genreBoost: [35, 10749, 10402] }
};

const LANGUAGES = [
  { code: 'en', name: 'English' }, { code: 'hi', name: 'Hindi' }, 
  { code: 'ko', name: 'Korean' }, { code: 'es', name: 'Spanish' }
];

const useLocalStorage = (key, initialValue) => {
  const [value, setValue] = useState(() => {
    try {
      const item = localStorage.getItem(key);
      return item ? JSON.parse(item) : initialValue;
    } catch { return initialValue; }
  });
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(value)); } 
    catch (err) { console.error(err); }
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
    const res = await fetch(`${TMDB_BASE_URL}/genre/movie/list?api_key=${TMDB_API_KEY}`);
    const data = await res.json();
    return data.genres;
  },
  async discoverMovies(genreIds, languages = []) {
    const genreParam = genreIds.join(',');
    const langParam = languages.length > 0 ? `&with_original_language=${languages.join('|')}` : '';
    const res = await fetch(`${TMDB_BASE_URL}/discover/movie?api_key=${TMDB_API_KEY}&with_genres=${genreParam}${langParam}&sort_by=popularity.desc&vote_count.gte=100`);
    const data = await res.json();
    return data.results;
  },
  async searchMovies(query) {
    const res = await fetch(`${TMDB_BASE_URL}/search/movie?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(query)}`);
    const data = await res.json();
    return data.results;
  },
  async fetchMovieDetails(movieId) {
    const res = await fetch(`${TMDB_BASE_URL}/movie/${movieId}?api_key=${TMDB_API_KEY}&append_to_response=credits`);
    return await res.json();
  },
  async fetchWatchProviders(movieId) {
    try {
      const res = await fetch(`${TMDB_BASE_URL}/movie/${movieId}/watch/providers?api_key=${TMDB_API_KEY}`);
      const data = await res.json();
      return data.results?.US || null;
    } catch { return null; }
  }
};

const recommendationEngine = {
  calculateScore(movie, selectedGenres, bookmarks, selectedMood) {
    let score = 0, reasons = [];
    if (selectedGenres.length > 0) {
      const matches = selectedGenres.filter(g => movie.genre_ids.includes(g)).length;
      score += (matches / selectedGenres.length) * 3;
      if (matches > 0) reasons.push(`${matches} genre match`);
    }
    if (bookmarks.length > 0) {
      const bookmarkedGenres = new Set(bookmarks.flatMap(b => b.genre_ids || []));
      const matches = movie.genre_ids.filter(g => bookmarkedGenres.has(g)).length;
      score += Math.min(matches * 0.5, 5);
      if (matches > 0) reasons.push('Similar to saved');
    }
    if (selectedMood && MOODS[selectedMood]) {
      const moodConfig = MOODS[selectedMood];
      const matches = movie.genre_ids.filter(g => moodConfig.genreBoost.includes(g)).length;
      score += (matches / moodConfig.genreBoost.length) * 4;
      if (matches > 0) reasons.push(`${moodConfig.name} vibe`);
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
  <div className={`${type === 'success' ? 'bg-emerald-500' : 'bg-rose-500'} text-white px-5 py-3 rounded-xl shadow-2xl flex items-center gap-3 animate-slide-in`}>
    {type === 'success' ? <CheckCircle className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
    <span className="font-medium">{message}</span>
  </div>
);

const ToastContainer = ({ toasts }) => (
  <div className="fixed bottom-6 right-6 z-50 space-y-3">
    {toasts.map(toast => <Toast key={toast.id} {...toast} />)}
  </div>
);

const Hero = memo(() => (
  <div className="relative overflow-hidden bg-gradient-to-br from-violet-600 via-fuchsia-600 to-pink-600 text-white py-20 px-8 mb-10 rounded-3xl shadow-2xl">
    <div className="relative z-10 max-w-4xl mx-auto text-center">
      <div className="inline-flex items-center gap-2 px-4 py-2 bg-white/20 backdrop-blur-md rounded-full mb-6 border border-white/30">
        <Sparkles className="w-4 h-4" />
        <span className="text-sm font-semibold">AI-Powered Recommendations</span>
      </div>
      <h1 className="text-5xl md:text-6xl font-black mb-5">Discover Your Next Favorite Movie</h1>
      <p className="text-xl text-white/90">Smart algorithm learns from your bookmarks and preferences</p>
    </div>
  </div>
));

const Header = memo(({ darkMode, toggleDarkMode, bookmarkCount, onOpenBookmarks }) => (
  <header className="border-b border-gray-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl sticky top-0 z-50 shadow-sm">
    <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 bg-gradient-to-br from-violet-500 to-fuchsia-600 rounded-xl flex items-center justify-center">
          <Film className="w-6 h-6 text-white" />
        </div>
        <div>
          <h1 className="text-2xl font-black bg-gradient-to-r from-violet-600 to-fuchsia-600 bg-clip-text text-transparent">CineMatch</h1>
          <p className="text-xs text-gray-500 dark:text-slate-400">Smart Recommendations</p>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button onClick={onOpenBookmarks} className="px-4 py-2 bg-gradient-to-r from-rose-500 to-pink-600 text-white rounded-xl hover:shadow-lg transition font-semibold flex items-center gap-2">
          <Heart className="w-5 h-5 fill-current" />{bookmarkCount}
        </button>
        <button onClick={toggleDarkMode} className="p-3 rounded-xl bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 transition">
          {darkMode ? <Sun className="w-5 h-5 text-amber-500" /> : <Moon className="w-5 h-5 text-slate-600" />}
        </button>
      </div>
    </div>
  </header>
));

const GenreSelector = memo(({ genres, selectedGenres, onToggleGenre }) => (
  <div className="space-y-4">
    <div className="flex items-center justify-between">
      <label className="text-sm font-bold text-gray-900 dark:text-white uppercase">Genres {selectedGenres.length > 0 && `(${selectedGenres.length})`}</label>
      {selectedGenres.length > 0 && <button onClick={() => selectedGenres.forEach(g => onToggleGenre(g))} className="text-sm text-violet-600 hover:underline font-semibold">Clear</button>}
    </div>
    <div className="flex flex-wrap gap-2">
      {genres.map(genre => (
        <button key={genre.id} onClick={() => onToggleGenre(genre.id)} className={`px-5 py-2.5 rounded-xl font-semibold text-sm transition ${selectedGenres.includes(genre.id) ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-lg' : 'bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300 hover:bg-gray-200'}`}>
          {genre.name}
        </button>
      ))}
    </div>
  </div>
));

const MoodPicker = memo(({ selectedMood, onSelectMood }) => (
  <div className="space-y-4">
    <label className="text-sm font-bold text-gray-900 dark:text-white uppercase">Mood</label>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {Object.entries(MOODS).map(([key, mood]) => (
        <button key={key} onClick={() => onSelectMood(selectedMood === key ? '' : key)} className={`p-6 rounded-2xl border-2 transition ${selectedMood === key ? 'border-violet-600 shadow-xl scale-105' : 'border-gray-200 dark:border-slate-700'}`}>
          <div className="text-4xl mb-3">{mood.icon}</div>
          <div className="text-base font-bold text-gray-900 dark:text-white">{mood.name}</div>
        </button>
      ))}
    </div>
  </div>
));

const LanguageFilter = memo(({ selectedLanguages, onToggle }) => (
  <div className="space-y-4">
    <label className="text-sm font-bold text-gray-900 dark:text-white uppercase flex items-center gap-2">
      <Globe className="w-4 h-4" />Languages
    </label>
    <div className="flex flex-wrap gap-2">
      {LANGUAGES.map(lang => (
        <button key={lang.code} onClick={() => onToggle(lang.code)} className={`px-5 py-2.5 rounded-xl font-semibold text-sm transition ${selectedLanguages.includes(lang.code) ? 'bg-violet-600 text-white' : 'bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300'}`}>
          {lang.name}
        </button>
      ))}
    </div>
  </div>
));

const SearchBar = memo(({ value, onChange }) => (
  <div className="relative group">
    <Search className="absolute left-5 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
    <input type="text" value={value} onChange={(e) => onChange(e.target.value)} placeholder="Search movies..." className="w-full pl-14 pr-5 py-4 border-2 border-gray-200 dark:border-slate-700 rounded-2xl bg-white dark:bg-slate-800 text-gray-900 dark:text-white focus:border-violet-600 focus:ring-4 focus:ring-violet-500/20 transition font-medium" />
  </div>
));

const MovieCard = memo(({ movie, genres, onClick, isBookmarked, onToggleBookmark }) => {
  const movieGenres = movie.genre_ids?.map(id => genres.find(g => g.id === id)?.name).filter(Boolean).slice(0, 2) || [];
  const releaseYear = movie.release_date ? new Date(movie.release_date).getFullYear() : 'N/A';
  const posterUrl = movie.poster_path ? `${TMDB_IMAGE_BASE}${movie.poster_path}` : '';

  return (
    <div className="group bg-white dark:bg-slate-800 rounded-2xl shadow-sm hover:shadow-2xl border border-gray-100 dark:border-slate-700 overflow-hidden transition-all duration-300 hover:-translate-y-1">
      <div className="relative aspect-[2/3] overflow-hidden bg-gray-200 dark:bg-slate-700 cursor-pointer" onClick={onClick}>
        {posterUrl ? (
          <img src={posterUrl} alt={movie.title} className="w-full h-full object-cover group-hover:scale-110 transition duration-500" loading="lazy" />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Film className="w-20 h-20 text-gray-400" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent opacity-0 group-hover:opacity-100 transition flex flex-col items-center justify-center gap-3">
          <Play className="w-16 h-16 text-white drop-shadow-2xl" />
          <span className="text-white font-bold">View Details</span>
        </div>
        <div className="absolute top-3 right-3 bg-black/80 backdrop-blur px-3 py-1.5 rounded-xl flex items-center gap-1">
          <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
          <span className="text-white font-bold text-sm">{movie.vote_average?.toFixed(1)}</span>
        </div>
        {movie.score !== undefined && (
          <div className="absolute top-3 left-3 bg-gradient-to-r from-violet-600 to-fuchsia-600 px-3 py-1.5 rounded-xl">
            <span className="text-white font-black text-sm">{(movie.score * 10).toFixed(0)}%</span>
          </div>
        )}
        <button onClick={(e) => { e.stopPropagation(); onToggleBookmark(movie); }} className="absolute bottom-3 right-3 p-3 bg-white/95 dark:bg-slate-900/95 backdrop-blur rounded-full hover:scale-110 transition">
          <Heart className={`w-5 h-5 ${isBookmarked ? 'fill-rose-500 text-rose-500' : 'text-gray-600 dark:text-slate-300'}`} />
        </button>
      </div>
      <div className="p-5 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-bold text-base text-gray-900 dark:text-white line-clamp-2">{movie.title}</h3>
          <span className="text-sm text-gray-500 dark:text-slate-400 font-semibold">{releaseYear}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {movieGenres.map(genre => (
            <span key={genre} className="px-3 py-1 bg-violet-100 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 text-xs font-bold rounded-full">{genre}</span>
          ))}
        </div>
        {movie.matchReasons && movie.matchReasons[0] && (
          <div className="pt-3 border-t border-gray-100 dark:border-slate-700 flex items-center gap-2 text-xs text-violet-600 dark:text-violet-400 font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{movie.matchReasons[0]}</span>
          </div>
        )}
      </div>
    </div>
  );
});

const MovieModal = ({ movie, genres, onClose, isBookmarked, onToggleBookmark }) => {
  const [details, setDetails] = useState(null);
  const [providers, setProviders] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetch = async () => {
      setLoading(true);
      const [movieDetails, watchProviders] = await Promise.all([
        tmdbService.fetchMovieDetails(movie.id),
        tmdbService.fetchWatchProviders(movie.id)
      ]);
      setDetails(movieDetails);
      setProviders(watchProviders);
      setLoading(false);
    };
    fetch();
  }, [movie.id]);

  const movieGenres = movie.genre_ids?.map(id => genres.find(g => g.id === id)?.name).filter(Boolean) || [];

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto" onClick={onClose}>
      <div className="bg-white dark:bg-slate-800 rounded-3xl max-w-5xl w-full max-h-[95vh] overflow-y-auto shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="relative h-80 bg-slate-900">
          {details?.backdrop_path ? (
            <img src={`${TMDB_IMAGE_ORIGINAL}${details.backdrop_path}`} alt={movie.title} className="w-full h-full object-cover opacity-50" />
          ) : (
            <Film className="w-32 h-32 text-slate-700 absolute inset-0 m-auto" />
          )}
          <button onClick={onClose} className="absolute top-5 right-5 p-3 bg-black/50 hover:bg-black/70 rounded-2xl transition">
            <X className="w-6 h-6 text-white" />
          </button>
        </div>
        <div className="p-8 -mt-20 relative z-10">
          <div className="flex items-start gap-6">
            {movie.poster_path && (
              <img src={`${TMDB_IMAGE_BASE}${movie.poster_path}`} alt={movie.title} className="w-48 rounded-2xl shadow-2xl hidden md:block border-4 border-white dark:border-slate-800" />
            )}
            <div className="flex-1 space-y-5">
              <h2 className="text-4xl font-black text-gray-900 dark:text-white">{movie.title}</h2>
              {details?.tagline && <p className="text-lg italic text-gray-600 dark:text-slate-400">"{details.tagline}"</p>}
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
                {movieGenres.map(genre => (
                  <span key={genre} className="px-4 py-2 bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white font-bold rounded-xl">{genre}</span>
                ))}
              </div>
              <button onClick={() => onToggleBookmark(movie)} className={`flex items-center gap-2 px-6 py-3 rounded-xl font-bold transition ${isBookmarked ? 'bg-rose-500 text-white' : 'bg-gray-200 dark:bg-slate-700 text-gray-900 dark:text-white'}`}>
                {isBookmarked ? <><Bookmark className="w-5 h-5 fill-current" />Saved</> : <><BookmarkPlus className="w-5 h-5" />Save</>}
              </button>
            </div>
          </div>
          {movie.matchReasons && movie.matchReasons.length > 0 && (
            <div className="mt-6 bg-violet-50 dark:bg-violet-900/20 p-5 rounded-2xl">
              <h4 className="font-bold mb-3 flex items-center gap-2">
                <Info className="w-5 h-5" />Why We Recommend
              </h4>
              <div className="flex flex-wrap gap-2">
                {movie.matchReasons.map((reason, idx) => (
                  <span key={idx} className="px-3 py-1.5 bg-white dark:bg-slate-800 rounded-lg text-sm font-semibold">{reason}</span>
                ))}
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
                <h3 className="text-2xl font-black mb-3">Overview</h3>
                <p className="text-gray-700 dark:text-slate-300 leading-relaxed text-lg">{details?.overview || movie.overview || 'No description.'}</p>
              </div>
              {details?.spoken_languages && details.spoken_languages.length > 0 && (
                <div>
                  <h4 className="font-bold mb-3">Languages</h4>
                  <div className="flex flex-wrap gap-2">
                    {details.spoken_languages.map(lang => (
                      <span key={lang.iso_639_1} className="px-4 py-2 bg-gray-100 dark:bg-slate-700 rounded-xl font-semibold">{lang.english_name}</span>
                    ))}
                  </div>
                </div>
              )}
              {providers && (providers.flatrate || providers.rent || providers.buy) && (
                <div>
                  <h4 className="font-bold mb-3 flex items-center gap-2">
                    <Play className="w-5 h-5" />Watch Now
                  </h4>
                  {providers.flatrate && (
                    <div className="mb-3">
                      <div className="inline-block px-3 py-1 bg-emerald-600 text-white text-xs font-bold rounded-lg mb-3">Stream</div>
                      <div className="flex flex-wrap gap-3">
                        {providers.flatrate.map(p => (
                          <a key={p.provider_id} href={`https://www.google.com/search?q=${encodeURIComponent(movie.title + ' watch on ' + p.provider_name)}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 px-5 py-3 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition font-bold">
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

const BookmarksPanel = ({ bookmarks, genres, onClose, onMovieClick, onRemove, onExport }) => (
  <div className="fixed inset-0 bg-black/60 backdrop-blur z-50 flex items-center justify-center p-4" onClick={onClose}>
    <div className="bg-white dark:bg-slate-800 rounded-3xl w-full max-w-4xl max-h-[85vh] overflow-hidden shadow-2xl" onClick={(e) => e.stopPropagation()}>
      <div className="bg-white dark:bg-slate-800 border-b border-gray-200 dark:border-slate-700 px-6 py-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Heart className="w-10 h-10 text-rose-500 fill-rose-500" />
          <div>
            <h2 className="text-2xl font-black text-gray-900 dark:text-white">Bookmarks</h2>
            <p className="text-sm text-gray-500">{bookmarks.length} movies</p>
          </div>
        </div>
        <div className="flex gap-2">
          {bookmarks.length > 0 && (
            <button onClick={onExport} className="px-4 py-2 bg-violet-600 text-white rounded-xl hover:bg-violet-700 transition flex items-center gap-2 font-semibold">
              <Download className="w-4 h-4" />Export
            </button>
          )}
          <button onClick={onClose} className="p-2.5 hover:bg-gray-100 dark:hover:bg-slate-700 rounded-xl transition">
            <X className="w-6 h-6" />
          </button>
        </div>
      </div>
      <div className="overflow-y-auto max-h-[calc(85vh-80px)] p-6">
        {bookmarks.length === 0 ? (
          <div className="text-center py-16">
            <Heart className="w-20 h-20 text-gray-200 dark:text-slate-700 mx-auto mb-4" />
            <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">No bookmarks yet</h3>
            <p className="text-gray-500 dark:text-slate-400">Start saving movies!</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {bookmarks.map(movie => {
              const movieGenres = movie.genre_ids?.map(id => genres.find(g => g.id === id)?.name).filter(Boolean).slice(0, 2) || [];
              return (
                <div key={movie.id} className="flex gap-4 bg-gray-50 dark:bg-slate-700/50 rounded-2xl p-4 hover:bg-gray-100 dark:hover:bg-slate-700 transition">
                  <div className="relative w-20 h-28 flex-shrink-0 rounded-xl overflow-hidden bg-gray-200 dark:bg-slate-600 cursor-pointer" onClick={() => { onClose(); onMovieClick(movie); }}>
                    {movie.poster_path ? (
                      <img src={`${TMDB_IMAGE_BASE}${movie.poster_path}`} alt={movie.title} className="w-full h-full object-cover" />
                    ) : (
                      <Film className="w-8 h-8 text-gray-400 absolute inset-0 m-auto" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-bold text-gray-900 dark:text-white line-clamp-2 mb-2 cursor-pointer hover:text-violet-600" onClick={() => { onClose(); onMovieClick(movie); }}>
                      {movie.title}
                    </h3>
                    <div className="flex items-center gap-2 mb-2">
                      <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                      <span className="text-sm font-semibold text-gray-600 dark:text-slate-400">{movie.vote_average?.toFixed(1)}</span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {movieGenres.map(genre => (
                        <span key={genre} className="text-xs px-2 py-1 bg-violet-100 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 rounded-lg font-semibold">{genre}</span>
                      ))}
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

const SkeletonCard = memo(() => (
  <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm overflow-hidden animate-pulse border border-gray-100 dark:border-slate-700">
    <div className="aspect-[2/3] bg-gray-200 dark:bg-slate-700"></div>
    <div className="p-4 space-y-3">
      <div className="h-5 bg-gray-200 dark:bg-slate-700 rounded w-3/4"></div>
      <div className="flex gap-2">
        <div className="h-6 bg-gray-200 dark:bg-slate-700 rounded-full w-16"></div>
      </div>
    </div>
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
      } catch { 
        setError('Failed to load genres'); 
      }
    };
    loadGenres();
  }, []);

  useEffect(() => {
    if (debouncedSearch.trim()) {
      const search = async () => {
        setLoading(true);
        setError(null);
        try {
          const results = await tmdbService.searchMovies(debouncedSearch);
          setMovies(results);
        } catch { 
          setError('Search failed'); 
        } finally { 
          setLoading(false); 
        }
      };
      search();
    }
  }, [debouncedSearch]);

  useEffect(() => {
    if (selectedGenres.length === 0 && !selectedMood) return;
    const fetch = async () => {
      setLoading(true);
      setError(null);
      try {
        const results = await tmdbService.discoverMovies(
          selectedGenres.length > 0 ? selectedGenres : genres.map(g => g.id).slice(0, 5), 
          selectedLanguages
        );
        setMovies(results);
      } catch { 
        setError('Failed to fetch'); 
      } finally { 
        setLoading(false); 
      }
    };
    fetch();
  }, [selectedGenres, selectedMood, selectedLanguages, genres]);

  const rankedMovies = useMemo(() => {
    if (movies.length === 0) return [];
    return recommendationEngine.rankMovies(movies, selectedGenres, bookmarks, selectedMood, selectedLanguages);
  }, [movies, selectedGenres, bookmarks, selectedMood, selectedLanguages]);

  const handleToggleGenre = useCallback((genreId) => {
    setSelectedGenres(prev => 
      prev.includes(genreId) ? prev.filter(id => id !== genreId) : [...prev, genreId]
    );
  }, [setSelectedGenres]);

  const handleToggleLanguage = useCallback((langCode) => {
    setSelectedLanguages(prev => 
      prev.includes(langCode) ? prev.filter(code => code !== langCode) : [...prev, langCode]
    );
  }, [setSelectedLanguages]);

  const handleClearFilters = useCallback(() => {
    setSelectedGenres([]);
    setSelectedMood('');
    setSelectedLanguages([]);
    setSearchQuery('');
    setMovies([]);
  }, [setSelectedGenres, setSelectedMood, setSelectedLanguages]);

  const handleToggleBookmark = useCallback((movie) => {
    const isBookmarked = bookmarks.some(m => m.id === movie.id);
    setBookmarks(prev => isBookmarked ? prev.filter(m => m.id !== movie.id) : [...prev, movie]);
    addToast(isBookmarked ? 'Removed from bookmarks' : 'Added to bookmarks!', 'success');
  }, [bookmarks, setBookmarks, addToast]);

  const isBookmarked = useCallback((movieId) => bookmarks.some(m => m.id === movieId), [bookmarks]);

  const handleExportBookmarks = () => {
    const dataStr = JSON.stringify(bookmarks, null, 2);
    const dataUri = 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr);
    const exportFileDefaultName = `cinematch-bookmarks-${new Date().toISOString().split('T')[0]}.json`;
    const linkElement = document.createElement('a');
    linkElement.setAttribute('href', dataUri);
    linkElement.setAttribute('download', exportFileDefaultName);
    linkElement.click();
    addToast('Bookmarks exported!', 'success');
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-slate-900 transition-colors">
      <Header 
        darkMode={darkMode} 
        toggleDarkMode={() => setDarkMode(!darkMode)} 
        bookmarkCount={bookmarks.length} 
        onOpenBookmarks={() => setShowBookmarks(true)} 
      />
      
      <main className="max-w-7xl mx-auto px-6 py-8">
        <Hero />
        
        <div className="bg-white dark:bg-slate-800 rounded-3xl shadow-xl border border-gray-100 dark:border-slate-700 p-8 mb-10 space-y-8">
          <SearchBar value={searchQuery} onChange={setSearchQuery} />
          <GenreSelector genres={genres} selectedGenres={selectedGenres} onToggleGenre={handleToggleGenre} />
          <MoodPicker selectedMood={selectedMood} onSelectMood={setSelectedMood} />
          <LanguageFilter selectedLanguages={selectedLanguages} onToggle={handleToggleLanguage} />
          
          {(selectedGenres.length > 0 || selectedMood || searchQuery || selectedLanguages.length > 0) && (
            <button onClick={handleClearFilters} className="w-full py-3 text-sm font-bold text-gray-600 dark:text-slate-400 hover:text-gray-900 dark:hover:text-white transition rounded-xl hover:bg-gray-100 dark:hover:bg-slate-700">
              Clear All Filters
            </button>
          )}
        </div>

        {TMDB_API_KEY === 'YOUR_TMDB_API_KEY_HERE' && (
          <div className="bg-amber-50 dark:bg-amber-900/20 border-2 border-amber-200 dark:border-amber-800 rounded-2xl p-5 mb-8">
            <p className="text-amber-900 dark:text-amber-300 font-semibold">
              ⚠️ Add your TMDB API key. <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener noreferrer" className="underline font-bold">Get it here</a>
            </p>
          </div>
        )}

        {error && (
          <div className="bg-rose-50 dark:bg-rose-900/20 border-2 border-rose-200 rounded-2xl p-5 mb-8 text-center">
            <p className="text-rose-900 dark:text-rose-300 font-semibold">{error}</p>
          </div>
        )}

        {loading && (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
            {[...Array(10)].map((_, i) => <SkeletonCard key={i} />)}
          </div>
        )}

        {!loading && rankedMovies.length > 0 && (
          <div>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-3xl font-black text-gray-900 dark:text-white">Top Picks For You</h2>
              <span className="text-sm text-gray-600 dark:text-slate-400">{rankedMovies.length} movies</span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
              {rankedMovies.slice(0, 20).map(movie => (
                <MovieCard 
                  key={movie.id} 
                  movie={movie} 
                  genres={genres} 
                  onClick={() => setSelectedMovie(movie)} 
                  isBookmarked={isBookmarked(movie.id)} 
                  onToggleBookmark={handleToggleBookmark} 
                />
              ))}
            </div>
          </div>
        )}

        {!loading && rankedMovies.length === 0 && (selectedGenres.length > 0 || selectedMood) && (
          <div className="text-center py-20">
            <Film className="w-20 h-20 text-gray-300 dark:text-slate-600 mx-auto mb-4" />
            <h3 className="text-2xl font-black text-gray-900 dark:text-white mb-3">No movies found</h3>
            <p className="text-gray-600 dark:text-slate-400">Try adjusting your filters</p>
          </div>
        )}

        {!loading && rankedMovies.length === 0 && !selectedGenres.length && !selectedMood && !searchQuery && (
          <div className="text-center py-16">
            <p className="text-xl text-gray-600 dark:text-slate-400 font-medium">
              Select genres and mood above to discover amazing movies!
            </p>
          </div>
        )}
      </main>

      {selectedMovie && (
        <MovieModal 
          movie={selectedMovie} 
          genres={genres} 
          onClose={() => setSelectedMovie(null)} 
          isBookmarked={isBookmarked(selectedMovie.id)} 
          onToggleBookmark={handleToggleBookmark} 
        />
      )}

      {showBookmarks && (
        <BookmarksPanel 
          bookmarks={bookmarks} 
          genres={genres} 
          onClose={() => setShowBookmarks(false)} 
          onMovieClick={setSelectedMovie} 
          onRemove={(id) => { 
            setBookmarks(prev => prev.filter(m => m.id !== id)); 
            addToast('Removed from bookmarks', 'success'); 
          }} 
          onExport={handleExportBookmarks}
        />
      )}

      <ToastContainer toasts={toasts} />

      <footer className="border-t border-gray-200 dark:border-slate-700 mt-20 py-8">
        <div className="max-w-7xl mx-auto px-6 text-center">
          <p className="text-gray-600 dark:text-slate-400 text-sm">
            Built with React • Powered by <a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer" className="text-violet-600 hover:underline font-semibold">TMDB API</a>
          </p>
          <p className="text-gray-500 dark:text-slate-500 text-xs mt-2">
            © 2024 CineMatch • AI-Powered Movie Recommendations
          </p>
        </div>
      </footer>
    </div>
  );
}