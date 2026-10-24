CREATE TABLE IF NOT EXISTS movies (
    id SERIAL PRIMARY KEY,
    title VARCHAR(160) NOT NULL,
    genre VARCHAR(80) NOT NULL,
    duration_min INTEGER NOT NULL CHECK (duration_min > 0),
    language VARCHAR(60) NOT NULL DEFAULT 'English',
    description TEXT NOT NULL,
    poster_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO movies (title, genre, duration_min, language, description, poster_url)
SELECT seed.title, seed.genre, seed.duration_min, seed.language, seed.description, seed.poster_url
FROM (VALUES
    ('Midnight Signal', 'Mystery', 118, 'English', 'A radio producer follows a strange late-night broadcast to uncover a decades-old secret.', 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=800&q=80'),
    ('Orbit Nine', 'Science Fiction', 126, 'English', 'A repair crew discovers an unexpected passenger aboard a distant orbital station.', 'https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?auto=format&fit=crop&w=800&q=80'),
    ('The Last Recipe', 'Drama', 104, 'Urdu', 'Two siblings reopen their family restaurant and rediscover the stories behind its recipes.', 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=800&q=80'),
    ('Chasing Monsoon', 'Adventure', 112, 'English', 'A young photographer travels across the mountains to document a rare seasonal storm.', 'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=800&q=80'),
    ('Laugh Track', 'Comedy', 96, 'Urdu', 'A nervous performer accidentally becomes the host of a neighbourhood talent night.', 'https://images.unsplash.com/photo-1485846234645-a62644f84728?auto=format&fit=crop&w=800&q=80'),
    ('Paper Moons', 'Romance', 109, 'English', 'Two strangers exchanging anonymous notes at a bookshop slowly learn who they are writing to.', 'https://images.unsplash.com/photo-1519682337058-a94d519337bc?auto=format&fit=crop&w=800&q=80')
) AS seed(title, genre, duration_min, language, description, poster_url)
WHERE NOT EXISTS (SELECT 1 FROM movies);
