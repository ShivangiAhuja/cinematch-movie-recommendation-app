import React, { useState, useEffect } from 'react';
import { Film, Search, Moon, Sun, Clock, Star, TrendingUp, Heart, Play, Filter, X, Calendar, Users } from 'lucide-react';

// REPLACE THIS WITH YOUR TMDB API KEY!
const TMDB_API_KEY = 'b8506ed77d0ee2cbe43ae8d40e6d5a43';

const TMDB_BASE_URL = 'https://api.themoviedb.org/3';
const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p/w500';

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

const tmdbService = {
  async fetchGenres() {
    const response = await fetch(`${TMDB_BASE_URL}/genre/movie/list?api_key=${TMDB_API_KEY}`);
    const data = await response.json();
    return data.genres;
  },

  async discoverMovies(genreIds) {
    const genreParam = genreIds.join(',');
    const response = await fetch(
      `${TMDB_BASE_URL}/discover/movie?api_key=${TMDB_API_KEY}&with_genres=${genreParam}&sort_by=popularity.desc&vote_count.gte=100`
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
  }
};

const Header = ({ darkMode, toggleDarkMode }) => (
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
            <p className="text-xs text-gray-500 dark:text-gray-400">AI-Powered Recommendations</p>
          </div>
        </div>
        <button
          onClick={toggleDarkMode}
          className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition"
        >
          {darkMode ? <Sun className="w-5 h-5 text-yellow-400" /> : <Moon className="w-5 h-5 text-gray-600" />}
        </button>
      </div>
    </div>
  </header>
);

const GenreSelector = ({ genres, selectedGenres, onToggleGenre }) => (
  <div className="space-y-3">
    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300">
      Select Genres {selectedGenres.length > 0 && `(${selectedGenres.length})`}
    </label>
    <div className="flex flex-wrap gap-2">
      {genres.map(genre => (
        <button
          key={genre.id}
          onClick={() => onToggleGenre(genre.id)}
          className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${
            selectedGenres.includes(genre.id)
              ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-lg scale-105'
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
          className={`p-4 rounded-xl border-2 transition-all ${
            selectedMood === key
              ? 'border-blue-600 bg-blue-50 dark:bg-blue-900/30 shadow-lg scale-105'
              : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
          }`}
        >
          <div className="text-3xl mb-1">{mood.icon}</div>
          <div className="text-sm font-medium text-gray-900 dark:text-white">{mood.name}</div>
          <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">{mood.description}</div>
        </button>
      ))}
    </div>
  </div>
);

const SearchBar = ({ value, onChange, onSearch }) => (
  <div className="relative">
    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyPress={(e) => e.key === 'Enter' && onSearch()}
      placeholder="Search movies by title..."
      className="w-full pl-10 pr-4 py-3 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
    />
  </div>
);

const MovieCard = ({ movie, genres }) => {
  const movieGenres = movie.genre_ids
    .map(id => genres.find(g => g.id === id)?.name)
    .filter(Boolean)
    .slice(0, 3);

  const releaseYear = movie.release_date ? new Date(movie.release_date).getFullYear() : 'N/A';

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md overflow-hidden hover:shadow-xl transition-all group">
      <div className="relative aspect-[2/3] overflow-hidden bg-gray-200 dark:bg-gray-700">
        {movie.poster_path ? (
          <img
            src={`${TMDB_IMAGE_BASE}${movie.poster_path}`}
            alt={movie.title}
            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Film className="w-16 h-16 text-gray-400" />
          </div>
        )}
        
        <div className="absolute top-2 right-2 bg-black/70 backdrop-blur-sm px-2 py-1 rounded-md flex items-center space-x-1">
          <Star className="w-4 h-4 text-yellow-400 fill-yellow-400" />
          <span className="text-white text-sm font-semibold">
            {movie.vote_average.toFixed(1)}
          </span>
        </div>

        {movie.score !== undefined && (
          <div className="absolute top-2 left-2 bg-gradient-to-r from-blue-600 to-purple-600 px-2 py-1 rounded-md flex items-center space-x-1">
            <TrendingUp className="w-4 h-4 text-white" />
            <span className="text-white text-xs font-semibold">
              {(movie.score * 100).toFixed(0)}%
            </span>
          </div>
        )}
      </div>

      <div className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-bold text-lg text-gray-900 dark:text-white line-clamp-1 flex-1">
            {movie.title}
          </h3>
          <span className="text-sm text-gray-500 dark:text-gray-400 flex items-center gap-1 flex-shrink-0">
            <Calendar className="w-3 h-3" />
            {releaseYear}
          </span>
        </div>

        <div className="flex flex-wrap gap-1">
          {movieGenres.map(genre => (
            <span
              key={genre}
              className="px-2 py-1 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 text-xs rounded"
            >
              {genre}
            </span>
          ))}
        </div>

        <p className="text-sm text-gray-600 dark:text-gray-400 line-clamp-3">
          {movie.overview || 'No description available.'}
        </p>
      </div>
    </div>
  );
};

const LoadingSpinner = () => (
  <div className="flex justify-center items-center py-12">
    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
  </div>
);

export default function App() {
  const [darkMode, setDarkMode] = useLocalStorage('darkMode', false);
  const [genres, setGenres] = useState([]);
  const [selectedGenres, setSelectedGenres] = useLocalStorage('selectedGenres', []);
  const [selectedMood, setSelectedMood] = useLocalStorage('selectedMood', '');
  const [movies, setMovies] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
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
          selectedGenres.length > 0 ? selectedGenres : genres.map(g => g.id).slice(0, 5)
        );
        setMovies(results);
      } catch (err) {
        setError('Failed to fetch movies. Please try again.');
      } finally {
        setLoading(false);
      }
    };

    fetchMovies();
  }, [selectedGenres, selectedMood, genres]);

  const handleToggleGenre = (genreId) => {
    setSelectedGenres(prev =>
      prev.includes(genreId) ? prev.filter(id => id !== genreId) : [...prev, genreId]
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
    setSearchQuery('');
    setMovies([]);
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 transition-colors">
      <Header darkMode={darkMode} toggleDarkMode={() => setDarkMode(!darkMode)} />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6 mb-8 space-y-6">
          <SearchBar value={searchQuery} onChange={setSearchQuery} onSearch={handleSearch} />
          <GenreSelector genres={genres} selectedGenres={selectedGenres} onToggleGenre={handleToggleGenre} />
          <MoodPicker selectedMood={selectedMood} onSelectMood={setSelectedMood} />
          
          {(selectedGenres.length > 0 || selectedMood || searchQuery) && (
            <button
              onClick={handleClearFilters}
              className="w-full py-2 text-sm text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition"
            >
              Clear all filters
            </button>
          )}
        </div>

        {TMDB_API_KEY === 'YOUR_TMDB_API_KEY_HERE' && (
          <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4 mb-8">
            <p className="text-yellow-800 dark:text-yellow-300 text-sm">
              ⚠️ Please add your TMDB API key. Get it from{' '}
              <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener noreferrer" className="underline font-semibold">
                themoviedb.org/settings/api
              </a>
            </p>
          </div>
        )}

        {error && (
          <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4 mb-8">
            <p className="text-red-800 dark:text-red-300">{error}</p>
          </div>
        )}

        {loading && <LoadingSpinner />}

        {!loading && movies.length > 0 && (
          <div>
            <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-4">
              {searchQuery ? 'Search Results' : 'Recommended for You'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {movies.map(movie => (
                <MovieCard key={movie.id} movie={movie} genres={genres} />
              ))}
            </div>
          </div>
        )}

        {!loading && movies.length === 0 && !selectedGenres.length && !selectedMood && !searchQuery && (
          <div className="text-center py-12">
            <div className="bg-gradient-to-br from-blue-500 to-purple-600 p-6 rounded-full w-24 h-24 mx-auto mb-6 flex items-center justify-center">
              <Film className="w-12 h-12 text-white" />
            </div>
            <h3 className="text-3xl font-bold text-gray-900 dark:text-white mb-3">
              Welcome to CineMatch!
            </h3>
            <p className="text-gray-600 dark:text-gray-400 max-w-md mx-auto">
              Select genres, pick your mood, and discover amazing movies!
            </p>
          </div>
        )}
      </main>
    </div>
  );
}