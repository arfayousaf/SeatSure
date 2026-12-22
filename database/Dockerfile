FROM postgres:15

# Runs automatically the first time the database starts with an empty volume
COPY init.sql /docker-entrypoint-initdb.d/01-init.sql

EXPOSE 5432