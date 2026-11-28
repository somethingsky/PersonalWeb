FROM python:3.12-slim
WORKDIR /app
COPY app ./app
COPY public ./public
COPY demo ./demo
RUN test -f demo/index.html && test -f demo/assets/js/app.js && \
    useradd --create-home --uid 10001 app && mkdir /data && chown app:app /data
USER app
ENV DATA_DIR=/data AI_CONFIG=/run/secrets/ai-config.json PORT=8080
EXPOSE 8080
CMD ["python", "-u", "app/main.py"]
