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
    ('Spider-Man 2', 'Action / Sci-Fi', 127, 'English', 'A young hero tries to balance everyday responsibilities with the demands of protecting New York.', '/assets/spider%20man.jpg'),
    ('American Psycho', 'Psychological Thriller', 102, 'English', 'A wealthy Manhattan professional maintains an immaculate public image while concealing a violent side.', '/assets/american%20psycho.jpg'),
    ('Fight Club', 'Drama / Thriller', 139, 'English', 'An insomniac office worker is drawn into an underground fighting movement after meeting a charismatic stranger.', '/assets/fight%20club.jpg'),
    ('Inception', 'Science Fiction', 148, 'English', 'A specialist who enters dreams is offered one last job with unusually high stakes.', '/assets/inception.jpg'),
    ('John Wick', 'Action / Thriller', 101, 'English', 'A retired assassin is pulled back into the criminal underworld after a personal loss.', '/assets/john%20wick.jpg'),
    ('Kill Bill: Vol. 1', 'Action', 111, 'English', 'A former assassin sets out to confront the people responsible for betraying her.', '/assets/kill%20bill.jpg'),
    ('Obsession', 'Thriller', 109, 'English', 'A young man''s wish for love takes an unsettling turn.', '/assets/obsession.jpg'),
    ('Pulp Fiction', 'Crime / Drama', 154, 'English', 'Interwoven stories follow a cast of criminals and companions through an offbeat Los Angeles.', '/assets/pulp%20fiction.jpg'),
    ('The Wolf of Wall Street', 'Biography / Crime', 180, 'English', 'A fast-rising stockbroker pursues wealth and excess in the high-pressure world of finance.', '/assets/wolf%20of%20wall%20street.jpg')
) AS seed(title, genre, duration_min, language, description, poster_url)
WHERE NOT EXISTS (SELECT 1 FROM movies);
