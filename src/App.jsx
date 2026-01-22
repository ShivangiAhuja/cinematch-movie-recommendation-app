import React, { useState, useEffect, useRef } from 'react';
import { Film, Search, Moon, Sun, Clock, Star, TrendingUp, Heart, Play, Filter, X, Calendar, Users, Globe, ExternalLink, Sparkles, Info, BookmarkPlus, Bookmark, ChevronLeft, ChevronRight, Grid3x3, List, ArrowUpDown, Check } from 'lucide-react';

// ============================================
// CONFIGURATION
// ============================================
const TMDB_API_KEY = 'b8506ed77d0ee2cbe43ae8d40e6d5a43';
const TMDB_BASE_URL = 'https://api.themoviedb.org/3';
const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p/w500';
const TMDB_IMAGE_ORIGINAL = 'https://image.tmdb.org/t/p/original';

const MOODS = {
  lateNight: {
    name: 'Late Night',
    icon: '🌙',
    description: 'Mysterious & Dark',
    genreBoost: [80, 53, 9648],
    maxRuntime: 120,
    minRating: 6.5
  },
  lightWatch: {
    name: 'Light Watch',
    icon: '☀️',
    description: 'Fun & Easy',
    genreBoost: [35, 10751, 16],
    maxRuntime: 110,
    minRating: 6.0
  },
  intense: {
    name: 'Intense',
    icon: '🔥',
    description: 'Action-Packed',
    genreBoost: [28, 53, 18],
    minRating: 7.0
  },
  feelGood: {
    name: 'Feel Good',
    icon: '😊',
    description: 'Uplifting & Happy',
    genreBoost: [35, 10749, 10402],
    maxRuntime: 120,
    minRating: 6.5
  }
};

const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'hi', name: 'Hindi' },
  { code: 'ko', name: 'Korean' },
  { code: 'es', name: 'Spanish' },
  { code: 'fr', name: 'French' },
  { code: 'ja', name: 'Japanese' },
  { code: 'de', name: 'German' },
  { code: 'it', name: 'Italian' }
];

const STREAMING_PROVIDERS = {
  8: { name: 'Netflix', color: 'bg-red-600', url: 'https://www.netflix.com/title/' },
  9: { name: 'Amazon Prime', color: 'bg-blue-600', url: 'https://www.amazon.com/gp/video/detail/' },
  337: { name: 'Disney+', color: 'bg-indigo-600', url: 'https://www.disneyplus.com/' },
  384: { name: 'HBO Max', color: 'bg-purple-600', url: 'https://www.hbomax.com/' },
  15: { name: 'Hulu', color: 'bg-green-600', url: 'https://www.hulu.com/' }
};

const SORT_OPTIONS = [
  { value: 'match', label: 'Best Match', icon: Sparkles },
  { value: 'rating', label: 'Highest Rated', icon: Star },
  { value: 'year', label: 'Newest First', icon: Calendar },
  { value: 'popularity', label: 'Most Popular', icon: TrendingUp }
];

// ============================================
// CUSTOM HOOKS
// ============================================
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
    localStorage.setItem(key, JSON.stringify(value));
  }, [key, value]);

  return [value, setValue];
};

// ============================================
// API SERVICE
// ============================================
const tmdbService = {
  async fetchGenres() {
    const response = await fetch(`${TMDB_BASE_URL}/genre/movie/list?api_key=${TMDB_API_KEY}`);
    const data = await response.json();
    return data.genres;
  },

  async discoverMovies(genreIds, languages = []) {
    const genreParam = genreIds.join(',');
    const langParam = languages.length > 0 ? `&with_original_language=${languages.join('|')}` : '';
    const response = await fetch(
      `${TMDB_BASE_URL}/discover/movie?api_key=${TMDB_API_KEY}&with_genres=${genreParam}${langParam}&sort_by=popularity.desc&vote_count.gte=100`
    );
    const data = await response.json();
    return data.results;
  },

  async searchMovies(query) {
    const response = await fetch(
      `${TMDB_BASE_URL}/search/movie?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(query)}`
    );
    const data = await response.json();
    return data.results;
  },

  async fetchMovieDetails(movieId) {
    const response = await fetch(
      `${TMDB_BASE_URL}/movie/${movieId}?api_key=${TMDB_API_KEY}&append_to_response=credits,videos`
    );
    return await response.json();
  },

  async fetchWatchProviders(movieId) {
    try {
      const response = await fetch(
        `${TMDB_BASE_URL}/movie/${movieId}/watch/providers?api_key=${TMDB_API_KEY}`
      );
      const data = await response.json();
      return data.results?.US || null;
    } catch {
      return null;
    }
  },

  async fetchTrending() {
    const response = await fetch(
      `${TMDB_BASE_URL}/trending/movie/week?api_key=${TMDB_API_KEY}`
    );
    const data = await response.json();
    return data.results;
  }
};

// ============================================
// RECOMMENDATION ENGINE
// ============================================
const recommendationEngine = {
  calculateMatchScore(movie, selectedGenres, selectedMood) {
    let score = 0;
    let reasons = [];

    if (selectedGenres.length > 0) {
      const matchCount = selectedGenres.filter(g => movie.genre_ids.includes(g)).length;
      const genreScore = matchCount / selectedGenres.length;
      score += genreScore * 0.35;
      if (genreScore > 0.8) reasons.push('Perfect genre match');
    }

    const ratingScore = movie.vote_average / 10;
    score += ratingScore * 0.30;
    if (movie.vote_average >= 8) reasons.push('Highly rated');

    const popularityScore = Math.min(movie.popularity / 500, 1);
    score += popularityScore * 0.20;

    if (selectedMood) {
      const moodConfig = MOODS[selectedMood];
      const moodMatch = movie.genre_ids.filter(g => moodConfig.genreBoost.includes(g)).length;
      const moodScore = moodMatch / moodConfig.genreBoost.length;
      score += moodScore * 0.15;
      if (moodScore > 0.5) reasons.push(`Perfect for ${moodConfig.name} mood`);
    }

    return { score, reasons };
  },

  rankMovies(movies, selectedGenres, selectedMood, languages = []) {
    return movies
      .filter(movie => {
        if (selectedGenres.length > 0) {
          const hasAllGenres = selectedGenres.every(genreId => movie.genre_ids.includes(genreId));
          if (!hasAllGenres) return false;
        }
        if (languages.length > 0 && !languages.includes(movie.original_language)) {
          return false;
        }
        return true;
      })
      .map(movie => {
        const { score, reasons } = this.calculateMatchScore(movie, selectedGenres, selectedMood);
        return { ...movie, score, matchReasons: reasons };
      })
      .sort((a, b) => b.score - a.score);
  },

  sortMovies(movies, sortBy) {
    const sorted = [...movies];
    switch (sortBy) {
      case 'rating':
        return sorted.sort((a, b) => b.vote_average - a.vote_average);
      case 'year':
        return sorted.sort((a, b) => {
          const yearA = a.release_date ? new Date(a.release_date).getFullYear() : 0;
          const yearB = b.release_date ? new Date(b.release_date).getFullYear() : 0;
          return yearB - yearA;
        });
      case 'popularity':
        return sorted.sort((a, b) => b.popularity - a.popularity);
      default:
        return sorted;
    }
  }
};

// ============================================
// TOAST NOTIFICATION COMPONENT
// ============================================
const Toast = ({ message, type = 'success', onClose }) => {
  useEffect(() => {
    const timer = setTimeout(onClose, 3000);
    return () => clearTimeout(timer);
  }, [onClose]);

  const bgColor = type === 'success' ? 'bg-green-500' : type === 'error' ? 'bg-red-500' : 'bg-blue-500';
  const Icon = type === 'success' ? Check : type === 'error' ? X : Info;

  return (
    <div className="fixed bottom-6 right-6 z-50 animate-slide-up">
      <div className={`${bgColor} text-white px-6 py-4 rounded-xl shadow-2xl flex items-center gap-3 min-w-[300px]`}>
        <Icon className="w-5 h-5 flex-shrink-0" />
        <p className="font-medium">{message}</p>
        <button onClick={onClose} className="ml-auto hover:opacity-70 transition">
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

// ============================================
// COMPONENTS
// ============================================
const SkeletonCard = () => (
  <div className="bg-white dark:bg-gray-800 rounded-xl shadow-md overflow-hidden animate-pulse">
    <div className="aspect-[2/3] bg-gray-300 dark:bg-gray-700 shimmer"></div>
    <div className="p-4 space-y-3">
      <div className="h-4 bg-gray-300 dark:bg-gray-700 rounded w-3/4 shimmer"></div>
      <div className="flex gap-2">
        <div className="h-6 bg-gray-300 dark:bg-gray-700 rounded w-16 shimmer"></div>
        <div className="h-6 bg-gray-300 dark:bg-gray-700 rounded w-16 shimmer"></div>
      </div>
      <div className="h-3 bg-gray-300 dark:bg-gray-700 rounded shimmer"></div>
      <div className="h-3 bg-gray-300 dark:bg-gray-700 rounded w-5/6 shimmer"></div>
    </div>
  </div>
);

const Hero = () => (
  <div className="relative overflow-hidden bg-gradient-to-br from-blue-600 via-purple-600 to-pink-600 text-white py-24 mb-12 rounded-3xl animate-gradient">
    <div className="absolute inset-0 bg-black/20"></div>
    <div className="absolute inset-0 opacity-30">
      <div className="absolute top-10 left-10 w-72 h-72 bg-blue-400 rounded-full mix-blend-multiply filter blur-3xl animate-blob"></div>
      <div className="absolute top-20 right-10 w-72 h-72 bg-purple-400 rounded-full mix-blend-multiply filter blur-3xl animate-blob animation-delay-2000"></div>
      <div className="absolute -bottom-8 left-1/3 w-72 h-72 bg-pink-400 rounded-full mix-blend-multiply filter blur-3xl animate-blob animation-delay-4000"></div>
    </div>
    <div className="relative z-10 text-center px-4">
      <div className="inline-block mb-6 animate-float">
        <div className="glass-card px-6 py-3 rounded-full border border-white/30">
          <p className="text-sm font-medium flex items-center gap-2 justify-center">
            <Sparkles className="w-4 h-4 animate-pulse" />
            AI-Powered Recommendations
          </p>
        </div>
      </div>
      <h1 className="text-6xl md:text-7xl font-bold mb-6 leading-tight animate-fade-in" data-testid="hero-title">
        Find the perfect movie<br />for your mood 🎬
      </h1>
      <p className="text-xl md:text-2xl text-white/90 max-w-2xl mx-auto mb-8 animate-fade-in animation-delay-200">
        Discover amazing films tailored to your taste. Select genres, pick your vibe, and let our smart algorithm do the rest.
      </p>
      <div className="flex flex-wrap justify-center gap-4 text-sm animate-fade-in animation-delay-400">
        <div className="glass-card px-6 py-3 rounded-xl hover:scale-105 transition-transform">
          <span className="font-semibold text-2xl">10,000+</span>
          <p className="text-white/80 text-xs mt-1">Movies</p>
        </div>
        <div className="glass-card px-6 py-3 rounded-xl hover:scale-105 transition-transform">
          <span className="font-semibold text-2xl">Smart</span>
          <p className="text-white/80 text-xs mt-1">Matching</p>
        </div>
        <div className="glass-card px-6 py-3 rounded-xl hover:scale-105 transition-transform">
          <span className="font-semibold text-2xl">Instant</span>
          <p className="text-white/80 text-xs mt-1">Streaming</p>
        </div>
      </div>
    </div>
  </div>
);

const Header = ({ darkMode, toggleDarkMode, bookmarkCount, currentView, onViewChange }) => (
  <header className="border-b border-gray-200 dark:border-gray-700 bg-white/80 dark:bg-gray-800/80 backdrop-blur-xl sticky top-0 z-50 shadow-sm" data-testid="header">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="bg-gradient-to-br from-blue-500 to-purple-600 p-2.5 rounded-xl shadow-lg hover:scale-110 transition-transform">
            <Film className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent" data-testid="app-title">
              CineMatch
            </h1>
            <p className="text-xs text-gray-500 dark:text-gray-400">Smart Recommendations</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => onViewChange(currentView === 'discover' ? 'bookmarks' : 'discover')}
            className={`px-4 py-2 rounded-xl font-medium transition-all flex items-center gap-2 ${
              currentView === 'bookmarks'
                ? 'bg-gradient-to-r from-pink-500 to-rose-500 text-white shadow-lg'
                : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:scale-105'
            }`}
            data-testid="bookmarks-toggle"
          >
            <Heart className={`w-4 h-4 ${currentView === 'bookmarks' ? 'fill-current' : ''}`} />
            {bookmarkCount > 0 && (
              <span className="font-bold">{bookmarkCount}</span>
            )}
          </button>
          <button
            onClick={toggleDarkMode}
            className="p-2.5 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-700 transition-all hover:scale-110"
            data-testid="theme-toggle"
          >
            {darkMode ? <Sun className="w-5 h-5 text-yellow-400" /> : <Moon className="w-5 h-5 text-gray-600" />}
          </button>
        </div>
      </div>
    </div>
  </header>
);

const TrendingCarousel = ({ movies, genres, onClick, isBookmarked, onToggleBookmark }) => {
  const scrollRef = useRef(null);

  const scroll = (direction) => {
    if (scrollRef.current) {
      const scrollAmount = 400;
      scrollRef.current.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth'
      });
    }
  };

  if (!movies || movies.length === 0) return null;

  return (
    <div className="mb-12 animate-fade-in" data-testid="trending-section">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-3xl font-bold text-gray-900 dark:text-white flex items-center gap-3">
          <TrendingUp className="w-8 h-8 text-orange-500" />
          Trending This Week
        </h2>
        <div className="flex gap-2">
          <button
            onClick={() => scroll('left')}
            className="p-2 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 transition"
            data-testid="trending-scroll-left"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            onClick={() => scroll('right')}
            className="p-2 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 transition"
            data-testid="trending-scroll-right"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>
      <div
        ref={scrollRef}
        className="flex gap-6 overflow-x-auto scrollbar-hide scroll-smooth pb-4"
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      >
        {movies.slice(0, 10).map((movie, idx) => (
          <div
            key={movie.id}
            className="flex-shrink-0 w-64 group cursor-pointer animate-fade-in"
            style={{ animationDelay: `${idx * 50}ms` }}
            onClick={() => onClick(movie)}
          >
            <div className="relative aspect-[2/3] rounded-2xl overflow-hidden shadow-xl group-hover:shadow-2xl transition-all">
              {movie.poster_path ? (
                <img
                  src={`${TMDB_IMAGE_BASE}${movie.poster_path}`}
                  alt={movie.title}
                  className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                />
              ) : (
                <div className="w-full h-full bg-gray-800 flex items-center justify-center">
                  <Film className="w-16 h-16 text-gray-600" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col justify-end p-4">
                <h3 className="text-white font-bold text-lg mb-2 line-clamp-2">{movie.title}</h3>
                <div className="flex items-center gap-2 text-white/90 text-sm">
                  <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
                  <span>{movie.vote_average?.toFixed(1)}</span>
                </div>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleBookmark(movie);
                }}
                className="absolute top-3 right-3 p-2 glass-card rounded-full hover:scale-110 transition-transform"
              >
                {isBookmarked(movie.id) ? (
                  <Heart className="w-5 h-5 fill-pink-500 text-pink-500" />
                ) : (
                  <Heart className="w-5 h-5 text-white" />
                )}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const LanguageFilter = ({ selectedLanguages, onToggle }) => (
  <div className="space-y-3">
    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-2">
      <Globe className="w-4 h-4" />
      Languages {selectedLanguages.length > 0 && `(${selectedLanguages.length})`}
    </label>
    <div className="flex flex-wrap gap-2">
      {LANGUAGES.map(lang => (
        <button
          key={lang.code}
          onClick={() => onToggle(lang.code)}
          className={`px-4 py-2 rounded-xl text-sm font-medium transition-all hover:scale-105 ${
            selectedLanguages.includes(lang.code)
              ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-lg'
              : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
          }`}
          data-testid={`language-${lang.code}`}
        >
          {lang.name}
        </button>
      ))}
    </div>
  </div>
);

const StreamingLinks = ({ providers, movieId, movieTitle }) => {
  if (!providers) return null;

  const renderProviderGroup = (group, label, badgeColor) => {
    if (!group || group.length === 0) return null;

    return (
      <div className="space-y-2">
        <div className={`inline-block px-2 py-1 ${badgeColor} text-white text-xs rounded font-semibold`}>
          {label}
        </div>
        <div className="flex flex-wrap gap-2">
          {group.map(provider => {
            const providerInfo = STREAMING_PROVIDERS[provider.provider_id];
            const url = providerInfo ? `${providerInfo.url}${movieId}` : `https://www.google.com/search?q=${encodeURIComponent(movieTitle + ' ' + provider.provider_name)}`;

            return (
              <a
                key={provider.provider_id}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className={`flex items-center gap-2 px-4 py-2.5 ${providerInfo?.color || 'bg-gray-600'} text-white rounded-xl hover:opacity-90 hover:scale-105 transition-all group shadow-lg`}
              >
                <span className="text-sm font-medium">{provider.provider_name}</span>
                <ExternalLink className="w-3 h-3 opacity-70 group-hover:opacity-100" />
              </a>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-2">
        <Play className="w-4 h-4" />
        Watch Now
      </h4>
      {renderProviderGroup(providers.flatrate, 'Stream', 'bg-green-600')}
      {renderProviderGroup(providers.rent, 'Rent', 'bg-yellow-600')}
      {renderProviderGroup(providers.buy, 'Buy', 'bg-blue-600')}
      {!providers.flatrate && !providers.rent && !providers.buy && (
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Not available on major streaming platforms
        </p>
      )}
    </div>
  );
};

const MovieModal = ({ movie, genres, onClose, isBookmarked, onToggleBookmark }) => {
  const [details, setDetails] = useState(null);
  const [providers, setProviders] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      const [movieDetails, watchProviders] = await Promise.all([
        tmdbService.fetchMovieDetails(movie.id),
        tmdbService.fetchWatchProviders(movie.id)
      ]);
      setDetails(movieDetails);
      setProviders(watchProviders);
      setLoading(false);
    };
    fetchData();
  }, [movie.id]);

  if (!movie) return null;

  const movieGenres = movie.genre_ids?.map(id => genres.find(g => g.id === id)?.name).filter(Boolean) || [];

  return (
    <div
      className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto animate-fade-in"
      onClick={onClose}
      data-testid="movie-modal"
    >
      <div
        className="bg-white dark:bg-gray-800 rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative h-64 md:h-96 bg-gray-900 rounded-t-3xl overflow-hidden">
          {details?.backdrop_path ? (
            <img
              src={`${TMDB_IMAGE_ORIGINAL}${details.backdrop_path}`}
              alt={movie.title}
              className="w-full h-full object-cover opacity-70"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <Film className="w-24 h-24 text-gray-600" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-white dark:from-gray-800 via-transparent"></div>
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-2.5 glass-card hover:bg-black/70 rounded-full transition-all hover:scale-110"
            data-testid="modal-close"
          >
            <X className="w-6 h-6 text-white" />
          </button>
        </div>

        <div className="p-6 md:p-8 space-y-6">
          <div className="flex items-start gap-6">
            {movie.poster_path && (
              <img
                src={`${TMDB_IMAGE_BASE}${movie.poster_path}`}
                alt={movie.title}
                className="w-32 md:w-48 rounded-2xl shadow-2xl hidden sm:block hover:scale-105 transition-transform"
              />
            )}
            <div className="flex-1 space-y-4">
              <div>
                <h2 className="text-3xl md:text-4xl font-bold text-gray-900 dark:text-white mb-2">
                  {movie.title}
                </h2>
                {details?.tagline && (
                  <p className="text-lg italic text-gray-600 dark:text-gray-400">{details.tagline}</p>
                )}
              </div>

              <div className="flex flex-wrap gap-3 text-sm">
                <div className="flex items-center gap-2 bg-gradient-to-r from-yellow-400 to-orange-400 px-4 py-2 rounded-xl shadow-lg">
                  <Star className="w-4 h-4 text-white fill-white" />
                  <span className="font-bold text-white">
                    {movie.vote_average?.toFixed(1)} / 10
                  </span>
                </div>
                {details?.runtime && (
                  <div className="flex items-center gap-2 glass-card px-4 py-2 rounded-xl border border-blue-200 dark:border-blue-800">
                    <Clock className="w-4 h-4 text-blue-600" />
                    <span className="font-semibold text-blue-800 dark:text-blue-300">{details.runtime} min</span>
                  </div>
                )}
                {movie.release_date && (
                  <div className="flex items-center gap-2 glass-card px-4 py-2 rounded-xl border border-purple-200 dark:border-purple-800">
                    <Calendar className="w-4 h-4 text-purple-600" />
                    <span className="font-semibold text-purple-800 dark:text-purple-300">
                      {new Date(movie.release_date).getFullYear()}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {movieGenres.map(genre => (
                  <span
                    key={genre}
                    className="px-4 py-2 bg-gradient-to-r from-blue-600 to-purple-600 text-white text-sm rounded-full font-medium shadow-lg hover:scale-105 transition-transform"
                  >
                    {genre}
                  </span>
                ))}
              </div>

              <button
                onClick={() => onToggleBookmark(movie)}
                className={`flex items-center gap-2 px-6 py-3 rounded-xl font-medium transition-all hover:scale-105 shadow-lg ${
                  isBookmarked
                    ? 'bg-gradient-to-r from-pink-500 to-rose-500 text-white'
                    : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                }`}
                data-testid="modal-bookmark-button"
              >
                {isBookmarked ? (
                  <>
                    <Bookmark className="w-5 h-5 fill-current" />
                    Bookmarked
                  </>
                ) : (
                  <>
                    <BookmarkPlus className="w-5 h-5" />
                    Add to Bookmarks
                  </>
                )}
              </button>
            </div>
          </div>

          {movie.matchReasons && movie.matchReasons.length > 0 && (
            <div className="glass-card p-5 rounded-2xl border border-blue-200 dark:border-blue-800">
              <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-600" />
                Why we recommend this
              </h4>
              <ul className="space-y-2">
                {movie.matchReasons.map((reason, idx) => (
                  <li key={idx} className="text-sm text-gray-600 dark:text-gray-400 flex items-center gap-2">
                    <span className="text-blue-600 text-lg">•</span>
                    {reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {loading ? (
            <div className="space-y-3 animate-pulse">
              <div className="h-4 bg-gray-300 dark:bg-gray-700 rounded w-full shimmer"></div>
              <div className="h-4 bg-gray-300 dark:bg-gray-700 rounded w-5/6 shimmer"></div>
            </div>
          ) : (
            <>
              <div>
                <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">Overview</h3>
                <p className="text-gray-700 dark:text-gray-300 leading-relaxed text-lg">
                  {details?.overview || movie.overview || 'No description available.'}
                </p>
              </div>

              {details?.spoken_languages && details.spoken_languages.length > 0 && (
                <div>
                  <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">Available Languages</h4>
                  <div className="flex flex-wrap gap-2">
                    {details.spoken_languages.map(lang => (
                      <span
                        key={lang.iso_639_1}
                        className="px-4 py-2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 text-sm rounded-full font-medium"
                      >
                        {lang.english_name}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <StreamingLinks providers={providers} movieId={movie.id} movieTitle={movie.title} />
            </>
          )}
        </div>
      </div>
    </div>
  );
};

const MovieCard = ({ movie, genres, onClick, isBookmarked, onToggleBookmark, viewMode = 'grid' }) => {
  const movieGenres = movie.genre_ids?.map(id => genres.find(g => g.id === id)?.name).filter(Boolean).slice(0, 3) || [];
  const releaseYear = movie.release_date ? new Date(movie.release_date).getFullYear() : 'N/A';

  if (viewMode === 'list') {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg overflow-hidden hover:shadow-2xl transition-all duration-300 group cursor-pointer flex animate-fade-in" data-testid="movie-card-list">
        <div className="relative w-32 md:w-48 flex-shrink-0 overflow-hidden bg-gray-200 dark:bg-gray-700" onClick={onClick}>
          {movie.poster_path ? (
            <img
              src={`${TMDB_IMAGE_BASE}${movie.poster_path}`}
              alt={movie.title}
              className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <Film className="w-12 h-12 text-gray-400" />
            </div>
          )}
        </div>
        <div className="flex-1 p-6 flex flex-col justify-between" onClick={onClick}>
          <div>
            <div className="flex items-start justify-between gap-4 mb-3">
              <h3 className="font-bold text-xl text-gray-900 dark:text-white">
                {movie.title}
              </h3>
              <div className="flex items-center gap-3 flex-shrink-0">
                <div className="flex items-center gap-1 bg-gradient-to-r from-yellow-400 to-orange-400 px-3 py-1.5 rounded-lg shadow-lg">
                  <Star className="w-4 h-4 text-white fill-white" />
                  <span className="text-white text-sm font-bold">
                    {movie.vote_average?.toFixed(1)}
                  </span>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleBookmark(movie);
                  }}
                  className="p-2 glass-card rounded-full hover:scale-110 transition-transform"
                  data-testid={`bookmark-button-${movie.id}`}
                >
                  {isBookmarked ? (
                    <Heart className="w-5 h-5 fill-pink-500 text-pink-500" />
                  ) : (
                    <Heart className="w-5 h-5 text-gray-600 dark:text-gray-300" />
                  )}
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 mb-3">
              {movieGenres.map(genre => (
                <span
                  key={genre}
                  className="px-3 py-1 bg-gradient-to-r from-blue-100 to-purple-100 dark:from-blue-900/30 dark:to-purple-900/30 text-blue-800 dark:text-blue-300 text-xs rounded-full font-medium"
                >
                  {genre}
                </span>
              ))}
              <span className="px-3 py-1 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400 text-xs rounded-full font-medium flex items-center gap-1">
                <Calendar className="w-3 h-3" />
                {releaseYear}
              </span>
            </div>
            <p className="text-sm text-gray-600 dark:text-gray-400 line-clamp-2 leading-relaxed">
              {movie.overview || 'No description available.'}
            </p>
          </div>
          {movie.matchReasons && movie.matchReasons.length > 0 && (
            <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
              <div className="flex items-center gap-2 text-xs text-blue-600 dark:text-blue-400">
                <Sparkles className="w-3 h-3" />
                <span className="font-medium">{movie.matchReasons[0]}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg overflow-hidden hover:shadow-2xl hover:-translate-y-2 transition-all duration-300 group cursor-pointer animate-fade-in" data-testid="movie-card-grid">
      <div className="relative aspect-[2/3] overflow-hidden bg-gray-200 dark:bg-gray-700" onClick={onClick}>
        {movie.poster_path ? (
          <img
            src={`${TMDB_IMAGE_BASE}${movie.poster_path}`}
            alt={movie.title}
            className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Film className="w-16 h-16 text-gray-400" />
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
          <Play className="w-16 h-16 text-white drop-shadow-2xl animate-pulse" />
        </div>

        <div className="absolute top-3 right-3 bg-gradient-to-r from-yellow-400 to-orange-400 backdrop-blur-sm px-3 py-1.5 rounded-xl flex items-center space-x-1 shadow-xl">
          <Star className="w-4 h-4 text-white fill-white" />
          <span className="text-white text-sm font-bold">
            {movie.vote_average?.toFixed(1)}
          </span>
        </div>

        {movie.score !== undefined && (
          <div className="absolute top-3 left-3 bg-gradient-to-r from-blue-600 to-purple-600 px-3 py-1.5 rounded-xl flex items-center space-x-1 shadow-xl">
            <TrendingUp className="w-4 h-4 text-white" />
            <span className="text-white text-sm font-bold">
              {(movie.score * 100).toFixed(0)}%
            </span>
          </div>
        )}

        <button
          onClick={(e) => {
            e.stopPropagation();
            onToggleBookmark(movie);
          }}
          className="absolute bottom-3 right-3 p-2.5 glass-card rounded-full hover:scale-110 transition-all shadow-xl"
          data-testid={`bookmark-button-${movie.id}`}
        >
          {isBookmarked ? (
            <Heart className="w-5 h-5 fill-pink-500 text-pink-500" />
          ) : (
            <Heart className="w-5 h-5 text-white" />
          )}
        </button>
      </div>

      <div className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-bold text-lg text-gray-900 dark:text-white line-clamp-2 flex-1">
            {movie.title}
          </h3>
          <span className="text-sm text-gray-500 dark:text-gray-400 flex items-center gap-1 flex-shrink-0">
            <Calendar className="w-3 h-3" />
            {releaseYear}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {movieGenres.map(genre => (
            <span
              key={genre}
              className="px-3 py-1 bg-gradient-to-r from-blue-100 to-purple-100 dark:from-blue-900/30 dark:to-purple-900/30 text-blue-800 dark:text-blue-300 text-xs rounded-full font-medium"
            >
              {genre}
            </span>
          ))}
        </div>

        <p className="text-sm text-gray-600 dark:text-gray-400 line-clamp-3 leading-relaxed">
          {movie.overview || 'No description available.'}
        </p>

        {movie.matchReasons && movie.matchReasons.length > 0 && (
          <div className="pt-2 border-t border-gray-200 dark:border-gray-700">
            <div className="flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400">
              <Sparkles className="w-3 h-3" />
              <span className="font-medium">{movie.matchReasons[0]}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const GenreSelector = ({ genres, selectedGenres, onToggleGenre }) => {
  const [isExpanded, setIsExpanded] = useState(true);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white transition"
        >
          <Filter className="w-4 h-4" />
          Select Genres {selectedGenres.length > 0 && `(${selectedGenres.length})`}
          <ChevronRight className={`w-4 h-4 transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
        </button>
        {selectedGenres.length > 0 && (
          <button
            onClick={() => selectedGenres.forEach(g => onToggleGenre(g))}
            className="text-xs text-blue-600 dark:text-blue-400 hover:underline font-medium"
            data-testid="clear-genres"
          >
            Clear all
          </button>
        )}
      </div>
      {isExpanded && (
        <div className="flex flex-wrap gap-2 animate-fade-in">
          {genres.map(genre => (
            <button
              key={genre.id}
              onClick={() => onToggleGenre(genre.id)}
              className={`px-4 py-2.5 rounded-xl text-sm font-medium transition-all transform hover:scale-105 shadow-md ${
                selectedGenres.includes(genre.id)
                  ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-xl'
                  : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
              }`}
              data-testid={`genre-${genre.id}`}
            >
              {genre.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const MoodPicker = ({ selectedMood, onSelectMood }) => {
  const [isExpanded, setIsExpanded] = useState(true);

  return (
    <div className="space-y-3">
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white transition"
      >
        What's your mood?
        <ChevronRight className={`w-4 h-4 transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
      </button>
      {isExpanded && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 animate-fade-in">
          {Object.entries(MOODS).map(([key, mood]) => (
            <button
              key={key}
              onClick={() => onSelectMood(selectedMood === key ? '' : key)}
              className={`p-5 rounded-2xl border-2 transition-all transform hover:scale-105 shadow-lg ${
                selectedMood === key
                  ? 'border-blue-600 glass-card border-4 shadow-2xl scale-105'
                  : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
              }`}
              data-testid={`mood-${key}`}
            >
              <div className="text-4xl mb-3">{mood.icon}</div>
              <div className="text-sm font-bold text-gray-900 dark:text-white">{mood.name}</div>
              <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">{mood.description}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const SearchBar = ({ value, onChange, onSearch }) => (
  <div className="relative group">
    <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5 group-focus-within:text-blue-600 transition" />
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyPress={(e) => e.key === 'Enter' && onSearch()}
      placeholder="Search for a movie..."
      className="w-full pl-12 pr-4 py-4 border-2 border-gray-300 dark:border-gray-600 rounded-2xl bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all shadow-lg focus:shadow-xl"
      data-testid="search-input"
    />
  </div>
);

const SortFilter = ({ sortBy, onSortChange, viewMode, onViewModeChange }) => (
  <div className="flex items-center justify-between gap-4 flex-wrap">
    <div className="flex items-center gap-2">
      <ArrowUpDown className="w-4 h-4 text-gray-600 dark:text-gray-400" />
      <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Sort by:</span>
      <select
        value={sortBy}
        onChange={(e) => onSortChange(e.target.value)}
        className="px-4 py-2 rounded-xl border-2 border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm font-medium focus:ring-2 focus:ring-blue-500 transition shadow-md"
        data-testid="sort-select"
      >
        {SORT_OPTIONS.map(option => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
    <div className="flex gap-2">
      <button
        onClick={() => onViewModeChange('grid')}
        className={`p-2.5 rounded-xl transition-all ${
          viewMode === 'grid'
            ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-lg'
            : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
        }`}
        data-testid="view-mode-grid"
      >
        <Grid3x3 className="w-5 h-5" />
      </button>
      <button
        onClick={() => onViewModeChange('list')}
        className={`p-2.5 rounded-xl transition-all ${
          viewMode === 'list'
            ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-lg'
            : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
        }`}
        data-testid="view-mode-list"
      >
        <List className="w-5 h-5" />
      </button>
    </div>
  </div>
);

const EmptyState = ({ message, icon: Icon = Film, action }) => (
  <div className="text-center py-20 animate-fade-in">
    <div className="glass-card p-10 rounded-full w-40 h-40 mx-auto mb-8 flex items-center justify-center shadow-2xl">
      <Icon className="w-20 h-20 text-gray-400" />
    </div>
    <h3 className="text-3xl font-bold text-gray-900 dark:text-white mb-4">
      No movies found
    </h3>
    <p className="text-gray-600 dark:text-gray-400 max-w-md mx-auto mb-6 text-lg">
      {message || 'Try adjusting your filters or search query'}
    </p>
    {action && (
      <button
        onClick={action.onClick}
        className="px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-xl font-medium hover:scale-105 transition-transform shadow-xl"
      >
        {action.label}
      </button>
    )}
  </div>
);

export default function App() {
  const [darkMode, setDarkMode] = useLocalStorage('darkMode', false);
  const [genres, setGenres] = useState([]);
  const [selectedGenres, setSelectedGenres] = useLocalStorage('selectedGenres', []);
  const [selectedMood, setSelectedMood] = useLocalStorage('selectedMood', '');
  const [selectedLanguages, setSelectedLanguages] = useLocalStorage('selectedLanguages', []);
  const [movies, setMovies] = useState([]);
  const [trending, setTrending] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [bookmarks, setBookmarks] = useLocalStorage('bookmarks', []);
  const [selectedMovie, setSelectedMovie] = useState(null);
  const [currentView, setCurrentView] = useState('discover');
  const [sortBy, setSortBy] = useLocalStorage('sortBy', 'match');
  const [viewMode, setViewMode] = useLocalStorage('viewMode', 'grid');
  const [toast, setToast] = useState(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    const loadGenres = async () => {
      try {
        const genreList = await tmdbService.fetchGenres();
        setGenres(genreList);
      } catch (err) {
        setError('Failed to load genres. Please check your API key.');
      }
    };
    loadGenres();
  }, []);

  useEffect(() => {
    const loadTrending = async () => {
      try {
        const trendingMovies = await tmdbService.fetchTrending();
        setTrending(trendingMovies);
      } catch (err) {
        console.error('Failed to load trending movies');
      }
    };
    loadTrending();
  }, []);

  useEffect(() => {
    if (selectedGenres.length === 0 && !selectedMood) return;

    const fetchMovies = async () => {
      setLoading(true);
      setError(null);
      try {
        const results = await tmdbService.discoverMovies(
          selectedGenres.length > 0 ? selectedGenres : genres.map(g => g.id).slice(0, 5),
          selectedLanguages
        );
        const rankedMovies = recommendationEngine.rankMovies(results, selectedGenres, selectedMood, selectedLanguages);
        setMovies(rankedMovies);
      } catch (err) {
        setError('Failed to fetch movies. Please try again.');
      } finally {
        setLoading(false);
      }
    };

    fetchMovies();
  }, [selectedGenres, selectedMood, selectedLanguages, genres]);

  const handleToggleGenre = (genreId) => {
    setSelectedGenres(prev =>
      prev.includes(genreId) ? prev.filter(id => id !== genreId) : [...prev, genreId]
    );
  };

  const handleToggleLanguage = (langCode) => {
    setSelectedLanguages(prev =>
      prev.includes(langCode) ? prev.filter(code => code !== langCode) : [...prev, langCode]
    );
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const results = await tmdbService.searchMovies(searchQuery);
      setMovies(results);
    } catch (err) {
      setError('Search failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleClearFilters = () => {
    setSelectedGenres([]);
    setSelectedMood('');
    setSelectedLanguages([]);
    setSearchQuery('');
    setMovies([]);
  };

  const handleToggleBookmark = (movie) => {
    setBookmarks(prev => {
      const exists = prev.find(m => m.id === movie.id);
      if (exists) {
        setToast({ message: 'Removed from bookmarks', type: 'info' });
        return prev.filter(m => m.id !== movie.id);
      } else {
        setToast({ message: 'Added to bookmarks! ❤️', type: 'success' });
        return [...prev, movie];
      }
    });
  };

  const isBookmarked = (movieId) => bookmarks.some(m => m.id === movieId);

  const displayMovies = currentView === 'bookmarks' ? bookmarks : movies;
  const sortedMovies = recommendationEngine.sortMovies(displayMovies, sortBy);

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800 transition-colors">
      <Header
        darkMode={darkMode}
        toggleDarkMode={() => setDarkMode(!darkMode)}
        bookmarkCount={bookmarks.length}
        currentView={currentView}
        onViewChange={setCurrentView}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {currentView === 'discover' && (
          <>
            <Hero />

            <TrendingCarousel
              movies={trending}
              genres={genres}
              onClick={setSelectedMovie}
              isBookmarked={isBookmarked}
              onToggleBookmark={handleToggleBookmark}
            />

            <div className="glass-card rounded-3xl shadow-2xl p-6 mb-8 space-y-6 border border-gray-200 dark:border-gray-700" data-testid="filters-panel">
              <SearchBar value={searchQuery} onChange={setSearchQuery} onSearch={handleSearch} />
              <GenreSelector genres={genres} selectedGenres={selectedGenres} onToggleGenre={handleToggleGenre} />
              <MoodPicker selectedMood={selectedMood} onSelectMood={setSelectedMood} />
              <LanguageFilter selectedLanguages={selectedLanguages} onToggle={handleToggleLanguage} />

              {(selectedGenres.length > 0 || selectedMood || searchQuery || selectedLanguages.length > 0) && (
                <button
                  onClick={handleClearFilters}
                  className="w-full py-3 text-sm font-medium text-gray-600 dark:text-gray-400 hover:text-white transition rounded-xl hover:bg-gradient-to-r hover:from-red-500 hover:to-pink-500 hover:shadow-xl border-2 border-dashed border-gray-300 dark:border-gray-600"
                  data-testid="clear-all-filters"
                >
                  Clear all filters
                </button>
              )}
            </div>
          </>
        )}

        {currentView === 'bookmarks' && (
          <div className="mb-8 animate-fade-in">
            <h1 className="text-4xl md:text-5xl font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-3">
              <Heart className="w-10 h-10 text-pink-500 fill-pink-500" />
              My Bookmarks
            </h1>
            <p className="text-gray-600 dark:text-gray-400 text-lg">
              {bookmarks.length > 0
                ? `You have ${bookmarks.length} movie${bookmarks.length !== 1 ? 's' : ''} saved`
                : 'Start bookmarking movies to see them here'}
            </p>
          </div>
        )}

        {TMDB_API_KEY === 'YOUR_TMDB_API_KEY_HERE' && (
          <div className="glass-card border-2 border-yellow-400 dark:border-yellow-600 rounded-2xl p-6 mb-8 animate-fade-in">
            <p className="text-yellow-800 dark:text-yellow-300 text-sm flex items-center gap-2">
              <Info className="w-5 h-5" />
              ⚠️ Please add your TMDB API key to use the app.{' '}
              <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener noreferrer" className="underline font-bold hover:text-yellow-900 dark:hover:text-yellow-100">
                Get your key here
              </a>
            </p>
          </div>
        )}

        {error && (
          <div className="glass-card border-2 border-red-400 dark:border-red-600 rounded-2xl p-6 mb-8 animate-fade-in">
            <p className="text-red-800 dark:text-red-300 flex items-center gap-2">
              <X className="w-5 h-5" />
              {error}
            </p>
          </div>
        )}

        {loading && (
          <div className={viewMode === 'grid' ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6' : 'space-y-4'}>
            {[...Array(8)].map((_, i) => <SkeletonCard key={i} />)}
          </div>
        )}

        {!loading && sortedMovies.length > 0 && (
          <div>
            <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
              <h2 className="text-3xl font-bold text-gray-900 dark:text-white">
                {currentView === 'bookmarks' ? 'Your Collection' : searchQuery ? 'Search Results' : 'Recommended for You'}
              </h2>
              <SortFilter
                sortBy={sortBy}
                onSortChange={setSortBy}
                viewMode={viewMode}
                onViewModeChange={setViewMode}
              />
            </div>
            <div className="mb-4 text-sm text-gray-600 dark:text-gray-400 flex items-center gap-2">
              <span className="glass-card px-4 py-2 rounded-full font-medium">
                {sortedMovies.length} movie{sortedMovies.length !== 1 ? 's' : ''}
              </span>
            </div>
            <div className={viewMode === 'grid' ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6' : 'space-y-4'} data-testid="movies-container">
              {sortedMovies.map((movie, idx) => (
                <div key={movie.id} style={{ animationDelay: `${idx * 30}ms` }}>
                  <MovieCard
                    movie={movie}
                    genres={genres}
                    onClick={() => setSelectedMovie(movie)}
                    isBookmarked={isBookmarked(movie.id)}
                    onToggleBookmark={handleToggleBookmark}
                    viewMode={viewMode}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {!loading && sortedMovies.length === 0 && currentView === 'bookmarks' && (
          <EmptyState
            message="You haven't bookmarked any movies yet. Start exploring and save your favorites!"
            icon={Heart}
            action={{
              label: 'Discover Movies',
              onClick: () => setCurrentView('discover')
            }}
          />
        )}

        {!loading && movies.length === 0 && (selectedGenres.length > 0 || selectedMood) && currentView === 'discover' && (
          <EmptyState message="No movies match your current filters. Try selecting different genres or moods!" />
        )}

        {!loading && movies.length === 0 && !selectedGenres.length && !selectedMood && !searchQuery && currentView === 'discover' && (
          <div className="text-center py-12 animate-fade-in">
            <p className="text-xl text-gray-600 dark:text-gray-400 max-w-2xl mx-auto leading-relaxed">
              ✨ Start by selecting your favorite genres and mood above to get personalized recommendations!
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

      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}
    </div>
  );
}