import React, { useState, useEffect } from 'react';
import { Film, Search, Moon, Sun, Clock, Star, TrendingUp, Heart, Play, Filter, X, Calendar, Users, Globe, ExternalLink, Sparkles, Info, BookmarkPlus, Bookmark } from 'lucide-react';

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
  }
};

// ============================================
// COMPONENTS
// ============================================
const SkeletonCard = () => (
  <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md overflow-hidden animate-pulse">
    <div className="aspect-[2/3] bg-gray-300 dark:bg-gray-700"></div>
    <div className="p-4 space-y-3">
      <div className="h-4 bg-gray-300 dark:bg-gray-700 rounded w-3/4"></div>
      <div className="flex gap-2">
        <div className="h-6 bg-gray-300 dark:bg-gray-700 rounded w-16"></div>
        <div className="h-6 bg-gray-300 dark:bg-gray-700 rounded w-16"></div>
      </div>
      <div className="h-3 bg-gray-300 dark:bg-gray-700 rounded"></div>
      <div className="h-3 bg-gray-300 dark:bg-gray-700 rounded w-5/6"></div>
    </div>
  </div>
);

const Hero = () => (
  <div className="relative overflow-hidden bg-gradient-to-br from-blue-600 via-purple-600 to-pink-600 text-white py-20 mb-12 rounded-2xl">
    <div className="absolute inset-0 bg-black/20"></div>
    <div className="relative z-10 text-center px-4">
      <div className="inline-block mb-6">
        <div className="bg-white/20 backdrop-blur-sm px-6 py-3 rounded-full border border-white/30">
          <p className="text-sm font-medium flex items-center gap-2 justify-center">
            <Sparkles className="w-4 h-4" />
            AI-Powered Recommendations
          </p>
        </div>
      </div>
      <h1 className="text-5xl md:text-6xl font-bold mb-6 leading-tight">
        Find the perfect movie<br />for your mood 🎬
      </h1>
      <p className="text-xl md:text-2xl text-white/90 max-w-2xl mx-auto mb-8">
        Discover amazing films tailored to your taste. Select genres, pick your vibe, and let our smart algorithm do the rest.
      </p>
      <div className="flex flex-wrap justify-center gap-4 text-sm">
        <div className="bg-white/10 backdrop-blur-sm px-4 py-2 rounded-lg">
          <span className="font-semibold">10,000+</span> Movies
        </div>
        <div className="bg-white/10 backdrop-blur-sm px-4 py-2 rounded-lg">
          <span className="font-semibold">Smart</span> Matching
        </div>
        <div className="bg-white/10 backdrop-blur-sm px-4 py-2 rounded-lg">
          <span className="font-semibold">Streaming</span> Links
        </div>
      </div>
    </div>
  </div>
);

const Header = ({ darkMode, toggleDarkMode, bookmarkCount }) => (
  <header className="border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 sticky top-0 z-50 shadow-sm">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="bg-gradient-to-br from-blue-500 to-purple-600 p-2 rounded-lg">
            <Film className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
              CineMatch
            </h1>
            <p className="text-xs text-gray-500 dark:text-gray-400">Smart Recommendations</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {bookmarkCount > 0 && (
            <div className="px-3 py-1.5 bg-pink-100 dark:bg-pink-900/30 rounded-full flex items-center gap-2">
              <Heart className="w-4 h-4 text-pink-600 dark:text-pink-400 fill-pink-600 dark:fill-pink-400" />
              <span className="text-sm font-semibold text-pink-600 dark:text-pink-400">{bookmarkCount}</span>
            </div>
          )}
          <button
            onClick={toggleDarkMode}
            className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition"
          >
            {darkMode ? <Sun className="w-5 h-5 text-yellow-400" /> : <Moon className="w-5 h-5 text-gray-600" />}
          </button>
        </div>
      </div>
    </div>
  </header>
);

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
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
            selectedLanguages.includes(lang.code)
              ? 'bg-blue-600 text-white shadow-md'
              : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
          }`}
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
                className={`flex items-center gap-2 px-3 py-2 ${providerInfo?.color || 'bg-gray-600'} text-white rounded-lg hover:opacity-90 transition group`}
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
      className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-gray-800 rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative h-64 md:h-80 bg-gray-900">
          {details?.backdrop_path ? (
            <img
              src={`${TMDB_IMAGE_ORIGINAL}${details.backdrop_path}`}
              alt={movie.title}
              className="w-full h-full object-cover opacity-60"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <Film className="w-24 h-24 text-gray-600" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-white dark:from-gray-800 via-transparent"></div>
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-2 bg-black/50 hover:bg-black/70 rounded-full transition"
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
                className="w-32 md:w-40 rounded-lg shadow-lg hidden sm:block"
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

              <div className="flex flex-wrap gap-4 text-sm">
                <div className="flex items-center gap-2 bg-yellow-100 dark:bg-yellow-900/30 px-3 py-1.5 rounded-lg">
                  <Star className="w-4 h-4 text-yellow-600 fill-yellow-600" />
                  <span className="font-bold text-yellow-800 dark:text-yellow-300">
                    {movie.vote_average?.toFixed(1)} / 10
                  </span>
                </div>
                {details?.runtime && (
                  <div className="flex items-center gap-2 bg-blue-100 dark:bg-blue-900/30 px-3 py-1.5 rounded-lg">
                    <Clock className="w-4 h-4 text-blue-600" />
                    <span className="font-semibold text-blue-800 dark:text-blue-300">{details.runtime} min</span>
                  </div>
                )}
                {movie.release_date && (
                  <div className="flex items-center gap-2 bg-purple-100 dark:bg-purple-900/30 px-3 py-1.5 rounded-lg">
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
                    className="px-3 py-1.5 bg-gradient-to-r from-blue-600 to-purple-600 text-white text-sm rounded-full font-medium"
                  >
                    {genre}
                  </span>
                ))}
              </div>

              <button
                onClick={() => onToggleBookmark(movie)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition ${
                  isBookmarked
                    ? 'bg-pink-100 dark:bg-pink-900/30 text-pink-700 dark:text-pink-300'
                    : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                }`}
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
            <div className="bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-900/20 dark:to-purple-900/20 p-4 rounded-xl border border-blue-200 dark:border-blue-800">
              <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2 flex items-center gap-2">
                <Info className="w-4 h-4" />
                Why we recommend this
              </h4>
              <ul className="space-y-1">
                {movie.matchReasons.map((reason, idx) => (
                  <li key={idx} className="text-sm text-gray-600 dark:text-gray-400 flex items-center gap-2">
                    <span className="text-blue-600">•</span>
                    {reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {loading ? (
            <div className="space-y-3 animate-pulse">
              <div className="h-4 bg-gray-300 dark:bg-gray-700 rounded w-full"></div>
              <div className="h-4 bg-gray-300 dark:bg-gray-700 rounded w-5/6"></div>
            </div>
          ) : (
            <>
              <div>
                <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-3">Overview</h3>
                <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
                  {details?.overview || movie.overview || 'No description available.'}
                </p>
              </div>

              {details?.spoken_languages && details.spoken_languages.length > 0 && (
                <div>
                  <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">Available Languages</h4>
                  <div className="flex flex-wrap gap-2">
                    {details.spoken_languages.map(lang => (
                      <span
                        key={lang.iso_639_1}
                        className="px-3 py-1 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 text-sm rounded-full"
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

const MovieCard = ({ movie, genres, onClick, isBookmarked, onToggleBookmark }) => {
  const movieGenres = movie.genre_ids?.map(id => genres.find(g => g.id === id)?.name).filter(Boolean).slice(0, 3) || [];
  const releaseYear = movie.release_date ? new Date(movie.release_date).getFullYear() : 'N/A';

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-md overflow-hidden hover:shadow-2xl hover:-translate-y-2 transition-all duration-300 group cursor-pointer">
      <div className="relative aspect-[2/3] overflow-hidden bg-gray-200 dark:bg-gray-700" onClick={onClick}>
        {movie.poster_path ? (
          <img
            src={`${TMDB_IMAGE_BASE}${movie.poster_path}`}
            alt={movie.title}
            className="w-full h-full object-cover group-hover:scale-110 transition duration-500"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Film className="w-16 h-16 text-gray-400" />
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
          <Play className="w-16 h-16 text-white drop-shadow-lg" />
        </div>

        <div className="absolute top-3 right-3 bg-black/80 backdrop-blur-sm px-2.5 py-1.5 rounded-lg flex items-center space-x-1 shadow-lg">
          <Star className="w-4 h-4 text-yellow-400 fill-yellow-400" />
          <span className="text-white text-sm font-bold">
            {movie.vote_average?.toFixed(1)}
          </span>
        </div>

        {movie.score !== undefined && (
          <div className="absolute top-3 left-3 bg-gradient-to-r from-blue-600 to-purple-600 px-2.5 py-1.5 rounded-lg flex items-center space-x-1 shadow-lg">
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
          className="absolute bottom-3 right-3 p-2.5 bg-white/95 dark:bg-gray-800/95 backdrop-blur-sm rounded-full hover:scale-110 transition shadow-lg"
        >
          {isBookmarked ? (
            <Heart className="w-5 h-5 fill-pink-500 text-pink-500" />
          ) : (
            <Heart className="w-5 h-5 text-gray-600 dark:text-gray-300" />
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
              className="px-2.5 py-1 bg-gradient-to-r from-blue-100 to-purple-100 dark:from-blue-900/30 dark:to-purple-900/30 text-blue-800 dark:text-blue-300 text-xs rounded-full font-medium"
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

const GenreSelector = ({ genres, selectedGenres, onToggleGenre }) => (
  <div className="space-y-3">
    <div className="flex items-center justify-between">
      <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300">
        Select Genres {selectedGenres.length > 0 && `(${selectedGenres.length})`}
      </label>
      {selectedGenres.length > 0 && (
        <button
          onClick={() => selectedGenres.forEach(g => onToggleGenre(g))}
          className="text-xs text-blue-600 dark:text-blue-400 hover:underline font-medium"
        >
          Clear all
        </button>
      )}
    </div>
    <div className="flex flex-wrap gap-2">
      {genres.map(genre => (
        <button
          key={genre.id}
          onClick={() => onToggleGenre(genre.id)}
          className={`px-4 py-2 rounded-full text-sm font-medium transition-all transform hover:scale-105 ${
            selectedGenres.includes(genre.id)
              ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-lg'
              : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
          }`}
        >
          {genre.name}
        </button>
      ))}
    </div>
  </div>
);

const MoodPicker = ({ selectedMood, onSelectMood }) => (
  <div className="space-y-3">
    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300">
      What's your mood?
    </label>
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {Object.entries(MOODS).map(([key, mood]) => (
        <button
          key={key}
          onClick={() => onSelectMood(selectedMood === key ? '' : key)}
          className={`p-4 rounded-xl border-2 transition-all transform hover:scale-105 ${
            selectedMood === key
              ? 'border-blue-600 bg-gradient-to-br from-blue-50 to-purple-50 dark:from-blue-900/30 dark:to-purple-900/30 shadow-lg scale-105'
              : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600 hover:shadow'
          }`}
        >
          <div className="text-3xl mb-2">{mood.icon}</div>
          <div className="text-sm font-bold text-gray-900 dark:text-white">{mood.name}</div>
          <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">{mood.description}</div>
        </button>
      ))}
    </div>
  </div>
);

const SearchBar = ({ value, onChange, onSearch }) => (
  <div className="relative">
    <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyPress={(e) => e.key === 'Enter' && onSearch()}
      placeholder="Search for a movie..."
      className="w-full pl-12 pr-4 py-4 border-2 border-gray-300 dark:border-gray-600 rounded-xl bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
    />
  </div>
);

const EmptyState = ({ message, icon: Icon = Film }) => (
  <div className="text-center py-16">
    <div className="bg-gray-100 dark:bg-gray-800 p-8 rounded-full w-32 h-32 mx-auto mb-6 flex items-center justify-center">
      <Icon className="w-16 h-16 text-gray-400" />
    </div>
    <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-3">
      No movies found
    </h3>
    <p className="text-gray-600 dark:text-gray-400 max-w-md mx-auto">
      {message || 'Try adjusting your filters or search query'}
    </p>
  </div>
);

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
      return exists ? prev.filter(m => m.id !== movie.id) : [...prev, movie];
    });
  };

  const isBookmarked = (movieId) => bookmarks.some(m => m.id === movieId);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 transition-colors">
      <Header darkMode={darkMode} toggleDarkMode={() => setDarkMode(!darkMode)} bookmarkCount={bookmarks.length} />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Hero />

        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-6 mb-8 space-y-6">
          <SearchBar value={searchQuery} onChange={setSearchQuery} onSearch={handleSearch} />
          <GenreSelector genres={genres} selectedGenres={selectedGenres} onToggleGenre={handleToggleGenre} />
          <MoodPicker selectedMood={selectedMood} onSelectMood={setSelectedMood} />
          <LanguageFilter selectedLanguages={selectedLanguages} onToggle={handleToggleLanguage} />

          {(selectedGenres.length > 0 || selectedMood || searchQuery || selectedLanguages.length > 0) && (
            <button
              onClick={handleClearFilters}
              className="w-full py-3 text-sm font-medium text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700"
            >
              Clear all filters
            </button>
          )}
        </div>

        {TMDB_API_KEY === 'YOUR_TMDB_API_KEY_HERE' && (
          <div className="bg-yellow-50 dark:bg-yellow-900/20 border-2 border-yellow-200 dark:border-yellow-800 rounded-xl p-4 mb-8">
            <p className="text-yellow-800 dark:text-yellow-300 text-sm">
              ⚠️ Please add your TMDB API key to use the app.{' '}
              <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener noreferrer" className="underline font-bold">
                Get your key here
              </a>
            </p>
          </div>
        )}

        {error && (
          <div className="bg-red-50 dark:bg-red-900/20 border-2 border-red-200 dark:border-red-800 rounded-xl p-4 mb-8">
            <p className="text-red-800 dark:text-red-300">{error}</p>
          </div>
        )}

        {loading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {[...Array(8)].map((_, i) => <SkeletonCard key={i} />)}
          </div>
        )}

        {!loading && movies.length > 0 && (
          <div>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
                {searchQuery ? 'Search Results' : 'Recommended for You'}
              </h2>
              <span className="text-sm text-gray-600 dark:text-gray-400 bg-gray-100 dark:bg-gray-800 px-4 py-2 rounded-full font-medium">
                {movies.length} movies
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {movies.map(movie => (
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

        {!loading && movies.length === 0 && (selectedGenres.length > 0 || selectedMood) && (
          <EmptyState message="No movies match your current filters. Try selecting different genres or moods!" />
        )}

        {!loading && movies.length === 0 && !selectedGenres.length && !selectedMood && !searchQuery && (
          <div className="text-center">
            <p className="text-lg text-gray-600 dark:text-gray-400 max-w-2xl mx-auto">
              Start by selecting your favorite genres and mood above to get personalized recommendations!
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
    </div>
  );
}