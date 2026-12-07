# ApplyMate API (FastAPI) as a container image.
#
#   docker build -t applymate-api ./backend
#   docker run -p 8000:8000 -e DATABASE_URL=... applymate-api
#
# Usually started by ../docker-compose.yml together with PostgreSQL and the frontend.

FROM python:3.13-slim

# No .pyc files, logs straight to the terminal, no pip cache in the image.
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# Dependencies first: this layer is cached and only rebuilt when requirements.txt changes.
COPY requirements.txt .
RUN pip install -r requirements.txt

# Application code, migrations and the start script.
COPY app ./app
COPY alembic ./alembic
COPY alembic.ini .
COPY docker-entrypoint.sh .

# Run as an unprivileged user, never as root.
RUN useradd --create-home --uid 10001 applymate \
    && sed -i 's/\r$//' docker-entrypoint.sh \
    && chmod +x docker-entrypoint.sh \
    && chown -R applymate:applymate /app
USER applymate

EXPOSE 8000

# Docker marks the container unhealthy if the API (or its database) stops answering.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD python -c "import urllib.request, sys; sys.exit(0 if urllib.request.urlopen('http://localhost:8000/api/v1/health', timeout=4).status == 200 else 1)"

# Applies database migrations, then starts the API (see docker-entrypoint.sh).
ENTRYPOINT ["./docker-entrypoint.sh"]
