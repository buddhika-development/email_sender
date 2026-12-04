# Base image: matches .python-version
FROM python:3.13-slim

# uv, pinned to the version used on the development machine
COPY --from=ghcr.io/astral-sh/uv:0.13.1 /uv /usr/local/bin/uv

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    UV_PYTHON_DOWNLOADS=never

WORKDIR /app

# Dependencies first, so this layer is cached until they change
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev

# Application code
COPY main.py ./
COPY src ./src

# Do not run the app as root
RUN useradd --create-home --uid 10001 appuser
USER appuser

# Use the virtual environment created by uv
ENV PATH="/app/.venv/bin:$PATH"

EXPOSE 5000

# Threads and a longer timeout so streaming replies do not block other requests
CMD ["gunicorn", "--bind", "0.0.0.0:5000", "--worker-class", "gthread", "--workers", "2", "--threads", "4", "--timeout", "120", "main:app"]
